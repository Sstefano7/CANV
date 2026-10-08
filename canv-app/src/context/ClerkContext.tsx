import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ClerkProvider, useUser, useClerk } from '@clerk/react';
import { esES } from '@clerk/localizations';
import { useAuth } from './AuthContext';
import { useNavigate } from 'react-router-dom';

interface ClerkConfigContextValue {
  isConfigured: boolean;
  publishableKey: string | null;
  openConfigHelp: () => void;
}

const ClerkConfigContext = createContext<ClerkConfigContextValue>({
  isConfigured: false,
  publishableKey: null,
  openConfigHelp: () => {},
});

export function useClerkConfig() {
  return useContext(ClerkConfigContext);
}

/**
 * Componente interno que escucha los cambios en Clerk y sincroniza
 * automáticamente el usuario de Google con Neon Postgres (profiles y socios)
 */
function ClerkSyncBridge({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, user: clerkUser } = useUser();
  const { signOut: clerkSignOut } = useClerk();
  const { user: localUser, signInWithGoogle } = useAuth();
  const [syncing, setSyncing] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__clerkSignOut = clerkSignOut;
    }
  }, [clerkSignOut]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !clerkUser || syncing) return;

    const email = clerkUser.primaryEmailAddress?.emailAddress;
    if (!email) return;

    // Medida de seguridad: Validar que el correo esté verificado por Google antes de sincronizar
    const isEmailVerified =
      clerkUser.primaryEmailAddress?.verification?.status === 'verified';
    if (!isEmailVerified) {
      console.warn('[ClerkSync] El correo no está verificado en Google/Clerk:', email);
      return;
    }

    // Si ya estamos autenticados en Neon con el mismo email, no hace falta re-sincronizar
    if (localUser?.email?.toLowerCase() === email.toLowerCase()) {
      return;
    }

    const fullName =
      clerkUser.fullName ||
      `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim() ||
      email.split('@')[0];

    const avatarUrl = clerkUser.imageUrl || undefined;

    setSyncing(true);
    signInWithGoogle({
      email,
      fullName,
      avatarUrl,
      clerkId: clerkUser.id,
    })
      .then((res) => {
        if (res.error) {
          console.error('[ClerkSync] Error al sincronizar usuario de Google:', res.error);
          return;
        }

        // Redirigir según el estado del socio en CANV
        const isAuthFlowRoute =
          window.location.pathname === '/login' ||
          window.location.pathname === '/registro' ||
          window.location.pathname === '/sso-callback';

        if (res.status === 'rechazado') {
          navigate('/cuenta-rechazada', { replace: true });
        } else if (res.status === 'pendiente') {
          navigate('/cuenta-pendiente', { replace: true });
        } else if (res.status === 'admin' || res.status === 'superadmin') {
          if (isAuthFlowRoute) {
            navigate('/admin', { replace: true });
          }
        } else {
          if (isAuthFlowRoute) {
            navigate('/mi-cuenta', { replace: true });
          }
        }
      })
      .catch((err) => {
        console.error('[ClerkSync] Error inesperado:', err);
      })
      .finally(() => {
        setSyncing(false);
      });
  }, [isLoaded, isSignedIn, clerkUser, localUser, syncing, signInWithGoogle, navigate]);

  return <>{children}</>;
}

export function ClerkConfigProvider({ children }: { children: ReactNode }) {
  const [showModal, setShowModal] = useState(false);

  // Leer de env o de localStorage (para permitir configuración rápida sin reiniciar server)
  const envKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim();
  const storageKey =
    typeof window !== 'undefined'
      ? localStorage.getItem('canv_clerk_publishable_key')?.trim()
      : null;

  const publishableKey = envKey || storageKey || null;
  const isConfigured = Boolean(
    publishableKey &&
      (publishableKey.startsWith('pk_test_') || publishableKey.startsWith('pk_live_')),
  );

  const openConfigHelp = () => setShowModal(true);

  if (!isConfigured || !publishableKey) {
    return (
      <ClerkConfigContext.Provider
        value={{
          isConfigured: false,
          publishableKey: null,
          openConfigHelp,
        }}
      >
        {children}
        {showModal && <ClerkConfigModal onClose={() => setShowModal(false)} />}
      </ClerkConfigContext.Provider>
    );
  }

  return (
    <ClerkProvider
      publishableKey={publishableKey}
      localization={esES}
      appearance={{
        variables: {
          colorPrimary: '#e52521',
          colorPrimaryForeground: '#ffffff',
          fontFamily: 'Outfit, Inter, sans-serif',
          borderRadius: '0.75rem',
        },
      }}
    >
      <ClerkConfigContext.Provider
        value={{
          isConfigured: true,
          publishableKey,
          openConfigHelp,
        }}
      >
        <ClerkSyncBridge>{children}</ClerkSyncBridge>
        {showModal && <ClerkConfigModal onClose={() => setShowModal(false)} />}
      </ClerkConfigContext.Provider>
    </ClerkProvider>
  );
}

function ClerkConfigModal({ onClose }: { onClose: () => void }) {
  const [customKey, setCustomKey] = useState('');

  const handleSave = () => {
    if (customKey.trim()) {
      localStorage.setItem('canv_clerk_publishable_key', customKey.trim());
      window.location.reload();
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(4px)',
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          color: 'var(--color-text-primary, #0f172a)',
          borderRadius: '16px',
          maxWidth: '540px',
          width: '100%',
          padding: '24px',
          boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
          border: '1px solid var(--color-border, #e2e8f0)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              background: '#e52521',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              fontSize: '20px',
              fontWeight: 900,
            }}
          >
            V
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
              Configurar Google con Clerk
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
              Conexión para Club Atlético Nueva Vizcaya
            </p>
          </div>
        </div>

        <p style={{ fontSize: '0.9rem', lineHeight: 1.5, color: 'var(--color-text-secondary)' }}>
          Para que los socios y usuarios puedan iniciar sesión con su cuenta de <strong>Google / Gmail</strong>, necesitás la <strong>Publishable Key</strong> de Clerk:
        </p>

        <ol
          style={{
            fontSize: '0.88rem',
            lineHeight: 1.6,
            paddingLeft: '20px',
            margin: '12px 0',
            color: 'var(--color-text-secondary)',
          }}
        >
          <li>
            Ingresá a{' '}
            <a
              href="https://dashboard.clerk.com/"
              target="_blank"
              rel="noreferrer"
              style={{ color: '#e52521', fontWeight: 700, textDecoration: 'underline' }}
            >
              dashboard.clerk.com
            </a>
          </li>
          <li>Creá una aplicación (ej. <em>Club Atlético Nueva Vizcaya</em>).</li>
          <li>
            En <strong>User & Authentication &gt; Social Connections</strong>, asegurate de que <strong>Google</strong> esté habilitado.
          </li>
          <li>
            En <strong>API Keys</strong>, copiá la <strong>Publishable Key</strong> (empieza con <code style={{ background: '#f1f5f9', padding: '2px 4px', borderRadius: '4px' }}>pk_test_...</code> o <code style={{ background: '#f1f5f9', padding: '2px 4px', borderRadius: '4px' }}>pk_live_...</code>).
          </li>
        </ol>

        <div style={{ marginTop: '16px' }}>
          <label
            style={{
              display: 'block',
              fontSize: '0.85rem',
              fontWeight: 700,
              marginBottom: '6px',
            }}
          >
            Pegar Publishable Key (ej. pk_test_...):
          </label>
          <input
            type="text"
            className="admin-input"
            placeholder="pk_test_..."
            value={customKey}
            onChange={(e) => setCustomKey(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              fontFamily: 'monospace',
              fontSize: '0.85rem',
              boxSizing: 'border-box',
            }}
          />
          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
            También podés definirla en <code style={{ fontWeight: 600 }}>canv-app/.env</code> como <code style={{ fontWeight: 600 }}>VITE_CLERK_PUBLISHABLE_KEY=pk_test_...</code>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '20px' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onClose}
          >
            Cerrar
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleSave}
            disabled={!customKey.trim().startsWith('pk_')}
          >
            Guardar y Activar
          </button>
        </div>
      </div>
    </div>
  );
}
