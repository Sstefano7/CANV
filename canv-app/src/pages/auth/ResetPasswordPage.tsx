import { useEffect, useState } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { Eye, Key, CheckCircle, AlertCircle, ArrowLeft, Lock } from '../../icons';
import { validateResetToken, resetPasswordWithToken } from '../../lib/passwordResetService';
import './AuthPages.css';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setChecking(false);
      setTokenValid(false);
      setTokenError('No se proporcionó ningún token de recuperación de contraseña.');
      return;
    }

    let isMounted = true;

    async function checkToken() {
      setChecking(true);
      const res = await validateResetToken(token);
      if (!isMounted) return;

      if (res.valid) {
        setTokenValid(true);
        setUserEmail(res.email || null);
      } else {
        setTokenValid(false);
        setTokenError(res.error || 'El enlace de recuperación es inválido o ha expirado.');
      }
      setChecking(false);
    }

    checkToken();

    return () => {
      isMounted = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!isValidPassword(password)) {
      setSubmitError('La contraseña debe tener 12 caracteres, mayúscula, minúscula y número.');
      return;
    }

    if (password !== confirmPassword) {
      setSubmitError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    const res = await resetPasswordWithToken(token, password);
    setSubmitting(false);

    if (res.success) {
      setSuccess(true);
    } else {
      setSubmitError(res.error || 'No se pudo actualizar la contraseña.');
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-bg">
        <img
          src="/images/gallery/IMG-20260215-WA0018.jpg"
          alt="CANV Cancha"
          onError={(e) => {
            (e.target as HTMLElement).style.display = 'none';
          }}
        />
        <div className="auth-bg-overlay" />
      </div>

      <div className="auth-card-wrap">
        <div className="auth-card">
          <div className="auth-logo">
            <img src="/escudo.png" alt="Escudo CANV" />
            <div>
              <div className="auth-logo-name">C.A.N.V.</div>
              <div className="auth-logo-sub">Club Atlético Nueva Vizcaya</div>
            </div>
          </div>

          {checking ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-8) 0' }}>
              <span className="spinner" style={{ width: 40, height: 40, borderWidth: 3 }} />
              <p
                style={{
                  marginTop: 'var(--space-4)',
                  color: 'var(--color-text-muted)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                Verificando enlace de seguridad...
              </p>
            </div>
          ) : !tokenValid ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-2) 0' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  background: 'rgba(239, 68, 68, 0.15)',
                  color: '#ef4444',
                  marginBottom: 'var(--space-4)',
                }}
              >
                <AlertCircle size={32} />
              </div>

              <h2
                style={{
                  fontSize: 'var(--text-xl)',
                  fontWeight: 700,
                  marginBottom: 'var(--space-2)',
                  color: 'var(--color-text-primary)',
                }}
              >
                Enlace no válido o expirado
              </h2>

              <p
                style={{
                  color: 'var(--color-text-light)',
                  fontSize: 'var(--text-sm)',
                  lineHeight: 1.6,
                  marginBottom: 'var(--space-6)',
                }}
              >
                {tokenError ||
                  'Este enlace de recuperación ya fue utilizado o caducó por haber superado el límite de 1 hora.'}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <Link
                  to="/olvide-contrasena"
                  className="btn btn-primary"
                  style={{ justifyContent: 'center' }}
                >
                  <Key size={16} /> Solicitar un nuevo enlace
                </Link>
                <Link to="/login" className="btn btn-outline" style={{ justifyContent: 'center' }}>
                  <ArrowLeft size={16} /> Volver a Iniciar Sesión
                </Link>
              </div>
            </div>
          ) : success ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-2) 0' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  background: 'rgba(34, 197, 94, 0.15)',
                  color: '#22c55e',
                  marginBottom: 'var(--space-4)',
                }}
              >
                <CheckCircle size={32} />
              </div>

              <h2
                style={{
                  fontSize: 'var(--text-xl)',
                  fontWeight: 700,
                  marginBottom: 'var(--space-2)',
                  color: 'var(--color-text-primary)',
                }}
              >
                ¡Contraseña actualizada!
              </h2>

              <p
                style={{
                  color: 'var(--color-text-light)',
                  fontSize: 'var(--text-sm)',
                  lineHeight: 1.6,
                  marginBottom: 'var(--space-6)',
                }}
              >
                Tu contraseña ha sido restablecida exitosamente. Ya podés iniciar sesión con tu
                nueva clave.
              </p>

              <button
                type="button"
                className="btn btn-primary btn-lg"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() => navigate('/login')}
              >
                Ir a Iniciar Sesión
              </button>
            </div>
          ) : (
            <div>
              <h1 className="auth-title">Creá tu nueva contraseña</h1>
              <p className="auth-subtitle">
                {userEmail
                  ? `Establecé una nueva clave segura para ${userEmail}.`
                  : 'Ingresá tu nueva clave para acceder al portal.'}
              </p>

              {submitError && (
                <div className="auth-error">
                  <AlertCircle size={18} />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="auth-form" noValidate>
                <div className="form-group">
                  <label htmlFor="new-password" className="form-label">
                    Nueva Contraseña
                  </label>
                  <div className="input-icon-wrap">
                    <input
                      id="new-password"
                      type={showPassword ? 'text' : 'password'}
                      className="form-input"
                      placeholder="12+ caracteres, mayúscula, minúscula y número"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoFocus
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="input-icon-btn"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Ocultar' : 'Mostrar'}
                    >
                      <Eye size={18} />
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="confirm-password" className="form-label">
                    Confirmar Nueva Contraseña
                  </label>
                  <div className="input-icon-wrap">
                    <input
                      id="confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      className="form-input"
                      placeholder="Repetí tu nueva contraseña"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="input-icon-btn"
                      onClick={() => setShowConfirmPassword((s) => !s)}
                      aria-label={showConfirmPassword ? 'Ocultar' : 'Mostrar'}
                    >
                      <Eye size={18} />
                    </button>
                  </div>
                </div>

                {/* Validaciones visuales */}
                <div
                  style={{
                    fontSize: 'var(--text-xs)',
                    color: 'var(--color-text-muted)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    padding: 'var(--space-2) 0',
                  }}
                >
                  <span
                    style={{
                      color: isValidPassword(password) ? '#22c55e' : 'inherit',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    • 12 caracteres, mayúscula, minúscula y número{' '}
                    {isValidPassword(password) && '✓'}
                  </span>
                  <span
                    style={{
                      color:
                        password && confirmPassword && password === confirmPassword
                          ? '#22c55e'
                          : 'inherit',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    • Las contraseñas coinciden{' '}
                    {password && confirmPassword && password === confirmPassword && '✓'}
                  </span>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-lg auth-submit"
                  disabled={submitting}
                >
                  {submitting ? (
                    <span className="spinner" />
                  ) : (
                    <>
                      <Lock size={18} /> Restablecer Contraseña
                    </>
                  )}
                </button>

                <div className="auth-switch" style={{ marginTop: 'var(--space-4)' }}>
                  <Link
                    to="/login"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <ArrowLeft size={14} /> Cancelar y volver al Login
                  </Link>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function isValidPassword(password: string): boolean {
  return (
    password.length >= 12 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password)
  );
}
