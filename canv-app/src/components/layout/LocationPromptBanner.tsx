import { useState, useEffect } from 'react';
import { MapPin, X, CheckCircle } from '../../icons';
import {
  requestGpsLocationUpgrade,
  GPS_GRANTED_KEY,
  PROMPT_DISMISSED_KEY,
} from '../../lib/analyticsService';

export default function LocationPromptBanner() {
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [detectedLoc, setDetectedLoc] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    // Si ya concedió GPS o cerró el cartel anteriormente, no mostrar
    try {
      const isDismissed = localStorage.getItem(PROMPT_DISMISSED_KEY) === 'true';
      const isGpsGranted = localStorage.getItem(GPS_GRANTED_KEY) === 'true';

      if (isDismissed || isGpsGranted) {
        return;
      }

      // Si el navegador ya tiene el permiso concedido en segundo plano, actualizar silenciosamente
      if ('permissions' in navigator && navigator.permissions?.query) {
        navigator.permissions
          .query({ name: 'geolocation' as PermissionName })
          .then((permissionStatus) => {
            if (permissionStatus.state === 'granted') {
              requestGpsLocationUpgrade();
              return;
            }
          })
          .catch(() => {
            // ignore
          });
      }

      // Esperar 3.5 segundos después de entrar para que no sea invasivo
      const timer = setTimeout(() => {
        setVisible(true);
      }, 3500);

      return () => clearTimeout(timer);
    } catch {
      // ignore
    }
  }, []);

  if (!visible) return null;

  const handleDismiss = () => {
    try {
      localStorage.setItem(PROMPT_DISMISSED_KEY, 'true');
    } catch {
      // ignore
    }
    setVisible(false);
  };

  const handleShareLocation = async () => {
    setLoading(true);
    setErrorMsg('');

    try {
      const result = await requestGpsLocationUpgrade();
      if (result.success && result.location) {
        setStatus('success');
        setDetectedLoc(result.location);
        // Ocultar suavemente después de 3.5 segundos tras el éxito
        setTimeout(() => {
          setVisible(false);
        }, 3500);
      } else {
        setStatus('error');
        setErrorMsg(result.error || 'No se pudo acceder a tu ubicación.');
        setTimeout(() => {
          setStatus('idle');
        }, 4000);
      }
    } catch {
      setStatus('error');
      setErrorMsg('Ocurrió un error al consultar el GPS.');
      setTimeout(() => {
        setStatus('idle');
      }, 4000);
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside
      aria-label="Compartir ubicación"
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 9999,
        maxWidth: '400px',
        width: 'calc(100vw - 32px)',
        background: 'rgba(15, 23, 42, 0.95)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        color: '#f8fafc',
        borderRadius: '16px',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.05)',
        padding: '16px 18px',
        animation: 'canvSlideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      }}
    >
      <style>{`
        @keyframes canvSlideUp {
          from {
            opacity: 0;
            transform: translateY(24px) scale(0.97);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>

      {status === 'success' ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'rgba(34, 197, 94, 0.15)',
              color: '#22c55e',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <CheckCircle size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc' }}>
              ¡Ubicación confirmada!
            </div>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '2px' }}>
              Registrado desde: <strong style={{ color: '#22c55e' }}>{detectedLoc}</strong>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '10px',
                  background: 'rgba(34, 197, 94, 0.15)',
                  color: '#22c55e',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <MapPin size={18} />
              </div>
              <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, color: '#f8fafc' }}>
                ¿Desde dónde nos visitás?
              </h4>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Cerrar aviso de ubicación"
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '6px',
              }}
              title="Cerrar"
            >
              <X size={16} />
            </button>
          </div>

          <p style={{ margin: '8px 0 14px', fontSize: '0.78rem', color: '#cbd5e1', lineHeight: 1.45 }}>
            Al navegar con datos móviles 4G, tu operadora puede ubicarte en Buenos Aires. Podés compartir tu
            ubicación real para sumar a tu localidad en las estadísticas del club.
          </p>

          {errorMsg && (
            <div
              style={{
                fontSize: '0.75rem',
                color: '#f87171',
                marginBottom: '10px',
                background: 'rgba(239, 68, 68, 0.1)',
                padding: '6px 10px',
                borderRadius: '6px',
              }}
            >
              {errorMsg}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              disabled={loading}
              onClick={handleShareLocation}
              style={{
                flex: 1,
                background: '#16a34a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '8px 14px',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.75 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                transition: 'background 0.15s ease',
              }}
            >
              {loading ? (
                'Consultando GPS...'
              ) : (
                <>
                  <MapPin size={14} />
                  Compartir mi localidad
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                color: '#94a3b8',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '8px',
                padding: '8px 12px',
                fontSize: '0.8rem',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Ahora no
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
