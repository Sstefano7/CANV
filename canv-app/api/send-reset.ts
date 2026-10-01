/* eslint-disable @typescript-eslint/no-explicit-any -- serverless handler uses generic req/res */
import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

export default async function handler(req: any, res: any) {
  // Configurar CORS
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version',
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido. Utilizar POST.' });
  }

  try {
    const { email, origin } = req.body || {};
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'El correo electrónico es requerido.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const dbUrl =
      process.env.DATABASE_URL ||
      process.env.VITE_DATABASE_URL ||
      'postgresql://canv_app:A9J9QhbVCMmwcqcnjsRE9FsqaWSbXaWS@ep-sparkling-poetry-b6zjbvxr-pooler.c-2.sa-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

    const sql = neon(dbUrl);

    // 1. Verificar si el usuario existe en profiles
    const users = await sql`
      SELECT id, full_name, email FROM profiles WHERE lower(email) = ${normalizedEmail} LIMIT 1;
    `;

    // Si el usuario no existe, por seguridad no revelamos su inexistencia en producción
    if (users.length === 0) {
      return res.status(200).json({
        ok: true,
        message: 'Si el correo electrónico está registrado, recibirás un enlace de recuperación.',
      });
    }

    const user = users[0];
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hora de expiración

    // 2. Almacenar el token en system_settings
    const tokenData = {
      token,
      email: normalizedEmail,
      userId: user.id,
      expires_at: expiresAt,
      used: false,
      created_at: new Date().toISOString(),
    };

    const key = `password_reset_${token}`;

    await sql`
      INSERT INTO system_settings (key, value, updated_at)
      VALUES (${key}, ${JSON.stringify(tokenData)}, now())
      ON CONFLICT (key) DO UPDATE
      SET value = EXCLUDED.value, updated_at = now();
    `;

    // 3. Construir el enlace
    let baseUrl =
      origin && typeof origin === 'string' && origin.trim() ? origin.trim() : (process.env.APP_URL || '');
    if (!baseUrl) {
      if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
        baseUrl = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
      } else if (process.env.VERCEL_URL) {
        baseUrl = `https://${process.env.VERCEL_URL}`;
      } else {
        baseUrl = 'http://localhost:5173';
      }
    }
    const resetLink = `${baseUrl.replace(/\/$/, '')}/restablecer-contrasena?token=${token}`;

    // 4. Enviar email vía Resend si está configurado
    const resendApiKey =
      process.env.RESEND_API_KEY || 're_H3Eopa5E_GQXBHoxdyUYbjPRXDTmXFD1s';
    const fromSender =
      process.env.RESEND_FROM_EMAIL || 'Club Atlético Nueva Vizcaya <notificaciones@clubnuevavizcaya.com.ar>';

    let emailSent = false;
    let resendError: string | null = null;

    if (resendApiKey) {
      try {
        const emailHtml = buildEmailHtml(user.full_name || 'Socio', resetLink);
        const emailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey.trim()}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromSender,
            to: [normalizedEmail],
            subject: 'Recuperá tu contraseña — Club Atlético Nueva Vizcaya',
            html: emailHtml,
          }),
        });

        if (emailRes.ok) {
          emailSent = true;
        } else {
          const errBody: any = await emailRes.json().catch(() => ({}));
          console.error('[Resend Error]', errBody);
          resendError = errBody?.message || 'Error enviando email con Resend';

          // Fallback a onboarding@resend.dev si el remitente personalizado tiene algún problema
          if (fromSender !== 'Club Atlético Nueva Vizcaya <onboarding@resend.dev>') {
            console.log('⚠️ Reintentando con onboarding@resend.dev...');
            const fallbackRes = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${resendApiKey.trim()}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from: 'Club Atlético Nueva Vizcaya <onboarding@resend.dev>',
                to: [normalizedEmail],
                subject: 'Recuperá tu contraseña — Club Atlético Nueva Vizcaya',
                html: emailHtml,
              }),
            });
            if (fallbackRes.ok) {
              emailSent = true;
              resendError = null;
            } else {
              const fallbackErr: any = await fallbackRes.json().catch(() => ({}));
              console.error('[Resend Fallback Error]', fallbackErr);
            }
          }
        }
      } catch (err: any) {
        console.error('[Resend Exception]', err);
        resendError = err?.message || String(err);
      }
    } else {
      console.log('⚠️ [PasswordReset] RESEND_API_KEY no configurada. Enlace generado:', resetLink);
    }

    const isDev = process.env.NODE_ENV !== 'production';

    // Si falló el envío de email, proporcionamos devResetLink para no bloquear al usuario
    if (!emailSent) {
      console.warn('[PasswordReset] No se pudo despachar el email. Error:', resendError);
      return res.status(200).json({
        ok: true,
        emailSent: false,
        resendError: isDev ? resendError : undefined,
        message: 'Si el correo electrónico está registrado, recibirás un enlace de recuperación.',
        devResetLink: resetLink,
      });
    }

    return res.status(200).json({
      ok: true,
      emailSent: true,
      message: 'Si el correo electrónico está registrado, recibirás un enlace de recuperación.',
      devResetLink: isDev ? resetLink : undefined,
    });
  } catch (err: any) {
    console.error('[PasswordReset Error]', err);
    return res.status(500).json({
      error: 'Error interno del servidor al procesar la recuperación de contraseña.',
      details: process.env.NODE_ENV !== 'production' ? err?.message : undefined,
    });
  }
}

