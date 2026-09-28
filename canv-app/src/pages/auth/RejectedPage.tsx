import { Link } from 'react-router-dom';
import { AlertCircle, Calendar, MapPin, Home } from '../../icons';
import './AuthPages.css';

export default function RejectedPage() {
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
              <div className="auth-logo-sub">Solicitud no Admitida</div>
            </div>
          </div>

          <div
            style={{ display: 'flex', justifyContent: 'center', marginBottom: 'var(--space-4)' }}
          >
            <AlertCircle size={56} color="#dc2626" />
          </div>

          <h1 className="auth-title" style={{ fontSize: 'var(--text-2xl)', color: '#dc2626' }}>
            Solicitud no admitida
          </h1>

          <p className="auth-subtitle" style={{ lineHeight: 1.7, marginBottom: 'var(--space-6)' }}>
            Tu solicitud de asociación al <strong>Club Atlético Nueva Vizcaya</strong> no fue
            admitida por la administración del club.
          </p>

          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fca5a5',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-5)',
              marginBottom: 'var(--space-6)',
            }}
          >
            <p style={{ fontSize: 'var(--text-sm)', color: '#991b1b', margin: 0, lineHeight: 1.6 }}>
              Si considerás que esto es un error o necesitás más información sobre los motivos,
              <strong>
                {' '}
                dirigite personalmente a las oficinas del Club Atlético Nueva Vizcaya
              </strong>
              . Nuestro equipo administrativo te atenderá y podrá brindarte todos los detalles.
            </p>
          </div>

          <div
            style={{
              background: 'var(--color-surface)',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-4)',
              marginBottom: 'var(--space-6)',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              fontSize: 'var(--text-sm)',
              color: 'var(--color-text-light)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Home size={16} /> <strong>Oficinas del Club</strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Calendar size={16} /> Lunes a Viernes — Horario de secretaría
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MapPin size={16} /> Nueva Vizcaya, Entre Ríos
            </div>
          </div>

          <Link
            to="/"
            className="btn btn-primary btn-lg"
            style={{ width: '100%', justifyContent: 'center' }}
          >
            Volver al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}
