import crypto from 'node:crypto';
import { body, escapeHtml, hash, method, requestIp, sql, type ApiRequest, type ApiResponse } from '../server/api-shared.js';

const GENERIC_MESSAGE = 'Si el correo electrónico está registrado, recibirás un enlace de recuperación.';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!method(req, res, ['POST'])) return;
  const { email } = body<{ email?: unknown }>(req);
  if (typeof email !== 'string' || !email.trim()) {
    return res.status(400).json({ error: 'El correo electrónico es obligatorio.' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  const db = sql();
  const emailHash = hash(normalizedEmail);
  const ipHash = hash(requestIp(req));
  const recent = await db`
    SELECT
      count(*) FILTER (WHERE email_hash = ${emailHash})::int AS email_count,
      count(*) FILTER (WHERE ip_hash = ${ipHash})::int AS ip_count
    FROM password_reset_requests
    WHERE created_at > now() - interval '1 hour'
  `;
  if ((recent[0]?.email_count || 0) >= 3 || (recent[0]?.ip_count || 0) >= 10) {
    return res.status(429).json({ error: 'Demasiadas solicitudes. Intentá nuevamente más tarde.' });
  }
  await db`INSERT INTO password_reset_requests (email_hash, ip_hash) VALUES (${emailHash}, ${ipHash})`;

  const users = await db`SELECT id, full_name, email FROM profiles WHERE lower(email) = ${normalizedEmail} LIMIT 1`;
  if (!users[0]) return res.status(200).json({ ok: true, message: GENERIC_MESSAGE });

  const appUrl = process.env.APP_URL?.replace(/\/$/, '');
  const resendApiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!appUrl?.startsWith('https://') || !resendApiKey || !from) {
    console.error('[PasswordReset] Configuración server-side incompleta.');
    return res.status(503).json({ error: 'El servicio de recuperación no está disponible temporalmente.' });
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await db`UPDATE password_resets SET used = true WHERE lower(email) = ${normalizedEmail} AND used = false`;
  await db`
    INSERT INTO password_resets (email, token_hash, expires_at, used)
    VALUES (${normalizedEmail}, ${hash(token)}, ${expiresAt}, false)
  `;

  const resetLink = `${appUrl}/restablecer-contrasena?token=${token}`;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [normalizedEmail],
      subject: 'Recuperá tu contraseña - Club Atlético Nueva Vizcaya',
      html: emailHtml(users[0].full_name || 'Socio', resetLink),
    }),
  });
  if (!response.ok) {
    console.error('[PasswordReset] Resend rechazó el envío.', response.status);
    return res.status(503).json({ error: 'No se pudo enviar el correo. Intentá nuevamente más tarde.' });
  }
  return res.status(200).json({ ok: true, message: GENERIC_MESSAGE });
}

function emailHtml(name: string, resetLink: string): string {
  const safeName = escapeHtml(name);
  const safeLink = escapeHtml(resetLink);
  return `<!doctype html><html lang="es"><body style="font-family:Arial,sans-serif;color:#172033">
    <h1>Club Atlético Nueva Vizcaya</h1>
    <p>Hola <strong>${safeName}</strong>,</p>
    <p>Recibimos una solicitud para restablecer tu contraseña. El enlace vence en una hora y solo puede usarse una vez.</p>
    <p><a href="${safeLink}">Restablecer mi contraseña</a></p>
    <p>Si no solicitaste este cambio, podés ignorar este correo.</p>
  </body></html>`;
}
