import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Clock, Mail, Phone, RefreshCw } from '../../icons';
import './AuthPages.css';

export default function PendingPage() {
  const { profile, signOut, accountStatus, refreshProfile } = useAuth();
  const [checking, setChecking] = useState(false);
  const navigate = useNavigate();

  // Polling cada 8 segundos para detectar si el admin aprobó sin requerir F5
  useEffect(() => {
    const interval = setInterval(() => {
      refreshProfile();
    }, 8000);
    return () => clearInterval(interval);
  }, [refreshProfile]);

  // Cuando el admin aprueba al usuario (detectado vía refresh de perfil),
  // redirigir automáticamente al dashboard sin necesidad de cerrar sesión.
  useEffect(() => {
    if (accountStatus === 'aprobado') {
      navigate('/mi-cuenta', { replace: true });
    } else if (accountStatus === 'rechazado') {
      navigate('/cuenta-rechazada', { replace: true });
    }
  }, [accountStatus, navigate]);

  const handleManualCheck = async () => {
    setChecking(true);
    try {
      await refreshProfile();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-bg">
        <img src="/images/club/primera.jpg" alt="Fondo CANV" />
        <div className="auth-bg-overlay" />
      </div>

      <div className="auth-card-wrap">
        <div className="auth-card" style={{ textAlign: 'center', maxWidth: '480px' }}>
          <div className="auth-logo">
            <img src="/escudo.png" alt="C.A.N.V." />
            <div>
              <div className="auth-logo-name">C.A.N.V.</div>
              <div className="auth-logo-sub">Solicitud en Revisión</div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              marginBottom: 'var(--space-4)',
              color: 'var(--color-primary)',
            }}
          >
            <Clock size={56} />
          </div>

          <h1 className="auth-title" style={{ fontSize: 'var(--text-2xl)' }}>
            Tu solicitud está siendo revisada
          </h1>

          <p className="auth-subtitle" style={{ lineHeight: 1.6, marginBottom: 'var(--space-6)' }}>
            Hola <strong>{profile?.full_name?.split(' ')[0] ?? 'socio'}</strong>, recibimos tu
            solicitud de asociación al
            <strong> Club Atlético Nueva Vizcaya</strong>.
            <br />
            <br />
            La administración del club la está revisando. Te contactaremos a la brevedad para
            completar el proceso.
          </p>

          <div
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-4)',
              marginBottom: 'var(--space-6)',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              fontSize: 'var(--text-sm)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Mail size={16} /> <strong>Email registrado:</strong> {profile?.email}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Phone size={16} /> <strong>Teléfono:</strong> {profile?.phone ?? 'No informado'}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <button
              onClick={handleManualCheck}
              disabled={checking}
              className="btn btn-secondary btn-lg"
              style={{ justifyContent: 'center', gap: '8px' }}
            >
              {checking ? (
                <>
                  <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                  Verificando...
                </>
              ) : (
                <>
                  <RefreshCw size={16} />
                  Comprobar aprobación ahora
                </>
              )}
            </button>
            <Link to="/" className="btn btn-primary btn-lg" style={{ justifyContent: 'center' }}>
              Volver al sitio del club
            </Link>
            <button
              onClick={signOut}
              className="btn btn-outline btn-lg"
              style={{ justifyContent: 'center' }}
            >
              Cerrar sesión
            </button>
          </div>

          <p
            style={{
              marginTop: 'var(--space-6)',
              fontSize: 'var(--text-xs)',
              color: 'var(--color-text-muted)',
            }}
          >
            ¿Tenés alguna consulta? Visitá nuestras oficinas o escribinos.
          </p>
        </div>
      </div>
    </div>
  );
}
