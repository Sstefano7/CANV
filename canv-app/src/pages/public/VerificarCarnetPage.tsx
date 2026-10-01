import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { db } from '../../lib/db';
import { CheckCircle, AlertCircle, Shield, ArrowLeft } from '../../icons';
import './VerificarCarnetPage.css';

interface SocioVerificado {
  numero_socio: string;
  estado: string;
  tipo_socio: string;
  fecha_alta: string;
  perfil?: {
    full_name: string;
    dni?: string;
    role?: string;
    avatar_url?: string;
  };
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

      const cleanNum = numeroSocio.replace(/^CANV-/, '').trim();

      try {
        // Buscar en tabla socios
        const { data: sociosList } = await db
          .from('socios')
          .select('*')
          .eq('numero_socio', cleanNum);

        const socioData = Array.isArray(sociosList) ? sociosList[0] : sociosList;

        if (socioData) {
          // Buscar perfil
          let perfilData = null;
          if (socioData.profile_id) {
            const { data: profilesList } = await db
              .from('profiles')
              .select('*')
              .eq('id', socioData.profile_id);
            perfilData = Array.isArray(profilesList) ? profilesList[0] : profilesList;
          }

          setSocio({
            numero_socio: socioData.numero_socio,
            estado: socioData.estado,
            tipo_socio: socioData.tipo_socio || 'socio',
            fecha_alta: socioData.fecha_alta,
            perfil: perfilData
              ? {
                  full_name: perfilData.full_name,
                  dni: perfilData.dni,
                  role: perfilData.role,
                  avatar_url: perfilData.avatar_url,
                }
              : undefined,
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

  const isVitalicio = socio?.tipo_socio?.toLowerCase() === 'vitalicio';
  const isAlDia = socio?.estado === 'activo' || socio?.estado === 'al_dia' || isVitalicio;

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
                    {isVitalicio
                      ? 'SOCIO VITALICIO / HABILITADO'
                      : isAlDia
                        ? 'SOCIO HABILITADO / AL DÍA'
                        : 'CUOTA PENDIENTE / MOROSO'}
                  </div>
                  <div className="verificar-status-desc">
                    {isVitalicio
                      ? 'Membresía vitalicia permanente exenta de cuotas. Acceso pleno a instalaciones y eventos del club.'
                      : isAlDia
                        ? 'Credencial válida para ingreso al estadio e instalaciones'
                        : 'El socio registra pagos pendientes ante el club'}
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
                  <span className="info-label">Categoría</span>
                  <span className="info-val">{isVitalicio ? 'Socio Vitalicio' : 'Socio'}</span>
                </div>
                <div className="verificar-info-item full-width">
                  <span className="info-label">Nombre y Apellido</span>
                  <span className="info-val info-val-large">
                    {socio.perfil?.full_name || 'Nombre no registrado'}
                  </span>
                </div>
                {socio.perfil?.dni && (
                  <div className="verificar-info-item">
                    <span className="info-label">DNI</span>
                    <span className="info-val">
                      {socio.perfil.dni.length > 4
                        ? `••• ••• ${socio.perfil.dni.slice(-3)}`
                        : '••••'}
                    </span>
                  </div>
                )}
                {socio.fecha_alta && (
                  <div className="verificar-info-item">
                    <span className="info-label">Fecha de Alta</span>
                    <span className="info-val">
                      {new Date(socio.fecha_alta).toLocaleDateString('es-AR')}
                    </span>
                  </div>
                )}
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
