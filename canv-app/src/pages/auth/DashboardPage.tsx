import { useState, useRef, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../lib/db';
import { User, Users, Check, X, Clock, CreditCard, Shield, LogOut } from '../../icons';
import { ReciboDigital } from '../../components/ReciboDigital';
import './AuthPages.css';
import './DashboardPage.css';

interface PagoMes {
  id: string;
  periodo_mes: number;
  periodo_anio: number;
  monto: number;
  estado: 'pendiente' | 'aprobado' | 'rechazado' | 'reembolsado';
  metodo: string;
  fecha_pago: string;
  tipo_pago?: 'societaria' | 'deportiva' | string;
  cuota_tipo?: string;
}

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const TIPO_SOCIO_LABEL: Record<string, string> = {
  cadete: 'Cadete',
  activo: 'Activo',
  vitalicio: 'Socio Vitalicio',
};

export default function DashboardPage() {
  const { profile, socio, isJugador, cuotasConfig, signOut } = useAuth();
  const [pagos, setPagos] = useState<PagoMes[]>([]);
  const [loadingPagos, setLoadingPagos] = useState(true);
  const [misDisciplinas, setMisDisciplinas] = useState<{ name: string; monto: number }[]>([]);
  const [selectedPago, setSelectedPago] = useState<PagoMes | null>(null);
  const [downloadingRecibo, setDownloadingRecibo] = useState(false);
  const carnetRef = useRef<HTMLDivElement>(null);
  const reciboRef = useRef<HTMLDivElement>(null);
  const currentYear = new Date().getFullYear();

  // Grupo familiar
  const [grupoInfo, setGrupoInfo] = useState<{
    esTitular: boolean;
    grupoNombre?: string;
    titularNombre?: string;
    titularNumero?: string;
    integrantes?: { full_name: string; numero_socio: string }[];
  } | null>(null);

  const carnetFileName = `carnet-canv-${
    profile?.full_name
      ?.normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '-')
      .toLowerCase() || 'socio'
  }.png`;

  useEffect(() => {
    if (!socio) {
      setLoadingPagos(false);
      return;
    }
    const fetchPagos = async () => {
      const { data } = await db
        .from('pagos')
        .select(
          'id, periodo_mes, periodo_anio, monto, estado, metodo, fecha_pago, tipo_pago, cuota_tipo',
        )
        .eq('socio_id', socio.id)
        .eq('periodo_anio', currentYear)
        .order('periodo_mes', { ascending: true });

      if (data) setPagos(data as unknown as PagoMes[]);
      setLoadingPagos(false);
    };
    fetchPagos();
  }, [socio, currentYear]);

  useEffect(() => {
    if (!profile || !isJugador) return;
    const fetchDisciplinas = async () => {
      const { data } = await db
        .from('jugadores')
        .select('disciplinas(name, monto_mensual)')
        .eq('profile_id', profile.id)
        .eq('is_archived', false);

      if (data) {
        const mapped = (
          data as unknown as { disciplinas: { name: string; monto_mensual: number }[] }[]
        ).map((d) => ({
          name: d.disciplinas?.[0]?.name ?? '',
          monto: d.disciplinas?.[0]?.monto_mensual ?? 0,
        }));
        setMisDisciplinas(mapped);
      }
    };
    fetchDisciplinas();
  }, [profile, isJugador]);

  useEffect(() => {
    if (!profile) return;
    const fetchGrupo = async () => {
      // 1. Verificar si pertenece a algún grupo (sea titular o integrante)
      const { data: miembroData } = await db
        .from('grupo_familiar_miembros')
        .select('grupo_id, es_titular')
        .eq('profile_id', profile.id)
        .maybeSingle();

      if (!miembroData) return;

      const grupoId = (miembroData as { grupo_id: string; es_titular: boolean }).grupo_id;
      const esTitular = (miembroData as { grupo_id: string; es_titular: boolean }).es_titular;

      // Traer nombre del grupo
      const { data: grupoRow } = await db
        .from('grupos_familiares')
        .select('nombre')
        .eq('id', grupoId)
        .maybeSingle();

      if (esTitular) {
        // Traer integrantes (no titulares)
        const { data: integrantesData } = await db
          .from('grupo_familiar_miembros')
          .select('profile_id, perfil:profiles(full_name)')
          .eq('grupo_id', grupoId)
          .eq('es_titular', false);

        const groupProfileIds = (
          (integrantesData as unknown as { profile_id: string }[]) || []
        ).map((m) => m.profile_id);
        const numeroMap: Record<string, string> = {};
        if (groupProfileIds.length > 0) {
          const { data: groupSocios } = await db
            .from('socios')
            .select('profile_id, numero_socio')
            .in('profile_id', groupProfileIds);
          (
            (groupSocios as unknown as { profile_id: string; numero_socio: string }[]) || []
          ).forEach((s) => {
            numeroMap[s.profile_id] = s.numero_socio;
          });
        }

        const integrantes = (
          (integrantesData as unknown as {
            profile_id: string;
            perfil?: { full_name: string };
          }[]) || []
        ).map((r) => ({
          full_name: r.perfil?.full_name ?? '—',
          numero_socio: numeroMap[r.profile_id] ?? '—',
        }));

        setGrupoInfo({
          esTitular: true,
          grupoNombre: (grupoRow as { nombre?: string })?.nombre,
          integrantes,
        });
      } else {
        // Es integrante: traer al titular
        const { data: titularRow } = await db
          .from('grupo_familiar_miembros')
          .select('profile_id, perfil:profiles(full_name)')
          .eq('grupo_id', grupoId)
          .eq('es_titular', true)
          .maybeSingle();

        const titular = titularRow as unknown as {
          profile_id: string;
          perfil?: { full_name: string };
        } | null;

        let titularNum = '—';
        if (titular?.profile_id) {
          const { data: titularSocio } = await db
            .from('socios')
            .select('numero_socio')
            .eq('profile_id', titular.profile_id)
            .maybeSingle();
          if ((titularSocio as { numero_socio?: string })?.numero_socio) {
            titularNum = (titularSocio as { numero_socio: string }).numero_socio;
          }
        }

        setGrupoInfo({
          esTitular: false,
          grupoNombre: (grupoRow as { nombre?: string })?.nombre,
          titularNombre: titular?.perfil?.full_name ?? '—',
          titularNumero: titularNum,
        });
      }
    };
    fetchGrupo();
  }, [profile]);

  // Descarga imperativa super robusta
  const downloadFile = (blob: Blob, fileName: string) => {
    // Creamos un File object que fuerza al SO a reconocer el nombre
    const file = new File([blob], fileName, { type: 'image/png' });
    const url = URL.createObjectURL(file);

    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = fileName; // Doble seguridad

    document.body.appendChild(a);
    a.click();

    // Limpieza diferida
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  };

  const downloadCarnet = async () => {
    if (!carnetRef.current) return;
    try {
      const { toBlob } = await import('html-to-image');
      const blob = await toBlob(carnetRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        filter: (node: HTMLElement) => {
          if (node.style && node.style.filter) node.style.filter = 'none';
          return true;
        },
      });
      if (blob) downloadFile(blob, carnetFileName);
    } catch (err) {
      console.error('Error al generar carnet:', err);
      alert('Hubo un error al descargar el carnet.');
    }
  };

  const downloadRecibo = async (pago: PagoMes) => {
    setSelectedPago(pago);
    setDownloadingRecibo(true);

    setTimeout(async () => {
      try {
        if (!reciboRef.current) throw new Error('Elemento no encontrado');
        const { toBlob } = await import('html-to-image');
        const blob = await toBlob(reciboRef.current, {
          pixelRatio: 2,
          cacheBust: true,
          backgroundColor: '#ffffff',
        });
        if (blob) {
          const fileName = `recibo-canv-${MESES[(pago.periodo_mes || 1) - 1].toLowerCase()}-${pago.periodo_anio}.png`;
          downloadFile(blob, fileName);
        }
      } catch (err) {
        console.error('Error al generar recibo:', err);
        alert('Error al descargar el recibo.');
      } finally {
        setDownloadingRecibo(false);
        setSelectedPago(null);
      }
    }, 800); // 800ms para asegurar renderizado completo
  };

  const getMontoCuota = () => {
    if (!cuotasConfig || !profile?.tipo_socio) return null;
    const esVitalicio = profile.tipo_socio === 'vitalicio';
    // Integrante de grupo familiar o socio vitalicio: societaria exenta
    const esIntegrante = grupoInfo?.esTitular === false;
    const societaria = (esIntegrante || esVitalicio) ? 0 : (cuotasConfig[profile.tipo_socio] ?? 0);
    const deportiva = misDisciplinas.reduce((acc, curr) => acc + curr.monto, 0);
    return { societaria, deportiva, total: societaria + deportiva };
  };

  const getPagosMes = (mes: number) => pagos.filter((p) => p.periodo_mes === mes);

  const montos = getMontoCuota();

  return (
    <div className="dashboard-page">
      {/* Header */}
      <div className="dashboard-hero">
        <div className="container">
          <div className="dashboard-hero-inner">
            <div className="dashboard-user-info">
              <div className="dashboard-avatar">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt={profile.full_name} crossOrigin="anonymous" />
                ) : (
                  <User size={36} />
                )}
              </div>
              <div>
                <p className="dashboard-welcome">Bienvenido/a</p>
                <h1 className="dashboard-name">{profile?.full_name}</h1>
                <p className="dashboard-email">{profile?.email}</p>
              </div>
            </div>
            <button
              onClick={signOut}
              className="btn btn-outline-white btn-sm"
              title="Cerrar sesión"
            >
              <LogOut size={15} /> Cerrar Sesión
            </button>
          </div>
        </div>
      </div>

      <div className="container dashboard-body">
        {/* === CARNET DIGITAL === */}
        {socio ? (
          <section className="dashboard-section">
            <div className="dashboard-section-header">
              <h2 className="dashboard-section-title">Carnet Digital</h2>

              <button className="btn btn-outline btn-sm" onClick={downloadCarnet}>
                Descargar
              </button>
            </div>

            <div className="carnet-wrapper">
              <div className="carnet" ref={carnetRef}>
                <div className="carnet-bg" />
                <div className="carnet-inner">
                  <div className="carnet-header">
                    <img src="/escudo.png" alt="CANV" className="carnet-logo" />
                    <div>
                      <div className="carnet-club-name">C.A.N.V.</div>
                      <div className="carnet-club-sub">Club Atlético Nueva Vizcaya</div>
                    </div>
                  </div>

                  <div className="carnet-body">
                    <div className="carnet-photo">
                      {profile?.avatar_url ? (
                        <img
                          src={profile.avatar_url}
                          alt={profile.full_name}
                          crossOrigin="anonymous"
                        />
                      ) : (
                        <div className="carnet-photo-placeholder">
                          <User size={40} />
                        </div>
                      )}
                    </div>

                    <div className="carnet-data">
                      <div className="carnet-socio-label">
                        Socio {TIPO_SOCIO_LABEL[profile?.tipo_socio ?? 'activo'] ?? 'Activo'}
                        {isJugador && <span className="carnet-badge-jugador">Jugador Oficial</span>}
                      </div>
                      <div className="carnet-numero">Nº {socio.numero_socio}</div>
                      <div className="carnet-nombre">{profile?.full_name}</div>
                      {profile?.dni && <div className="carnet-dni">DNI: {profile.dni}</div>}
                      <div className="carnet-fecha">
                        Alta: {new Date(socio.fecha_alta).toLocaleDateString('es-AR')}
                      </div>

                      <div
                        className={`carnet-estado ${
                          socio.estado === 'activo' || profile?.tipo_socio === 'vitalicio'
                            ? 'carnet-estado--ok'
                            : 'carnet-estado--warn'
                        }`}
                      >
                        {profile?.tipo_socio === 'vitalicio'
                          ? 'Vitalicio (Al día)'
                          : socio.estado === 'activo'
                            ? 'Al día'
                            : socio.estado.charAt(0).toUpperCase() + socio.estado.slice(1)}
                      </div>
                    </div>

                    <div className="carnet-qr">
                      <QRCodeSVG
                        value={`${typeof window !== 'undefined' ? window.location.origin : 'https://canv-ten.vercel.app'}/verificar/${socio.numero_socio.replace(/^CANV-/, '')}`}
                        size={90}
                        level="H"
                        fgColor="#ffffff"
                        bgColor="transparent"
                      />
                      <div className="carnet-qr-label">SOCIO</div>
                    </div>
                  </div>

                  <div className="carnet-footer">
                    <span>Nueva Vizcaya, Entre Ríos — Argentina</span>
                    <span>canv.com.ar</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="dashboard-section">
            <div className="pending-carnet">
              <div style={{ fontSize: '3rem' }}>⏳</div>
              <h3>Tu carnet está en proceso</h3>
              <p>
                La administración del club aún está procesando tu alta. Cuando sea aprobada, tu
                carnet digital aparecerá aquí.
              </p>
            </div>
          </section>
        )}

        {/* === CUOTAS === */}
        <section className="dashboard-section">
          <div className="dashboard-section-header">
            <h2
              className="dashboard-section-title"
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <CreditCard size={20} /> Estado de Cuotas {currentYear}
            </h2>
          </div>

          {montos && (
            <div className="cuotas-resumen">
              <div className="cuota-item">
                <span className="cuota-item-label">Cuota Societaria</span>
                {profile?.tipo_socio === 'vitalicio' ? (
                  <span
                    className="cuota-item-monto"
                    style={{ color: 'var(--color-success)', fontSize: 'var(--text-sm)', fontWeight: 700 }}
                  >
                    Exento (Socio Vitalicio)
                  </span>
                ) : grupoInfo?.esTitular === false ? (
                  <span
                    className="cuota-item-monto"
                    style={{ color: 'var(--color-success)', fontSize: 'var(--text-sm)' }}
                  >
                    Cubierta por el grupo
                  </span>
                ) : (
                  <span className="cuota-item-monto">
                    ${montos.societaria.toLocaleString('es-AR')}
                  </span>
                )}
                <span className="cuota-item-tipo">
                  {TIPO_SOCIO_LABEL[profile?.tipo_socio ?? ''] ?? ''}
                </span>
              </div>
              {misDisciplinas.map((disc, i) => (
                <div key={i} className="cuota-item cuota-item--deportiva">
                  <span className="cuota-item-label">Cuota Deportiva ({disc.name})</span>
                  <span className="cuota-item-monto">${disc.monto.toLocaleString('es-AR')}</span>
                  <span className="cuota-item-tipo">Jugador activo</span>
                </div>
              ))}
              <div className="cuota-item cuota-item--total">
                <span className="cuota-item-label">Total mensual</span>
                <span className="cuota-item-monto cuota-item-monto--total">
                  ${montos.total.toLocaleString('es-AR')}
                </span>
              </div>
            </div>
          )}

          {loadingPagos ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-8)' }}>
              <span className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
            </div>
          ) : (
            <div className="cuotas-grid">
              {MESES.map((mes, idx) => {
                const esVitalicio = profile?.tipo_socio === 'vitalicio';
                const pagosMes = getPagosMes(idx + 1);
                const todosAprobados =
                  esVitalicio || (pagosMes.length > 0 && pagosMes.every((p) => p.estado === 'aprobado'));
                const algunPendiente =
                  !esVitalicio &&
                  pagosMes.some((p) => p.estado === 'pendiente' || p.estado === 'rechazado');
                const mesActual = new Date().getMonth();
                const esPasado = idx < mesActual;
                const esActual = idx === mesActual;
                const reciboPago = pagosMes.find((p) => p.estado === 'aprobado');

                return (
                  <div key={mes} className={`cuota-mes ${esActual ? 'cuota-mes--actual' : ''}`}>
                    <div className="cuota-mes-nombre">{mes}</div>
                    <div
                      className={`cuota-mes-estado ${
                        todosAprobados
                          ? 'ok'
                          : esPasado && pagosMes.length === 0
                            ? 'moroso'
                            : 'pendiente'
                      }`}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      {todosAprobados ? (
                        <Check size={16} />
                      ) : esPasado && pagosMes.length === 0 ? (
                        <X size={16} />
                      ) : (
                        <Clock size={16} />
                      )}
                    </div>
                    <div
                      className="cuota-mes-label"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <span>
                        {esVitalicio
                          ? 'Exento'
                          : todosAprobados
                            ? 'Pagada'
                            : esPasado && pagosMes.length === 0
                              ? 'Moroso'
                              : algunPendiente
                                ? 'Pendiente'
                                : esActual
                                  ? 'Vence'
                                  : '—'}
                      </span>

                      {reciboPago && (
                        <button
                          onClick={() => downloadRecibo(reciboPago)}
                          className="btn btn-outline btn-sm"
                          style={{ padding: '2px 8px', fontSize: '10px', marginTop: '2px' }}
                          disabled={downloadingRecibo}
                        >
                          {downloadingRecibo && selectedPago?.id === reciboPago.id
                            ? 'Descargando...'
                            : 'Recibo'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* === DATOS PERSONALES === */}
        <section className="dashboard-section">
          <div className="dashboard-section-header">
            <h2
              className="dashboard-section-title"
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <User size={20} /> Mis Datos
            </h2>
          </div>
          <div className="datos-grid">
            <div className="dato-item">
              <span className="dato-label">Nombre</span>
              <span className="dato-value">{profile?.full_name}</span>
            </div>
            <div className="dato-item">
              <span className="dato-label">DNI</span>
              <span className="dato-value">{profile?.dni ?? '—'}</span>
            </div>
            <div className="dato-item">
              <span className="dato-label">Email</span>
              <span className="dato-value">{profile?.email}</span>
            </div>
            <div className="dato-item">
              <span className="dato-label">Teléfono</span>
              <span className="dato-value">{profile?.phone ?? '—'}</span>
            </div>
            {socio && (
              <>
                <div className="dato-item">
                  <span className="dato-label">Nº de Socio</span>
                  <span className="dato-value">{socio.numero_socio}</span>
                </div>
                <div className="dato-item">
                  <span className="dato-label">Fecha de alta</span>
                  <span className="dato-value">
                    {new Date(socio.fecha_alta).toLocaleDateString('es-AR')}
                  </span>
                </div>
              </>
            )}
          </div>
        </section>

        {/* === GRUPO FAMILIAR === */}
        {grupoInfo && (
          <section className="dashboard-section">
            <div className="dashboard-section-header">
              <h2
                className="dashboard-section-title"
                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <Users size={20} /> Mi Grupo Familiar
              </h2>
            </div>

            {grupoInfo.esTitular ? (
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(227,6,19,0.06), rgba(0,0,0,0.04))',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-lg)',
                  padding: 'var(--space-5)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 'var(--space-3)',
                    marginBottom: 'var(--space-4)',
                  }}
                >
                  <div style={{ color: 'var(--color-primary)', display: 'flex' }}>
                    <Shield size={28} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 'var(--text-lg)' }}>
                      Sos el titular del grupo
                      {grupoInfo.grupoNombre ? ` "${grupoInfo.grupoNombre}"` : ''}
                    </div>
                    <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
                      Al pagar tu cuota mensual, todos los integrantes quedan al día.
                    </div>
                  </div>
                </div>
                {grupoInfo.integrantes && grupoInfo.integrantes.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    {grupoInfo.integrantes.map((int, i) => (
                      <div
                        key={i}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 'var(--space-3)',
                          padding: 'var(--space-3)',
                          background: 'var(--color-bg)',
                          borderRadius: 'var(--radius-md)',
                          border: '1px solid var(--color-border)',
                        }}
                      >
                        <User size={16} color="var(--color-text-muted)" />
                        <div>
                          <div style={{ fontWeight: 600 }}>{int.full_name}</div>
                          <div
                            style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}
                          >
                            Socio Nº {int.numero_socio}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>
                    Aún no hay integrantes en tu grupo. Un administrador puede agregarlos.
                  </p>
                )}
              </div>
            ) : (
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(227,6,19,0.06), rgba(0,0,0,0.04))',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-lg)',
                  padding: 'var(--space-5)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-4)',
                }}
              >
                <div style={{ color: 'var(--color-primary)', display: 'flex' }}>
                  <Shield size={32} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 'var(--text-lg)', marginBottom: 4 }}>
                    Tu cuota societaria está cubierta
                    {grupoInfo.grupoNombre
                      ? ` por el grupo "${grupoInfo.grupoNombre}"`
                      : ' por el grupo familiar'}
                  </div>
                  <div style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>
                    Titular del grupo:{' '}
                    <strong style={{ color: 'var(--color-text)' }}>
                      {grupoInfo.titularNombre}
                    </strong>{' '}
                    — Nº {grupoInfo.titularNumero}
                  </div>
                  <div
                    style={{
                      marginTop: 'var(--space-2)',
                      fontSize: 'var(--text-xs)',
                      color: 'var(--color-text-muted)',
                    }}
                  >
                    Cuando el titular paga la cuota mensual, tu cuota societaria queda al día
                    automáticamente. Tu cuota deportiva se paga aparte.
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Recibo oculto para exportación */}
      {selectedPago && socio && profile && (
        <ReciboDigital
          ref={reciboRef}
          pago={selectedPago}
          socio={socio}
          profile={{ ...profile, tipo_socio: profile.tipo_socio || '' }}
          disciplinas={misDisciplinas}
        />
      )}
    </div>
  );
}