function buildEmailHtml(userName: string, resetLink: string): string {
  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Recuperar contraseña - C.A.N.V.</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0b0c10; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e2e8f0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #0b0c10; padding: 40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 560px; background-color: #151821; border-radius: 16px; border: 1px solid #2d3748; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);">
          <tr>
            <td style="background: linear-gradient(135deg, #a51212 0%, #700c0c 100%); padding: 32px 24px; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 22px; font-weight: 800; letter-spacing: 0.5px;">CLUB ATLÉTICO NUEVA VIZCAYA</h1>
              <p style="margin: 6px 0 0; color: #fecaca; font-size: 13px; font-weight: 500; text-transform: uppercase; letter-spacing: 1px;">Fundado en 1980 • Entre Ríos</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 32px 24px 28px;">
              <h2 style="margin: 0 0 16px; color: #ffffff; font-size: 20px; font-weight: 700;">Recuperación de contraseña</h2>
              <p style="margin: 0 0 20px; color: #cbd5e1; font-size: 15px; line-height: 1.6;">
                Hola <strong>${userName}</strong>,<br><br>
                Recibimos una solicitud para restablecer la contraseña de tu cuenta en el portal del club. Hacé clic en el botón siguiente para elegir tu nueva contraseña:
              </p>
              
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 28px 0;">
                <tr>
                  <td align="center">
                    <a href="${resetLink}" target="_blank" style="display: inline-block; background-color: #dc2626; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 700; padding: 14px 30px; border-radius: 8px; box-shadow: 0 4px 14px rgba(220, 38, 38, 0.4); text-align: center;">
                      Restablecer mi Contraseña
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 0 0 10px; color: #94a3b8; font-size: 13px; line-height: 1.5;">
                O si el botón no abre correctamente, copiá y pegá el siguiente enlace en tu navegador:
              </p>
              <div style="background-color: #0b0c10; border: 1px solid #334155; border-radius: 6px; padding: 12px; word-break: break-all; font-family: monospace; font-size: 12px; color: #38bdf8; margin-bottom: 24px;">
                <a href="${resetLink}" style="color: #38bdf8; text-decoration: underline;">${resetLink}</a>
              </div>

              <div style="border-left: 3px solid #eab308; background-color: rgba(234, 179, 8, 0.08); padding: 12px 16px; border-radius: 4px; margin-bottom: 12px;">
                <p style="margin: 0; color: #fde047; font-size: 13px; line-height: 1.5;">
                  ⏱ <strong>Importante:</strong> Este enlace tiene una validez de <strong>1 hora</strong> y solo puede ser utilizado una sola vez. Si no solicitaste este cambio, podés ignorar este correo sin problemas.
                </p>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background-color: #0f121a; padding: 18px 24px; border-top: 1px solid #1e293b; text-align: center;">
              <p style="margin: 0 0 4px; color: #64748b; font-size: 12px;">
                © Club Atlético Nueva Vizcaya • Portal Oficial de Socios
              </p>
              <p style="margin: 0; color: #475569; font-size: 11px;">
                Por seguridad, no compartas este enlace con nadie.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}
