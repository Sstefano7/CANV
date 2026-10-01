import { db } from './db';

export interface RequestResetResult {
  ok: boolean;
  message: string;
  devResetLink?: string;
  error?: string;
}

export interface ValidateTokenResult {
  valid: boolean;
  email?: string;
  error?: string;
}

export interface ResetPasswordResult {
  success: boolean;
  error?: string;
}

/**
 * Solicita el restablecimiento de contraseña.
 * Llama al endpoint de backend /api/send-reset para enviar el email con Resend de forma segura.
 * Si estamos en entorno de desarrollo o el servidor no tiene API configurada, utiliza el fallback en DB directa.
 */
export async function requestPasswordReset(email: string): Promise<RequestResetResult> {
  const normalizedEmail = email.trim().toLowerCase();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  try {
    const res = await fetch('/api/send-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizedEmail, origin }),
    });

    if (res.ok) {
      const data = await res.json();
      return {
        ok: true,
        message: data.message || 'Si el correo electrónico está registrado, recibirás un enlace de recuperación.',
        devResetLink: data.devResetLink,
      };
    }

    const errData = await res.json().catch(() => ({}));
    if (res.status === 404 || res.status === 405 || res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504) {
      // Si el endpoint no existe, no permite POST o falla el servidor, usamos fallback directo con DB
      console.warn(`[PasswordReset] El endpoint /api/send-reset devolvió estado ${res.status}. Ejecutando fallback directo.`);
      return await fallbackDirectReset(normalizedEmail, origin);
    }

    return {
      ok: false,
      message: errData.error || 'No se pudo procesar la solicitud. Intentá nuevamente más tarde.',
      error: errData.error,
    };
  } catch (err: unknown) {
    // Si fetch falla por red o endpoint ausente, probamos fallback directo
    console.warn('[PasswordReset] Error llamando /api/send-reset, recurriendo a DB directa:', err);
    return await fallbackDirectReset(normalizedEmail, origin);
  }
}

/**
 * Fallback cliente directo cuando no corre la API de Vercel (p. ej. pruebas locales o dev)
 */
async function fallbackDirectReset(email: string, origin: string): Promise<RequestResetResult> {
  try {
    // Generar token criptográfico en el navegador
    const array = new Uint8Array(24);
    window.crypto.getRandomValues(array);
    const token = Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hora

    const res = await db.auth.storeResetToken(email, token, expiresAt);
    if (res.error) {
      // Para seguridad en producción no revelamos si existe el email, pero en dev es útil
      return {
        ok: true,
        message: 'Si el correo electrónico está registrado, recibirás un enlace de recuperación.',
      };
    }

    const devResetLink = `${origin}/restablecer-contrasena?token=${token}`;

    return {
      ok: true,
      message: 'Si el correo electrónico está registrado, recibirás un enlace de recuperación.',
      devResetLink: import.meta.env.DEV ? devResetLink : undefined,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: 'Error al conectar con la base de datos.',
      error: msg,
    };
  }
}

/**
 * Valida si un token existe, no ha sido usado y no ha expirado.
 */
export async function validateResetToken(token: string): Promise<ValidateTokenResult> {
  try {
    return await db.auth.validateResetToken(token);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { valid: false, error: msg || 'Error al validar el enlace de recuperación.' };
  }
}

/**
 * Restablece la contraseña del usuario asociada al token.
 */
export async function resetPasswordWithToken(
  token: string,
  newPass: string,
): Promise<ResetPasswordResult> {
  if (!newPass || newPass.length < 6) {
    return { success: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
  }

  try {
    const res = await db.auth.resetPasswordWithToken(token, newPass);
    if (res.error) {
      return { success: false, error: res.error };
    }
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg || 'Error al restablecer la contraseña.' };
  }
}

/**
 * Permite a un administrador del club restablecer la contraseña de un socio desde el panel.
 */
export async function adminSetUserPassword(
  userId: string,
  newPass: string,
): Promise<ResetPasswordResult> {
  if (!newPass || newPass.length < 6) {
    return { success: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
  }

  try {
    const res = await db.auth.adminSetUserPassword(userId, newPass);
    if (res.error) {
      return { success: false, error: res.error };
    }
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg || 'Error al actualizar la contraseña del usuario.' };
  }
}

