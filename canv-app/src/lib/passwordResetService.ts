export interface RequestResetResult {
  ok: boolean;
  message: string;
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
 * Llama al endpoint de backend /api/send-reset. El navegador nunca genera ni
 * persiste tokens de recuperación.
 */
export async function requestPasswordReset(email: string): Promise<RequestResetResult> {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const res = await fetch('/api/send-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizedEmail }),
    });

    if (res.ok) {
      const data = await res.json();
      return {
        ok: true,
        message:
          data.message ||
          'Si el correo electrónico está registrado, recibirás un enlace de recuperación.',
      };
    }

    const errData = await res.json().catch(() => ({}));
    return {
      ok: false,
      message: errData.error || 'No se pudo procesar la solicitud. Intentá nuevamente más tarde.',
      error: errData.error,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: 'No se pudo procesar la solicitud. Intentá nuevamente más tarde.',
      error: msg,
    };
  }
}

/**
 * Valida si un token existe, no ha sido usado y no ha expirado.
 */
export async function validateResetToken(token: string): Promise<ValidateTokenResult> {
  try {
    const res = await fetch(`/api/password-reset/validate?token=${encodeURIComponent(token)}`);
    return await res.json();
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
  if (!isValidPassword(newPass)) {
    return {
      success: false,
      error: 'La contraseña debe tener 12 caracteres, mayúscula, minúscula y número.',
    };
  }

  try {
    const response = await fetch('/api/password-reset/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password: newPass }),
    });
    const res = await response.json().catch(() => ({}));
    if (!response.ok || res.error) {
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
  if (!isValidPassword(newPass)) {
    return {
      success: false,
      error: 'La contraseña debe tener 12 caracteres, mayúscula, minúscula y número.',
    };
  }

  try {
    const response = await fetch('/api/auth/admin-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, password: newPass }),
    });
    const res = await response.json().catch(() => ({}));
    if (!response.ok || res.error) {
      return { success: false, error: res.error };
    }
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg || 'Error al actualizar la contraseña del usuario.' };
  }
}

function isValidPassword(password: string): boolean {
  return (
    password.length >= 12 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password)
  );
}
