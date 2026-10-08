import React, { useState } from 'react';
import { useClerk } from '@clerk/react';
import { useClerkConfig } from '../../context/clerkConfigContext';

interface GoogleAuthButtonProps {
  mode?: 'login' | 'register';
  text?: string;
  className?: string;
}

export function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.04 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  );
}

const buttonBaseStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '12px',
  width: '100%',
  padding: '12px 18px',
  borderRadius: '12px',
  backgroundColor: '#ffffff',
  color: '#1f2937',
  border: '1.5px solid #e5e7eb',
  fontSize: '0.95rem',
  fontWeight: 600,
  fontFamily: 'var(--font-heading, inherit)',
  cursor: 'pointer',
  transition: 'all 0.18s ease',
  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
  boxSizing: 'border-box',
};

/**
 * Componente activo que conecta directamente con Google OAuth
 * usando la instancia de Clerk y redirige a accounts.google.com
 * sin mostrar modales genéricos ni pantallas intermedias.
 */
function ActiveClerkGoogleButton({
  mode,
  label,
  className,
}: {
  mode: 'login' | 'register';
  label: string;
  className: string;
}) {
  const clerk = useClerk();
  const [loading, setLoading] = useState(false);

  const handleGoogleRedirect = async () => {
    if (loading) return;
    setLoading(true);

    const redirectUrl = `${window.location.origin}/sso-callback`;
    const redirectUrlComplete = `${window.location.origin}/sso-callback`;

    try {
      if (mode === 'register') {
        await clerk.client.signUp.authenticateWithRedirect({
          strategy: 'oauth_google',
          redirectUrl,
          redirectUrlComplete,
        });
        return;
      }

      await clerk.client.signIn.authenticateWithRedirect({
        strategy: 'oauth_google',
        redirectUrl,
        redirectUrlComplete,
      });
    } catch (err: unknown) {
      console.warn('[GoogleAuth] Reintentando con flujo alternativo...', err);
      try {
        if (mode === 'register') {
          await clerk.client.signIn.authenticateWithRedirect({
            strategy: 'oauth_google',
            redirectUrl,
            redirectUrlComplete,
          });
        } else {
          await clerk.client.signUp.authenticateWithRedirect({
            strategy: 'oauth_google',
            redirectUrl,
            redirectUrlComplete,
          });
        }
      } catch (err2) {
        console.error('[GoogleAuth] Error al conectar con Google:', err2);
        setLoading(false);
      }
    }
  };

  return (
    <button
      type="button"
      className={`btn-google-auth ${className}`}
      style={{
        ...buttonBaseStyle,
        opacity: loading ? 0.75 : 1,
        cursor: loading ? 'wait' : 'pointer',
      }}
      onClick={handleGoogleRedirect}
      disabled={loading}
      onMouseEnter={(e) => {
        if (!loading) {
          e.currentTarget.style.backgroundColor = '#f9fafb';
          e.currentTarget.style.borderColor = '#d1d5db';
          e.currentTarget.style.transform = 'translateY(-1px)';
        }
      }}
      onMouseLeave={(e) => {
        if (!loading) {
          e.currentTarget.style.backgroundColor = '#ffffff';
          e.currentTarget.style.borderColor = '#e5e7eb';
          e.currentTarget.style.transform = 'translateY(0)';
        }
      }}
    >
      {loading ? (
        <>
          <span
            className="spinner"
            style={{ width: 18, height: 18, borderWidth: 2, display: 'inline-block' }}
          />
          <span>Abriendo Google...</span>
        </>
      ) : (
        <>
          <GoogleLogo />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

export default function GoogleAuthButton({
  mode = 'login',
  text,
  className = '',
}: GoogleAuthButtonProps) {
  const { isConfigured, openConfigHelp } = useClerkConfig();

  const label = text || (mode === 'register' ? 'Registrarme con Google' : 'Continuar con Google');

  if (isConfigured) {
    return <ActiveClerkGoogleButton mode={mode} label={label} className={className} />;
  }

  return (
    <button
      type="button"
      className={`btn-google-auth ${className}`}
      style={buttonBaseStyle}
      onClick={openConfigHelp}
      title="Hacé clic para configurar tu clave de Clerk y activar Google"
      onMouseEnter={(e) => {
        e.currentTarget.style.backgroundColor = '#f9fafb';
        e.currentTarget.style.borderColor = '#d1d5db';
        e.currentTarget.style.transform = 'translateY(-1px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = '#ffffff';
        e.currentTarget.style.borderColor = '#e5e7eb';
        e.currentTarget.style.transform = 'translateY(0)';
      }}
    >
      <GoogleLogo />
      <span>{label}</span>
    </button>
  );
}
