import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CheckCircle, AlertCircle, Shield, ArrowLeft } from '../../icons';
import './VerificarCarnetPage.css';

interface SocioVerificado {
  numero_socio: string;
  valid: boolean;
}

export default function VerificarCarnetPage() {
  const { numeroSocio } = useParams<{ numeroSocio: string }>();
  const [socio, setSocio] = useState<SocioVerificado | null>(null);
  const [loading, setLoading] = useState(true);
  const [fechaConsulta] = useState(new Date());

  useEffect(() => {
    const fetchSocio = async () => {
      if (!numeroSocio) {
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`/api/member-card?number=${encodeURIComponent(numeroSocio)}`);
        const payload = await response.json();
        if (response.ok && payload.found) {
          setSocio({
            numero_socio: payload.numeroSocio,
            valid: payload.valid,
          });
        }
      } catch (err) {
        console.error('Error al verificar carnet:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchSocio();
  }, [numeroSocio]);

  const isAlDia = socio?.valid === true;

  return (
    <div className="verificar-page">
      <div className="container verificar-container">
        <div className="verificar-card animate-fade-in-up">
          {/* Header con Escudo */}
          <div className="verificar-card-header">
            <img src="/escudo.png" alt="Escudo C.A.N.V." className="verificar-escudo" />
            <div className="verificar-club-info">
              <h2 className="verificar-club-title">Club Atlético Nueva Vizcaya</h2>
              <span className="verificar-club-subtitle">
                Verificación Oficial de Carnet Digital
              </span>
            </div>
          </div>

          {loading ? (
            <div className="verificar-loading">
              <span className="spinner" />
              <p>Consultando base de datos oficial...</p>
            </div>
          ) : socio ? (
            <div className="verificar-body">
              {/* Badge de Estado Principal */}
              <div className={`verificar-status-badge ${isAlDia ? 'status-ok' : 'status-warn'}`}>
                {isAlDia ? <CheckCircle size={32} /> : <AlertCircle size={32} />}
                <div>
                  <div className="verificar-status-title">
                    {isAlDia ? 'CARNET HABILITADO' : 'CARNET NO HABILITADO'}
                  </div>
                  <div className="verificar-status-desc">
                    {isAlDia
                      ? 'Credencial válida para ingreso al estadio e instalaciones.'
                      : 'La credencial no se encuentra habilitada para el ingreso.'}
                  </div>
                </div>
              </div>

              {/* Ficha de Datos */}
              <div className="verificar-info-grid">
                <div className="verificar-info-item">
                  <span className="info-label">Socio Nº</span>
                  <span className="info-val info-val-highlight">{socio.numero_socio}</span>
                </div>
                <div className="verificar-info-item">
                  <span className="info-label">Estado</span>
                  <span className="info-val">{isAlDia ? 'Habilitado' : 'No habilitado'}</span>
                </div>
                <div className="verificar-info-item full-width">
                  <span className="info-label">Privacidad</span>
                  <span className="info-val info-val-large">
                    Los datos personales del socio no se muestran.
                  </span>
                </div>
              </div>

              {/* Sello de Seguridad */}
              <div className="verificar-security-stamp">
                <Shield size={18} />
                <span>
                  Verificado en línea: {fechaConsulta.toLocaleDateString('es-AR')} a las{' '}
                  {fechaConsulta.toLocaleTimeString('es-AR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  hs
                </span>
              </div>
            </div>
          ) : (
            <div className="verificar-not-found">
              <AlertCircle size={48} className="icon-error" />
              <h3>Carnet no encontrado</h3>
              <p>
                El número de socio <strong>"{numeroSocio}"</strong> no se encuentra registrado en el
                sistema oficial del Club Atlético Nueva Vizcaya.
              </p>
            </div>
          )}

          <div className="verificar-card-footer">
            <Link to="/" className="btn btn-outline btn-sm">
              <ArrowLeft size={16} /> Volver al Sitio Oficial
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
