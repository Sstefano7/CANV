import { AuthenticateWithRedirectCallback } from '@clerk/react';

export default function SsoCallbackPage() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#f8fafc',
        fontFamily: 'var(--font-body)',
        padding: '20px',
      }}
    >
      <div
        style={{
          background: 'white',
          padding: '32px',
          borderRadius: '16px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
          textAlign: 'center',
          maxWidth: '400px',
          width: '100%',
        }}
      >
        <div
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '50%',
            background: 'rgba(229, 37, 33, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
          }}
        >
          <span className="spinner" style={{ width: 24, height: 24, borderWidth: 3 }} />
        </div>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 8px' }}>
          Conectando con Google...
        </h2>
        <p style={{ fontSize: '0.88rem', color: '#64748b', margin: 0 }}>
          Estamos verificando tu cuenta con el Club Atlético Nueva Vizcaya.
        </p>
        <AuthenticateWithRedirectCallback
          signInForceRedirectUrl="/mi-cuenta"
          signUpForceRedirectUrl="/cuenta-pendiente"
        />
      </div>
    </div>
  );
}
