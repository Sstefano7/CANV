import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowLeft, CheckCircle, AlertCircle, ShieldAlert, ExternalLink, Copy, Check } from '../../icons';
import { requestPasswordReset } from '../../lib/passwordResetService';
import './AuthPages.css';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [devResetLink, setDevResetLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const clubEmail = 'clubatleticonuevavizcaya@gmail.com';

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(clubEmail);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Por favor ingresá tu correo electrónico.');
      return;
    }

    setLoading(true);
    setError(null);

    const result = await requestPasswordReset(email);
    setLoading(false);

    if (result.ok) {
      setSuccess(true);
      if (result.devResetLink) {
        setDevResetLink(result.devResetLink);
      }
    } else {
      setError(result.error || result.message || 'Error al procesar la solicitud.');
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

          <h1 className="auth-title">Recuperar contraseña</h1>
          <p className="auth-subtitle">
            Ingresá tu correo electrónico registrado y te enviaremos un enlace seguro para crear tu nueva contraseña.
          </p>

          {error && (
            <div className="auth-error">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {success ? (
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
                ¡Revisá tu correo!
              </h2>

              <p
                style={{
                  color: 'var(--color-text-light)',
                  fontSize: 'var(--text-sm)',
                  lineHeight: 1.6,
                  marginBottom: 'var(--space-6)',
                }}
              >
                Si existe una cuenta asociada a <strong>{email}</strong>, recibirás un correo con el
                enlace para crear una nueva contraseña. El enlace es válido durante <strong>1 hora</strong>.
              </p>

              {devResetLink && (
                <div
                  style={{
                    background: 'rgba(234, 179, 8, 0.1)',
                    border: '1px solid rgba(234, 179, 8, 0.3)',
                    borderRadius: 'var(--radius-md)',
                    padding: 'var(--space-3) var(--space-4)',
                    marginBottom: 'var(--space-6)',
                    textAlign: 'left',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                      color: '#facc15',
                      fontWeight: 600,
                      fontSize: 'var(--text-xs)',
                      marginBottom: 'var(--space-1)',
                    }}
                  >
                    <ShieldAlert size={14} /> Enlace de Restablecimiento Directo
                  </div>
                  <p
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--color-text-light)',
                      marginBottom: 'var(--space-2)',
                    }}
                  >
                    Podés continuar directamente haciendo clic en el siguiente enlace:
                  </p>
                  <a
                    href={devResetLink}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 'var(--text-xs)',
                      color: 'var(--color-primary-light)',
                      wordBreak: 'break-all',
                      fontWeight: 600,
                    }}
                  >
                    Abrir enlace de restablecimiento <ExternalLink size={12} />
                  </a>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <Link to="/login" className="btn btn-primary" style={{ justifyContent: 'center' }}>
                  <ArrowLeft size={16} /> Volver a Iniciar Sesión
                </Link>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setSuccess(false);
                    setDevResetLink(null);
                  }}
                >
                  Probar con otro correo
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="auth-form" noValidate>
              <div className="form-group">
                <label htmlFor="reset-email" className="form-label">
                  Correo Electrónico
                </label>
                <div className="input-icon-wrap">
                  <input
                    id="reset-email"
                    type="email"
                    className="form-input"
                    placeholder="tu@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoFocus
                    autoComplete="email"
                  />
                  <span
                    style={{
                      position: 'absolute',
                      right: 'var(--space-3)',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--color-text-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      pointerEvents: 'none',
                    }}
                  >
                    <Mail size={18} />
                  </span>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-lg auth-submit"
                disabled={loading}
                style={{ marginTop: 'var(--space-2)' }}
              >
                {loading ? (
                  <span className="spinner" />
                ) : (
                  <>
                    <Mail size={18} /> Enviar enlace de recuperación
                  </>
                )}
              </button>

              <div className="auth-switch" style={{ marginTop: 'var(--space-4)' }}>
                <Link to="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <ArrowLeft size={14} /> Volver al Inicio de Sesión
                </Link>
              </div>
            </form>
          )}

          {/* Contacto institucional con Secretaría */}
          <div
            style={{
              marginTop: 'var(--space-6)',
              paddingTop: 'var(--space-4)',
              borderTop: '1px solid var(--color-border)',
              fontSize: 'var(--text-xs)',
              color: 'var(--color-text-muted)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-2)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
              <span>¿No tenés acceso a tu correo?</span>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="btn btn-sm btn-outline"
                style={{ padding: '2px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                title="Copiar correo de secretaría"
              >
                {copied ? <Check size={12} style={{ color: '#22c55e' }} /> : <Copy size={12} />}
                {copied ? 'Copiado' : 'Copiar email'}
              </button>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--color-text-light)' }}>
              Escribí a <strong style={{ color: 'var(--color-primary-light)' }}>{clubEmail}</strong> o acercate a la secretaría del club en los horarios de atención.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
