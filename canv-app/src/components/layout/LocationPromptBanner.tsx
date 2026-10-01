import { useState, useEffect } from 'react';
import { MapPin, X, CheckCircle, Shield } from '../../icons';
import {
  requestGpsLocationUpgrade,
  registerManualLocation,
  GPS_GRANTED_KEY,
  PROMPT_DISMISSED_KEY,
} from '../../lib/analyticsService';

const QUICK_TOWNS = [
  'Nueva Vizcaya',
  'Federal',
  'Conscripto Bernardi',
  'Sauce de Luna',
  'Concordia',
  'Paraná',
];

export default function LocationPromptBanner() {
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [detectedLoc, setDetectedLoc] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customCity, setCustomCity] = useState('');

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
        setErrorMsg(result.error || 'No se pudo acceder al sensor del dispositivo.');
      }
    } catch {
      setStatus('error');
      setErrorMsg('Ocurrió un error al consultar la ubicación.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTown = async (townName: string) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const result = await registerManualLocation(townName, 'Entre Ríos');
      if (result.success) {
        setStatus('success');
        setDetectedLoc(result.location);
        setTimeout(() => {
          setVisible(false);
        }, 3500);
      }
    } catch {
      setErrorMsg('Error al registrar la localidad.');
    } finally {
      setLoading(false);
    }
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customCity.trim()) return;
    handleSelectTown(customCity.trim());
  };

  return (
    <aside
      aria-label="Compartir ubicación"
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 9999,
        maxWidth: '430px',
        width: 'calc(100vw - 32px)',
        background: 'rgba(15, 23, 42, 0.96)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        color: '#f8fafc',
        borderRadius: '16px',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.05)',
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
              background: 'rgba(34, 197, 94, 0.18)',
              color: '#22c55e',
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
              Registrado desde: <strong style={{ color: '#22c55e' }}>{detectedLoc}</strong>
            </div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '4px' }}>
              Gracias por sumar tu localidad al mapa de hinchas de la V.
            </div>
          </div>
        </div>
      ) : (
        <div>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '34px',
                  height: '34px',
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

          <p style={{ margin: '8px 0 10px', fontSize: '0.78rem', color: '#cbd5e1', lineHeight: 1.45 }}>
            Al navegar con 4G/móvil, las operadoras suelen marcar Buenos Aires. Podés sumar tu pueblo o ciudad real a las estadísticas del Verde.
          </p>

          {/* Garantía de Seguridad y Privacidad */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(16, 185, 129, 0.2)',
              borderRadius: '8px',
              padding: '8px 10px',
              marginBottom: '12px',
              fontSize: '0.72rem',
              color: '#86efac',
              lineHeight: 1.4,
            }}
          >
            <Shield size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong>100% Seguro y Privado:</strong> Nunca se guarda ni transmite tu dirección, calle ni casa. Las coordenadas se anonimizan a nivel de pueblo y solo se suma el contador general de la localidad.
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
              background: '#16a34a',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '9px 14px',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.75 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              marginBottom: '10px',
              transition: 'background 0.15s ease',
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

          {/* Opciones directas manuales (Cero GPS, Cero riesgo) */}
          <div style={{ marginTop: '8px' }}>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600, marginBottom: '6px' }}>
              O elegí tu localidad directamente (sin usar GPS):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {QUICK_TOWNS.map((town) => (
                <button
                  key={town}
                  type="button"
                  disabled={loading}
                  onClick={() => handleSelectTown(town)}
                  style={{
                    background: 'rgba(255, 255, 255, 0.06)',
                    color: '#e2e8f0',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    borderRadius: '6px',
                    padding: '4px 8px',
                    fontSize: '0.72rem',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    fontWeight: 500,
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(34, 197, 94, 0.18)';
                    e.currentTarget.style.borderColor = 'rgba(34, 197, 94, 0.35)';
                    e.currentTarget.style.color = '#86efac';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.06)';
                    e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.12)';
                    e.currentTarget.style.color = '#e2e8f0';
                  }}
                >
                  📍 {town}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setShowCustomInput(!showCustomInput)}
                style={{
                  background: showCustomInput ? 'rgba(59, 130, 246, 0.2)' : 'rgba(255, 255, 255, 0.06)',
                  color: showCustomInput ? '#93c5fd' : '#cbd5e1',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '6px',
                  padding: '4px 8px',
                  fontSize: '0.72rem',
                  cursor: 'pointer',
                  fontWeight: 500,
                }}
              >
                ✏️ Otra...
              </button>
            </div>

            {/* Input personalizado si toca 'Otra...' */}
            {showCustomInput && (
              <form onSubmit={handleCustomSubmit} style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                <input
                  type="text"
                  placeholder="Escribí tu pueblo o ciudad..."
                  value={customCity}
                  onChange={(e) => setCustomCity(e.target.value)}
                  style={{
                    flex: 1,
                    background: 'rgba(0, 0, 0, 0.3)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    borderRadius: '6px',
                    padding: '6px 10px',
                    color: '#f8fafc',
                    fontSize: '0.75rem',
                    outline: 'none',
                  }}
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={!customCity.trim() || loading}
                  style={{
                    background: '#16a34a',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '6px 12px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: !customCity.trim() || loading ? 'not-allowed' : 'pointer',
                    opacity: !customCity.trim() || loading ? 0.6 : 1,
                  }}
                >
                  Guardar
                </button>
              </form>
            )}
          </div>

          {/* Pie */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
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
