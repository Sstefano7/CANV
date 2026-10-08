import React, { useEffect, useState, useCallback, useRef } from 'react';
import { db } from '../../lib/db';
import { logAdminError } from '../../lib/adminUtils';
import { logAuditEvent } from '../../lib/auditService';
import { useAuth } from '../../context/AuthContext';
import { ReciboDigital } from '../ReciboDigital';
import {
  CreditCard,
  Check,
  X,
  Clock,
  ChevronLeft,
  ChevronRight,
  User,
  MessageCircle,
  Download,
  DollarSign,
  AlertCircle,
  Search,
} from '../../icons';
import './SocioCuotasFicha.css';

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const MESES_ABREV = [
  'ENE',
  'FEB',
  'MAR',
  'ABR',
  'MAY',
  'JUN',
  'JUL',
  'AGO',
  'SEP',
  'OCT',
  'NOV',
  'DIC',
];

export interface SocioCuotasFichaModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSocioId?: string | null;
  initialProfileId?: string | null;
  onPagoUpdated?: () => void;
}

interface SocioData {
  id: string;
  numero_socio: string;
  tipo_socio: string;
  estado: string;
  monto_cuota: number;
  fecha_alta: string;
  profile_id: string;
  profiles: {
    id: string;
    full_name: string;
    email: string;
    phone?: string | null;
    dni?: string | null;
    role?: string;
    tipo_socio?: string;
    account_status?: string;
    created_at?: string;
  };
}

interface JugadorDisciplinaRow {
  disciplinas?:
    | { name?: string | null; cuota_social?: number | string | null }
    | { name?: string | null; cuota_social?: number | string | null }[]
    | null;
}

interface PagoRow {
  id: string;
  socio_id: string;
  periodo_mes: number;
  periodo_anio: number;
  monto: number;
  estado: 'aprobado' | 'pendiente' | 'rechazado';
  metodo?: string | null;
  fecha_pago?: string | null;
  tipo_pago?: string | null;
}

function cleanPhone(raw?: string | null): string {
  if (!raw) return '';
  let d = raw.replace(/\D/g, '');
  while (d.startsWith('0')) d = d.substring(1);
  if (d.startsWith('54')) {
    if (!d.startsWith('549')) d = '549' + d.substring(2);
  } else {
    d = '549' + d;
  }
  return d;
}

