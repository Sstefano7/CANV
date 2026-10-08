import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Eye, LogIn, Star, AlertCircle } from '../../icons';
import GoogleAuthButton from '../../components/auth/GoogleAuthButton';
import './AuthPages.css';

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = (location.state as { from?: string })?.from ?? '/mi-cuenta';

  const [form, setForm] = useState({ email: '', password: '' });
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRejected, setIsRejected] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email || !form.password) {
      setError('Por favor completá todos los campos.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await signIn(form.email, form.password);
      if (res.error) {
        setError(res.error);
        return;
      }
      if (res.status === 'rechazado') {
        setIsRejected(true);
        navigate('/cuenta-rechazada', { replace: true });
        return;
      }
      if (res.status === 'pendiente') {
        navigate('/cuenta-pendiente', { replace: true });
        return;
      }
      if (res.status === 'admin' || res.status === 'superadmin') {
        navigate('/admin', { replace: true });
        return;
      }
      navigate(from, { replace: true });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Credenciales inválidas. Por favor intentá de nuevo.';
      if (
        msg.includes('Invalid login credentials') ||
        msg.includes('invalid_credentials') ||
        msg.includes('Email not confirmed')
      ) {
        setError('Email o contraseña incorrectos.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-bg">
        <img src="/images/club/primera.jpg" alt="Fondo CANV" />
        <div className="auth-bg-overlay" />
      </div>

      <div className="auth-card-wrap">
        <div className="auth-card">
          <div className="auth-logo">
            <img src="/escudo.png" alt="C.A.N.V." />
            <div>
              <div className="auth-logo-name">C.A.N.V.</div>
              <div className="auth-logo-sub">Portal de Socios</div>
            </div>
          </div>

          <h1 className="auth-title">Iniciar Sesión</h1>
          <p className="auth-subtitle">Accedé a tu cuenta para ver tu carnet y beneficios</p>

          {error && (
            <div
              className="auth-error"
              role="alert"
              style={
                isRejected
                  ? { background: '#fef2f2', borderColor: '#fca5a5', color: '#991b1b' }
                  : {}
              }
            >
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle size={16} /> <span>{error}</span>
              </div>
              {isRejected && (
                <div style={{ marginTop: 'var(--space-2)', fontSize: 'var(--text-sm)' }}>
                  <strong>Dirigite a las oficinas del club para más información.</strong>
                </div>
              )}
            </div>
          )}

          {/* Inicio de sesión rápido con Google / Gmail */}
          <div style={{ marginBottom: 'var(--space-4)' }}>
            <GoogleAuthButton mode="login" text="Continuar con Google" />
          </div>

          <div className="auth-divider" style={{ margin: 'var(--space-4) 0' }}>
            <span>o con tu correo y contraseña</span>
          </div>

          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            <div className="form-group">
              <label htmlFor="login-email" className="form-label">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                className="form-input"
                placeholder="tu@email.com"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                required
                autoComplete="email"
              />
            </div>

            <div className="form-group">
              <label htmlFor="login-password" className="form-label">
                Contraseña
                <Link
                  to="/olvide-contrasena"
                  className="form-label-link"
                >
                  ¿Olvidaste tu contraseña?
                </Link>
              </label>
              <div className="input-icon-wrap">
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  className="form-input"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="input-icon-btn"
                  onClick={() => setShowPass((s) => !s)}
                  aria-label={showPass ? 'Ocultar contraseña' : 'Ver contraseña'}
                >
                  <Eye size={18} />
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-lg auth-submit" disabled={loading}>
              {loading ? (
                <span className="spinner" />
              ) : (
                <>
                  <LogIn size={18} /> Ingresar
                </>
              )}
            </button>
          </form>

          <div className="auth-divider">
            <span>¿Todavía no sos socio?</span>
          </div>

          <Link to="/registro" className="btn btn-secondary btn-lg auth-submit">
            <Star size={16} /> Asociarme al club
          </Link>
        </div>
      </div>
    </div>
  );
}
