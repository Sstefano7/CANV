/** Requisitos de contraseña: 12+ caracteres con mayúscula, minúscula y número. */
export function validPassword(password: unknown): password is string {
  return (
    typeof password === 'string' &&
    password.length >= 12 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password)
  );
}

/** Escapa texto para interpolar de forma segura en HTML. */
export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>'"]/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;',
      })[char] || char,
  );
}
