import { useState, useEffect } from 'react';
import { MapPin, X, CheckCircle, Shield } from '../../icons';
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
    // Si ya concedió ubicación o cerró el cartel anteriormente, no mostrar
    try {
      const isDismissed = localStorage.getItem(PROMPT_DISMISSED_KEY) === 'true';
      const isGpsGranted = localStorage.getItem(GPS_GRANTED_KEY) === 'true';

      if (isDismissed || isGpsGranted) {
        return;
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
        setTimeout(() => {
          setVisible(false);
        }, 3500);
      } else {
        setStatus('error');
        setErrorMsg(result.error || 'No se pudo acceder a la ubicación.');
      }
    } catch {
      setStatus('error');
      setErrorMsg('Ocurrió un error al consultar la ubicación.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside
      aria-label="Compartir ubicación"
      style={{
        position: 'fixed',
        bottom: '16px',
        right: '16px',
        left: '16px',
        zIndex: 9999,
        maxWidth: '420px',
        margin: '0 0 0 auto',
        background: 'rgba(12, 12, 14, 0.96)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        color: '#f8fafc',
        borderRadius: '16px',
        border: '1px solid rgba(229, 37, 33, 0.35)',
        boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(229, 37, 33, 0.15)',
        padding: '18px 20px',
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              background: 'rgba(229, 37, 33, 0.18)',
              color: 'var(--color-primary, #e52521)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <CheckCircle size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#f8fafc' }}>
              ¡Ubicación confirmada con éxito!
            </div>
            <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '2px' }}>
              Registrado desde: <strong style={{ color: '#ff4742' }}>{detectedLoc}</strong>
            </div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '4px' }}>
              Gracias por sumar tu localidad al mapa de hinchas del Rojinegro (C.A.N.V.).
            </div>
          </div>
        </div>
      ) : (
        <div>
          {/* Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  background: 'rgba(229, 37, 33, 0.16)',
                  color: 'var(--color-primary, #e52521)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <MapPin size={18} />
              </div>
              <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: '#f8fafc' }}>
                ¿Desde qué localidad nos visitás?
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

          <p
            style={{
              margin: '8px 0 10px',
              fontSize: '0.78rem',
              color: '#cbd5e1',
              lineHeight: 1.45,
            }}
          >
            Al navegar con datos móviles, las antenas suelen marcar Buenos Aires. Podés sumar tu
            pueblo o ciudad real a las estadísticas del <strong>C.A.N.V. (El Rojinegro)</strong>.
          </p>

          {/* Garantía de Seguridad y Privacidad */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '8px',
              padding: '8px 10px',
              marginBottom: '12px',
              fontSize: '0.72rem',
              color: '#e2e8f0',
              lineHeight: 1.4,
            }}
          >
            <Shield size={16} style={{ flexShrink: 0, marginTop: '2px', color: '#e52521' }} />
            <div>
              <strong>100% Seguro y Privado:</strong> Nunca se guarda tu dirección exacta, calle ni
              casa. Las coordenadas se anonimizan a nivel de localidad para el mapa de hinchas.
            </div>
          </div>

          {errorMsg && (
            <div
              style={{
                fontSize: '0.75rem',
                color: '#fca5a5',
                marginBottom: '10px',
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                padding: '7px 10px',
                borderRadius: '6px',
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* Botón de detección automática segura */}
          <button
            type="button"
            disabled={loading}
            onClick={handleShareLocation}
            style={{
              width: '100%',
              background: 'var(--color-primary, #e52521)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '10px 14px',
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.75 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              marginBottom: '6px',
              boxShadow: '0 4px 12px rgba(229, 37, 33, 0.35)',
              transition: 'all 0.15s ease',
            }}
          >
            {loading ? (
              'Detectando de forma segura...'
            ) : (
              <>
                <MapPin size={15} />
                Detectar mi localidad automáticamente
              </>
            )}
          </button>

          {/* Pie */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
            <button
              type="button"
              onClick={handleDismiss}
              style={{
                background: 'transparent',
                color: '#64748b',
                border: 'none',
                padding: '4px 8px',
                fontSize: '0.72rem',
                cursor: 'pointer',
                textDecoration: 'underline',
              }}
            >
              No volver a preguntar
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