export default function SocioCuotasFichaModal({
  isOpen,
  onClose,
  initialSocioId,
  initialProfileId,
  onPagoUpdated,
}: SocioCuotasFichaModalProps) {
  const { user: currentAdmin } = useAuth();
  const currentYearNow = new Date().getFullYear();

  const [year, setYear] = useState<number>(currentYearNow);
  const [sociosList, setSociosList] = useState<SocioData[]>([]);
  const [selectedSocioId, setSelectedSocioId] = useState<string | null>(null);
  const [socio, setSocio] = useState<SocioData | null>(null);
  const [pagos, setPagos] = useState<PagoRow[]>([]);
  const [disciplinas, setDisciplinas] = useState<{ name: string; monto: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchSocio, setSearchSocio] = useState('');

  // Modal para registrar cobro rápido
  const [payModalMonth, setPayModalMonth] = useState<number | null>(null);
  const [payMetodo, setPayMetodo] = useState<'efectivo' | 'transferencia'>('efectivo');
  const [payMonto, setPayMonto] = useState<string>('');
  const [savingPayment, setSavingPayment] = useState(false);

  // Recibo para descarga
  const [reciboPago, setReciboPago] = useState<PagoRow | null>(null);
  const [, setDownloadingRecibo] = useState(false);
  const reciboRef = useRef<HTMLDivElement>(null);

  // 1. Cargar datos específicos del socio (socio, pagos del año, disciplinas)
  const loadSocioDetails = useCallback(async (targetId: string, targetYear: number) => {
    if (!targetId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data: directSocio, error: sErr } = await db
        .from('socios')
        .select(
          `
          id, numero_socio, tipo_socio, estado, monto_cuota, fecha_alta, profile_id,
          profiles (id, full_name, email, phone, dni, role, tipo_socio, account_status, created_at)
        `,
        )
        .eq('id', targetId)
        .maybeSingle();

      if (sErr) logAdminError('cargar socio ficha', sErr);
      const sObj = (directSocio as unknown as SocioData) || null;
      setSocio(sObj);

      // Pagos del socio para este año
      const { data: pagosData, error: pagosErr } = await db
        .from('pagos')
        .select('*')
        .eq('socio_id', targetId)
        .eq('periodo_anio', targetYear)
        .order('periodo_mes', { ascending: true });

      if (pagosErr) logAdminError('cargar pagos socio', pagosErr);
      setPagos((pagosData as PagoRow[]) || []);

      // Si es jugador, disciplinas para cuotas deportivas
      if (sObj?.profile_id) {
        const { data: jugData } = await db
          .from('jugadores')
          .select('discipline_id, disciplinas(name, cuota_social)')
          .eq('profile_id', sObj.profile_id);

        if (jugData && jugData.length > 0) {
          const discs = (jugData as unknown as JugadorDisciplinaRow[])
            .map((j) => {
              const disc = Array.isArray(j.disciplinas) ? j.disciplinas[0] : j.disciplinas;
              return {
                name: disc?.name || 'Deporte',
                monto: Number(disc?.cuota_social || 0),
              };
            })
            .filter((d) => d.monto > 0);
          setDisciplinas(discs);
        } else {
          setDisciplinas([]);
        }
      } else {
        setDisciplinas([]);
      }
    } catch (err) {
      console.error('Error cargando ficha de socio:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // 2. Inicialización al abrir el modal o cambiar de socio inicial
  useEffect(() => {
    if (!isOpen) {
      setSelectedSocioId(null);
      setSocio(null);
      setPagos([]);
      setDisciplinas([]);
      setLoading(true);
      return;
    }

    let isMounted = true;
    async function loadInitial() {
      setLoading(true);
      try {
        // Cargar lista completa de socios
        const { data: sociosRows, error: sociosErr } = await db
          .from('socios')
          .select(
            `
            id, numero_socio, tipo_socio, estado, monto_cuota, fecha_alta, profile_id,
            profiles (id, full_name, email, phone, dni, role, tipo_socio, account_status, created_at)
          `,
          )
          .order('numero_socio');

        if (sociosErr) logAdminError('cargar socios para ficha', sociosErr);
        let list = (sociosRows as unknown as SocioData[]) || [];
        if (isMounted) setSociosList(list);

        let targetSocio: SocioData | null = null;

        // A. Si se proporcionó un socioId específico
        if (initialSocioId) {
          targetSocio = list.find((s) => s.id === initialSocioId) || null;
          if (!targetSocio) {
            const { data: sData } = await db
              .from('socios')
              .select(
                `
                id, numero_socio, tipo_socio, estado, monto_cuota, fecha_alta, profile_id,
                profiles (id, full_name, email, phone, dni, role, tipo_socio, account_status, created_at)
              `,
              )
              .eq('id', initialSocioId)
              .maybeSingle();
            if (sData) targetSocio = sData as unknown as SocioData;
          }
        }
        // B. Si se proporcionó un profileId específico (desde Usuarios o Carnet)
        else if (initialProfileId) {
          targetSocio = list.find((s) => s.profile_id === initialProfileId) || null;

          // Si el perfil aún no tiene registro en la tabla socios, crearlo automáticamente
          if (!targetSocio) {
            const { data: prof } = await db
              .from('profiles')
              .select('*')
              .eq('id', initialProfileId)
              .maybeSingle();

            if (prof) {
              // Calcular número de socio auto-incremental CANV-XXXX
              let maxNum = 1000;
              list.forEach((s) => {
                if (s.numero_socio) {
                  const m = String(s.numero_socio).match(/\d+/);
                  if (m) {
                    const n = parseInt(m[0], 10);
                    if (n > maxNum) maxNum = n;
                  }
                }
              });
              const autoNumero = `CANV-${maxNum + 1}`;
              const dbTipo =
                prof.tipo_socio === 'vitalicio'
                  ? 'vitalicio'
                  : prof.tipo_socio === 'cadete'
                    ? 'cadete'
                    : 'activo';

              const { data: newSocio, error: createErr } = await db
                .from('socios')
                .insert({
                  profile_id: prof.id,
                  numero_socio: autoNumero,
                  tipo_socio: dbTipo,
                  estado: 'activo',
                  monto_cuota: prof.tipo_socio === 'vitalicio' ? 0 : 8000,
                  fecha_alta: prof.created_at
                    ? new Date(prof.created_at).toISOString().split('T')[0]
                    : new Date().toISOString().split('T')[0],
                })
                .select(
                  `
                  id, numero_socio, tipo_socio, estado, monto_cuota, fecha_alta, profile_id,
                  profiles (id, full_name, email, phone, dni, role, tipo_socio, account_status, created_at)
                `,
                )
                .single();

              if (!createErr && newSocio) {
                targetSocio = newSocio as unknown as SocioData;
                list = [...list, targetSocio];
                if (isMounted) setSociosList(list);
                if (onPagoUpdated) onPagoUpdated();
              }
            }
          }
        }

        // C. Si no se especificó o no se encontró, usar el primero disponible de la lista
        if (!targetSocio && list.length > 0) {
          targetSocio = list[0];
        }

        if (isMounted) {
          if (targetSocio) {
            setSelectedSocioId(targetSocio.id);
            await loadSocioDetails(targetSocio.id, year);
          } else {
            setSocio(null);
            setSelectedSocioId(null);
            setLoading(false);
          }
        }
      } catch (err) {
        console.error('Error al inicializar ficha de socios:', err);
        if (isMounted) setLoading(false);
      }
    }

    loadInitial();
    return () => {
      isMounted = false;
    };
  }, [isOpen, initialSocioId, initialProfileId, loadSocioDetails, year, onPagoUpdated]);

  if (!isOpen) return null;

  // Cálculos de cuotas
  const cuotaSocietariaBase = socio?.monto_cuota ? Number(socio.monto_cuota) : 8000;
  const esVitalicio =
    socio?.tipo_socio === 'vitalicio' || socio?.profiles?.tipo_socio === 'vitalicio';
  const totalDeportes = disciplinas.reduce((acc, d) => acc + d.monto, 0);
  const totalMensual = esVitalicio ? totalDeportes : cuotaSocietariaBase + totalDeportes;

  // Filtrado de socios para el buscador
  const filteredSocios = sociosList.filter((s) => {
    if (!searchSocio.trim()) return true;
    const q = searchSocio.toLowerCase();
    const name = (s.profiles?.full_name || '').toLowerCase();
    const num = (s.numero_socio || '').toLowerCase();
    const dni = (s.profiles?.dni || '').toLowerCase();
    return name.includes(q) || num.includes(q) || dni.includes(q);
  });

  // Helper para estado por mes
  const getMesData = (mesNumero: number) => {
    const regStr = socio?.fecha_alta || socio?.profiles?.created_at;
    const regDate = regStr ? new Date(regStr) : null;
    const regYear = regDate ? regDate.getFullYear() : currentYearNow;
    const regMonth = regDate ? regDate.getMonth() + 1 : 1;

    const esPrevioAlAlta = year < regYear || (year === regYear && mesNumero < regMonth);
    const pagosMes = pagos.filter((p) => p.periodo_mes === mesNumero);

    const pagoAprobado = pagosMes.find((p) => p.estado === 'aprobado');
    const todosAprobados = esVitalicio || Boolean(pagoAprobado);
    const algunPendiente =
      !esVitalicio && pagosMes.some((p) => p.estado === 'pendiente' || p.estado === 'rechazado');

    const mesActualIdx = new Date().getMonth(); // 0..11
    const esAnoActual = year === currentYearNow;
    const esPasado = year < currentYearNow || (esAnoActual && mesNumero - 1 < mesActualIdx);
    const esActual = esAnoActual && mesNumero - 1 === mesActualIdx;
    const esFuturo = year > currentYearNow || (esAnoActual && mesNumero - 1 > mesActualIdx);

    const esMoroso = !esPrevioAlAlta && !todosAprobados && esPasado;

    return {
      mesNumero,
      esPrevioAlAlta,
      pagoAprobado,
      todosAprobados,
      algunPendiente,
      esPasado,
      esActual,
      esFuturo,
      esMoroso,
      pagosMes,
    };
  };

  // Calcular meses de deuda en el año
  let mesesMorososCount = 0;
  for (let m = 1; m <= 12; m++) {
    const d = getMesData(m);
    if (d.esMoroso) mesesMorososCount++;
  }
  const deudaTotal = mesesMorososCount * totalMensual;

  const handleSelectSocio = (newId: string) => {
    setSelectedSocioId(newId);
    if (newId) {
      loadSocioDetails(newId, year);
    }
  };

  const handlePrevYear = () => {
    const newYear = year - 1;
    setYear(newYear);
    if (selectedSocioId) {
      loadSocioDetails(selectedSocioId, newYear);
    }
  };

  const handleNextYear = () => {
    const newYear = year + 1;
    setYear(newYear);
    if (selectedSocioId) {
      loadSocioDetails(selectedSocioId, newYear);
    }
  };

  // Registrar cobro de un mes
  const handleOpenCobro = (mesNumero: number) => {
    setPayModalMonth(mesNumero);
    setPayMonto(String(totalMensual || 8000));
    setPayMetodo('efectivo');
  };

  const handleConfirmCobro = async () => {
    if (!socio || !payModalMonth) return;
    setSavingPayment(true);

    try {
      const montoNum = parseFloat(payMonto) || totalMensual || 8000;
      const now = new Date();

      // Buscar si ya existe un registro de pago para ese mes
      const existing = pagos.find((p) => p.periodo_mes === payModalMonth);

      if (existing) {
        const { error } = await db
          .from('pagos')
          .update({
            estado: 'aprobado',
            metodo: payMetodo,
            monto: montoNum,
            fecha_pago: now.toISOString(),
          })
          .eq('id', existing.id);

        if (error) throw error;
      } else {
        const { error } = await db.from('pagos').insert({
          socio_id: socio.id,
          profile_id: socio.profile_id,
          periodo_mes: payModalMonth,
          periodo_anio: year,
          monto: montoNum,
          estado: 'aprobado',
          metodo: payMetodo,
          fecha_pago: now.toISOString(),
          tipo_pago: 'societaria',
        });

        if (error) throw error;
      }

      logAuditEvent({
        action: 'COBRO_CUOTA_ADMIN',
        entity: 'pagos',
        details: {
          socio_id: socio.id,
          socio_nombre: socio.profiles?.full_name,
          mes: payModalMonth,
          anio: year,
          monto: montoNum,
          metodo: payMetodo,
        },
        user: currentAdmin,
      });

      if (selectedSocioId) {
        await loadSocioDetails(selectedSocioId, year);
      }
      if (onPagoUpdated) onPagoUpdated();
      setPayModalMonth(null);
    } catch (err) {
      console.error('Error al registrar pago:', err);
      const message = err instanceof Error ? err.message : 'Error inesperado';
      alert('Error al registrar cobro: ' + message);
    } finally {
      setSavingPayment(false);
    }
  };

  // Revertir pago
  const handleRevertirPago = async (pagoId: string, mesNombre: string) => {
    const ok = window.confirm(`¿Deseás marcar el mes de ${mesNombre} como Pendiente de pago?`);
    if (!ok) return;

    try {
      const { error } = await db
        .from('pagos')
        .update({
          estado: 'pendiente',
          fecha_pago: null,
        })
        .eq('id', pagoId);

      if (error) throw error;
      if (selectedSocioId) {
        await loadSocioDetails(selectedSocioId, year);
      }
      if (onPagoUpdated) onPagoUpdated();
    } catch (err) {
      console.error('Error al revertir pago:', err);
      const message = err instanceof Error ? err.message : 'Error inesperado';
      alert('Error: ' + message);
    }
  };

  // Recordar por WhatsApp
  const handleSendWhatsAppMonth = (mesNumero: number) => {
    if (!socio) return;
    const phone = cleanPhone(socio.profiles?.phone);
    if (!phone) {
      alert('El socio no tiene número de teléfono registrado.');
      return;
    }

    const nombre = socio.profiles?.full_name || 'Estimado/a socio/a';
    const mesNombre = MESES[mesNumero - 1];
    const montoFmt = totalMensual.toLocaleString('es-AR');

    const msg = `🔴⚫ *CLUB ATLÉTICO NUEVA VIZCAYA* ⚫🔴

¡Hola ${nombre}! 👋
Te recordamos desde la administración del club que tu cuota societaria de *${mesNombre} ${year}* ($${montoFmt}) se encuentra pendiente de pago.

💳 *Alias para transferencia:* nuevavizcaya
📲 Por favor envianos tu comprobante al abonar. ¡Muchas gracias por tu apoyo!`;

    window.open(
      `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(msg)}`,
      '_blank',
    );
  };

  // Descarga de recibo oficial
  const handleDownloadRecibo = async (pago: PagoRow) => {
    setReciboPago(pago);
    setDownloadingRecibo(true);

    setTimeout(async () => {
      try {
        if (!reciboRef.current) throw new Error('Contenedor de recibo no encontrado');
        const { toBlob } = await import('html-to-image');
        const blob = await toBlob(reciboRef.current, {
          pixelRatio: 2,
          backgroundColor: '#ffffff',
        });
        if (blob) {
          const fileName = `recibo-canv-${socio?.numero_socio || 'socio'}-${MESES_ABREV[(pago.periodo_mes || 1) - 1].toLowerCase()}-${pago.periodo_anio}.png`;
          const file = new File([blob], fileName, { type: 'image/png' });
          const url = URL.createObjectURL(file);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
          }, 1000);
        }
      } catch (err) {
        console.error('Error al generar recibo:', err);
        alert('Hubo un error al generar la imagen del recibo.');
      } finally {
        setDownloadingRecibo(false);
      }
    }, 200);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(5px)',
        zIndex: 99990,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        overflowY: 'auto',
      }}
      onClick={onClose}
    >
      <div
        className="socio-ficha-modal-body"
        style={{
          background: 'var(--color-surface, #ffffff)',
          color: 'var(--color-text-primary, #0f172a)',
          borderRadius: '20px',
          maxWidth: '920px',
          width: '100%',
          maxHeight: '94vh',
          overflowY: 'auto',
          padding: '24px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          border: '1px solid var(--color-border, #e2e8f0)',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── BARRA SUPERIOR CON SELECTOR DE SOCIO Y CERRAR ── */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div
            style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: '280px' }}
          >
            <div style={{ position: 'relative', width: '100%', maxWidth: '380px' }}>
              <Search
                size={16}
                style={{ position: 'absolute', left: 12, top: 12, color: '#94a3b8' }}
              />
              <input
                type="text"
                className="admin-input"
                placeholder="Buscar socio por nombre, Nº o DNI..."
                value={searchSocio}
                onChange={(e) => setSearchSocio(e.target.value)}
                style={{ paddingLeft: '36px', height: '38px', fontSize: '0.88rem' }}
              />
            </div>
            {filteredSocios.length > 0 && (
              <select
                className="admin-select"
                value={selectedSocioId || ''}
                onChange={(e) => handleSelectSocio(e.target.value)}
                style={{ height: '38px', maxWidth: '240px', fontSize: '0.85rem' }}
              >
                {filteredSocios.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.numero_socio} - {s.profiles?.full_name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onClose}
            style={{ borderRadius: '8px', padding: '6px 14px', fontWeight: 700 }}
          >
            Cerrar ✕
          </button>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '48px 0' }}>
            <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
            <p style={{ marginTop: 12, color: '#64748b', fontSize: '0.9rem' }}>
              Cargando ficha del socio...
            </p>
          </div>
        ) : !socio ? (
          <div className="admin-empty">
            <User size={40} />
            <p className="admin-empty-text">No se encontró información del socio seleccionado</p>
          </div>
        ) : (
          <div className="socio-ficha-container">
            {/* ── ENCABEZADO DEL SOCIO ── */}
            <div className="socio-ficha-header">
              <div className="socio-ficha-user-info">
                <div className="socio-ficha-avatar">
                  {socio.profiles?.full_name?.charAt(0)?.toUpperCase() || 'S'}
                </div>
                <div>
                  <h2 className="socio-ficha-name">{socio.profiles?.full_name}</h2>
                  <div className="socio-ficha-submeta">
                    <span>
                      Nº de Socio: <strong>{socio.numero_socio}</strong>
                    </span>
                    {socio.profiles?.dni && (
                      <span>
                        DNI: <strong>{socio.profiles.dni}</strong>
                      </span>
                    )}
                    {socio.profiles?.phone && (
                      <span>
                        Tel: <strong>{socio.profiles.phone}</strong>
                      </span>
                    )}
                    <span>
                      Tipo: <strong>{socio.tipo_socio || 'Socio'}</strong>
                    </span>
                  </div>
                </div>
              </div>

              <div className="socio-ficha-badges">
                {mesesMorososCount > 0 ? (
                  <span className="badge-estado-socio badge-estado-socio--moroso">
                    <AlertCircle size={14} /> Debe {mesesMorososCount} mes(es) — $
                    {deudaTotal.toLocaleString('es-AR')}
                  </span>
                ) : (
                  <span className="badge-estado-socio badge-estado-socio--al-dia">
                    <Check size={14} /> Cuotas al día en {year}
                  </span>
                )}

                {socio.profiles?.phone && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ borderColor: '#25D366', color: '#166534', gap: 6, fontWeight: 700 }}
                    onClick={() => {
                      const p = cleanPhone(socio.profiles?.phone);
                      if (p) window.open(`https://web.whatsapp.com/send?phone=${p}`, '_blank');
                    }}
                  >
                    <MessageCircle size={15} style={{ color: '#25D366' }} /> WhatsApp
                  </button>
                )}
              </div>
            </div>

            {/* ── TOOLBAR CON TÍTULO Y SELECTOR DE AÑO (IDÉNTICO A LA IMAGEN) ── */}
            <div className="socio-ficha-toolbar">
              <h3 className="socio-ficha-title">
                <CreditCard size={22} style={{ color: '#0f172a' }} />
                <span>Estado de Cuotas {year}</span>
              </h3>

              <div className="socio-ficha-year-selector">
                <button
                  type="button"
                  className="btn-year-arrow"
                  onClick={handlePrevYear}
                  title="Año anterior"
                >
                  <ChevronLeft size={16} />
                </button>
                <div className="year-display-badge">{year}</div>
                <button
                  type="button"
                  className="btn-year-arrow"
                  onClick={handleNextYear}
                  title="Año siguiente"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            {/* ── TARJETAS RESUMEN DE CUOTA (IDÉNTICO A LA IMAGEN) ── */}
            <div className="socio-cuotas-resumen">
              <div className="socio-cuota-card">
                <span className="socio-cuota-label">CUOTA SOCIETARIA</span>
                <span className="socio-cuota-monto">
                  {esVitalicio
                    ? 'Exento'
                    : `$${cuotaSocietariaBase.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`}
                </span>
                <span className="socio-cuota-subtipo">
                  {esVitalicio ? 'Socio Vitalicio' : 'Cuota Social'}
                </span>
              </div>

              {disciplinas.map((disc, idx) => (
                <div key={idx} className="socio-cuota-card">
                  <span className="socio-cuota-label">
                    CUOTA DEPORTIVA ({disc.name.toUpperCase()})
                  </span>
                  <span className="socio-cuota-monto">
                    ${disc.monto.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="socio-cuota-subtipo">Jugador Activo</span>
                </div>
              ))}

              <div className="socio-cuota-card socio-cuota-card--total">
                <span className="socio-cuota-label">TOTAL MENSUAL</span>
                <span className="socio-cuota-monto socio-cuota-monto--total">
                  ${totalMensual.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
                <span className="socio-cuota-subtipo" style={{ color: '#dc2626' }}>
                  {mesesMorososCount > 0
                    ? `${mesesMorososCount} mes(es) impagos`
                    : 'Importe mensual'}
                </span>
              </div>
            </div>

            {/* ── GRILLA DE 12 MESES (ENE ... DIC) ── */}
            <div className="socio-cuotas-grid">
              {MESES_ABREV.map((mesAbrev, idx) => {
                const mesNumero = idx + 1;
                const mesData = getMesData(mesNumero);
                const {
                  esPrevioAlAlta,
                  pagoAprobado,
                  todosAprobados,
                  esMoroso,
                  esActual,
                  algunPendiente,
                } = mesData;

                let cardClass = 'socio-cuota-mes';
                if (esActual) cardClass += ' socio-cuota-mes--actual';
                else if (esPrevioAlAlta) cardClass += ' socio-cuota-mes--previo';
                else if (todosAprobados) cardClass += ' socio-cuota-mes--ok';
                else if (esMoroso) cardClass += ' socio-cuota-mes--moroso';

                return (
                  <div key={mesAbrev} className={cardClass}>
                    <div className="socio-cuota-mes-nombre">{mesAbrev}</div>

                    {/* Símbolo central */}
                    <div className="socio-cuota-mes-simbolo">
                      {esPrevioAlAlta ? (
                        <span className="socio-cuota-mes-simbolo--previo">—</span>
                      ) : todosAprobados ? (
                        <Check size={20} className="socio-cuota-mes-simbolo--ok" />
                      ) : esMoroso ? (
                        <X size={20} className="socio-cuota-mes-simbolo--moroso" />
                      ) : esActual ? (
                        <Clock size={20} className="socio-cuota-mes-simbolo--clock" />
                      ) : algunPendiente ? (
                        <Clock size={20} style={{ color: '#d97706' }} />
                      ) : (
                        <Clock size={18} className="socio-cuota-mes-simbolo--futuro" />
                      )}
                    </div>

                    {/* Texto del estado */}
                    <div
                      className={`socio-cuota-mes-label ${
                        esPrevioAlAlta
                          ? 'socio-cuota-mes-label--previo'
                          : todosAprobados
                            ? 'socio-cuota-mes-label--ok'
                            : esMoroso
                              ? 'socio-cuota-mes-label--moroso'
                              : esActual
                                ? 'socio-cuota-mes-label--vence'
                                : algunPendiente
                                  ? 'socio-cuota-mes-label--pendiente'
                                  : 'socio-cuota-mes-label--futuro'
                      }`}
                    >
                      {esPrevioAlAlta
                        ? 'NO ERA SOCIO'
                        : esVitalicio
                          ? 'EXENTO'
                          : todosAprobados
                            ? 'PAGADA'
                            : esMoroso
                              ? 'MOROSO'
                              : esActual
                                ? 'VENCE'
                                : algunPendiente
                                  ? 'PENDIENTE'
                                  : '—'}
                    </div>

                    {/* Acciones para el Administrador */}
                    {!esPrevioAlAlta && (
                      <div className="socio-cuota-mes-acciones">
                        {todosAprobados && pagoAprobado ? (
                          <>
                            <button
                              type="button"
                              className="btn-cuota-mini btn-cuota-mini--recibo"
                              onClick={() => handleDownloadRecibo(pagoAprobado)}
                              title="Descargar comprobante en PNG"
                            >
                              <Download size={11} /> Recibo
                            </button>
                            <button
                              type="button"
                              className="btn-cuota-mini"
                              style={{
                                background: '#f8fafc',
                                color: '#94a3b8',
                                border: '1px solid #e2e8f0',
                              }}
                              onClick={() =>
                                handleRevertirPago(pagoAprobado.id, MESES[mesNumero - 1])
                              }
                              title="Revertir a pendiente si hubo error"
                            >
                              ↩
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn-cuota-mini btn-cuota-mini--cobrar"
                              onClick={() => handleOpenCobro(mesNumero)}
                              title="Registrar cobro de este mes"
                            >
                              <DollarSign size={11} /> Cobrar
                            </button>
                            {socio.profiles?.phone && (esMoroso || esActual) && (
                              <button
                                type="button"
                                className="btn-cuota-mini btn-cuota-mini--wa"
                                onClick={() => handleSendWhatsAppMonth(mesNumero)}
                                title="Enviar recordatorio de este mes por WhatsApp"
                              >
                                <MessageCircle size={11} />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── MODAL FLOTANTE PARA REGISTRAR COBRO RÁPIDO ── */}
        {payModalMonth !== null && socio && (
          <div className="quick-pay-overlay" onClick={() => setPayModalMonth(null)}>
            <div className="quick-pay-modal" onClick={(e) => e.stopPropagation()}>
              <h3 style={{ margin: '0 0 12px', fontSize: '1.2rem', fontWeight: 800 }}>
                Registrar Cobro — {MESES[payModalMonth - 1]} {year}
              </h3>
              <p style={{ margin: '0 0 16px', fontSize: '0.88rem', color: '#64748b' }}>
                Socio: <strong>{socio.profiles?.full_name}</strong> (Nº {socio.numero_socio})
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label className="form-label">Monto a Cobrar ($)</label>
                  <input
                    type="number"
                    className="admin-input"
                    value={payMonto}
                    onChange={(e) => setPayMonto(e.target.value)}
                    style={{ fontWeight: 800, fontSize: '1.1rem' }}
                    min={0}
                    step={500}
                  />
                </div>

                <div>
                  <label className="form-label">Método de Pago</label>
                  <select
                    className="admin-select"
                    value={payMetodo}
                    onChange={(e) => setPayMetodo(e.target.value as 'efectivo' | 'transferencia')}
                  >
                    <option value="efectivo">Efectivo (en mano / cobrador)</option>
                    <option value="transferencia">Transferencia Bancaria</option>
                  </select>
                </div>

                <div
                  style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 10 }}
                >
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setPayModalMonth(null)}
                    disabled={savingPayment}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleConfirmCobro}
                    disabled={savingPayment}
                  >
                    {savingPayment ? 'Registrando...' : 'Confirmar Cobro'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── RECIBO OCULTO PARA DESCARGA ── */}
        {reciboPago && socio && (
          <div style={{ position: 'fixed', left: '-9999px', top: '-9999px' }}>
            <ReciboDigital
              ref={reciboRef}
              pago={{
                id: reciboPago.id,
                periodo_mes: reciboPago.periodo_mes,
                periodo_anio: reciboPago.periodo_anio,
                monto: Number(reciboPago.monto),
                estado: reciboPago.estado,
                metodo: reciboPago.metodo || 'efectivo',
                fecha_pago: reciboPago.fecha_pago || new Date().toISOString(),
              }}
              socio={{
                numero_socio: socio.numero_socio,
              }}
              profile={{
                full_name: socio.profiles?.full_name || 'Socio',
                tipo_socio: socio.tipo_socio || 'socio',
              }}
              disciplinas={disciplinas}
            />
          </div>
        )}
      </div>
    </div>
  );
}
