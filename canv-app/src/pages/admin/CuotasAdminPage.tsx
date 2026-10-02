import { useEffect, useState, useCallback } from 'react';
import { db } from '../../lib/db';
import { useAuth } from '../../context/AuthContext';
import { logAdminError } from '../../lib/adminUtils';
import { logAuditEvent } from '../../lib/auditService';
import { useDebounce } from '../../lib/useDebounce';
import Pagination from '../../components/admin/Pagination';
import AdminModal from '../../components/admin/AdminModal';
import {
  CheckCircle,
  Clock,
  FileText,
  AlertCircle,
  DollarSign,
  MessageCircle,
  Copy,
  Check,
} from '../../icons';
import './Admin.css';

interface Pago {
  id: string;
  periodo_mes: number;
  periodo_anio: number;
  monto: number;
  estado: string;
  metodo?: string;
  fecha_pago?: string;
  created_at: string;
  tipo_pago?: 'societaria' | 'deportiva' | string;
  cuota_tipo?: string;
  socios: {
    numero_socio: string;
    profiles: { full_name: string; email: string; phone?: string };
  };
}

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

/** Limpia y normaliza el teléfono al formato internacional de WhatsApp en Argentina (549...) */
function cleanWhatsAppPhone(phone?: string): string {
  if (!phone) return '';
  let digits = phone.replace(/\D/g, '');
  if (!digits) return '';

  // Quitar ceros a la izquierda (ej. 03454 -> 3454, 011 -> 11)
  while (digits.startsWith('0')) {
    digits = digits.substring(1);
  }

  // Asegurar prefijo de Argentina (+549 para móviles)
  if (digits.startsWith('54')) {
    if (!digits.startsWith('549')) {
      digits = '549' + digits.substring(2);
    }
  } else {
    digits = '549' + digits;
  }

  // Quitar el '15' si fue ingresado tras el prefijo de área
  if (digits.length === 15) {
    if (digits.startsWith('5491115')) {
      digits = '54911' + digits.substring(7);
    } else if (digits.substring(5, 7) === '15') {
      digits = digits.substring(0, 5) + digits.substring(7);
    } else if (digits.substring(6, 8) === '15') {
      digits = digits.substring(0, 6) + digits.substring(8);
    }
  }

  return digits;
}

/** Genera el mensaje personalizado de recordatorio de cuota */
function buildWhatsAppMessage(pago: Pago, alias: string = 'nuevavizcaya'): string {
  const nombre = pago.socios?.profiles?.full_name?.trim() || 'Estimado/a socio/a';
  const mesNombre = MESES[(pago.periodo_mes ?? 1) - 1] ?? `Mes ${pago.periodo_mes}`;
  const montoFmt = Number(pago.monto ?? 0).toLocaleString('es-AR');
  const tipo = pago.tipo_pago === 'deportiva' ? 'deportiva' : 'societaria';

  return `🔴⚫ *CLUB ATLÉTICO NUEVA VIZCAYA* ⚫🔴

¡Hola ${nombre}! 👋
Te escribimos desde la administración del club para recordarte que ya se encuentra disponible tu cuota ${tipo} de *${mesNombre} ${pago.periodo_anio}*.

📌 *Detalle de la cuota:*
• Concepto: Cuota ${tipo}
• Período: ${mesNombre} ${pago.periodo_anio}
• Importe: *$${montoFmt}*

💳 *Medio de pago (Transferencia):*
• Alias oficial: *${alias}*

📲 *Comprobante:*
Una vez realizada la transferencia, por favor envianos el comprobante por este chat para registrarlo en el sistema.

¡Muchas gracias por acompañar y apoyar al club! 🔴⚫`;
}

export default function CuotasAdminPage() {
  const { user } = useAuth();
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [filtroAnio, setFiltroAnio] = useState(new Date().getFullYear());
  const [filtroMes, setFiltroMes] = useState(0);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [processing, setProcessing] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

  // WhatsApp (Opción C)
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [customAlias, setCustomAlias] = useState(() => {
    try {
      return localStorage.getItem('canv_custom_alias') || 'nuevavizcaya';
    } catch {
      return 'nuevavizcaya';
    }
  });
  const [copiedPagoId, setCopiedPagoId] = useState<string | null>(null);
  const [waSearch, setWaSearch] = useState('');
  const [showMsgPreview, setShowMsgPreview] = useState(false);

  // Manual payment form
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [socios, setSocios] = useState<
    {
      id: string;
      numero_socio: string;
      profile_id: string;
      profiles: { id: string; full_name: string; role: string; tipo_socio: string };
    }[]
  >([]);
  const [baseConfigs, setBaseConfigs] = useState<Record<string, number>>({});
  const [form, setForm] = useState({
    socio_id: '',
    periodo_mes: new Date().getMonth() + 1,
    periodo_anio: new Date().getFullYear(),
    monto: '',
    estado: 'pendiente',
    tipo_pago: 'societaria',
  });

  // Generación automática
  const [generando, setGenerando] = useState(false);
  const [sinCuota, setSinCuota] = useState<number | null>(null);
  const [genResult, setGenResult] = useState<
    { socio_nombre: string; numero_socio: string; monto: number; creada: boolean }[] | null
  >(null);

  const fetchPagos = useCallback(async () => {
    setLoading(true);
    let query = db
      .from('pagos')
      .select(
        `
        id, periodo_mes, periodo_anio, monto, estado, metodo, fecha_pago, created_at, tipo_pago, cuota_tipo,
        socios (numero_socio, profiles (full_name, email, phone))
      `,
      )
      .eq('periodo_anio', filtroAnio)
      .order('created_at', { ascending: false });

    if (filtroEstado !== 'todos') query = query.eq('estado', filtroEstado);
    if (filtroMes > 0) query = query.eq('periodo_mes', filtroMes);

    const [
      { data, error },
      { data: sociosData, error: sociosError },
      { data: configData, error: configError },
    ] = await Promise.all([
      query,
      db
        .from('socios')
        .select('id, numero_socio, profile_id, profiles(id, full_name, role, tipo_socio)')
        .eq('estado', 'activo')
        .order('numero_socio'),
      db.from('cuotas_config').select('tipo, monto'),
    ]);

    logAdminError('cargar pagos', error);
    logAdminError('cargar socios', sociosError);
    logAdminError('cargar config cuotas', configError);

    if (data) setPagos(data as unknown as Pago[]);
    if (sociosData) setSocios(sociosData as unknown as typeof socios);
    if (configData) {
      const b: Record<string, number> = {};
      configData.forEach((c: { tipo: string; monto: number }) => {
        b[c.tipo] = c.monto;
      });
      setBaseConfigs(b);
    }
    setLoading(false);
  }, [filtroEstado, filtroAnio, filtroMes]);

  const fetchSinCuota = useCallback(async () => {
    try {
      const now = new Date();
      const mes = now.getMonth() + 1;
      const anio = now.getFullYear();
      const { data, error } = await db.rpc('contar_socios_sin_cuota', {
        p_mes: mes,
        p_anio: anio,
      });
      logAdminError('contar sin cuota', error);
      if (data !== null && data !== undefined) {
        let count = 0;
        if (typeof data === 'number') {
          count = data;
        } else if (Array.isArray(data) && data.length > 0) {
          const first = data[0];
          count = typeof first === 'number' ? first : Number(Object.values(first)[0]) || 0;
        } else if (typeof data === 'object') {
          count = Number(Object.values(data)[0]) || 0;
        }
        setSinCuota(isNaN(count) ? 0 : count);
      } else {
        setSinCuota(0);
      }
    } catch {
      setSinCuota(0);
    }
  }, []);

  useEffect(() => {
    fetchPagos();
  }, [fetchPagos]);
  useEffect(() => {
    fetchSinCuota();
  }, [fetchSinCuota]);

  const handleSocioChange = async (socio_id: string) => {
    setForm((f) => ({ ...f, socio_id }));
    if (!socio_id) return;

    const socio = socios.find((s) => s.id === socio_id);
    if (!socio || !socio.profile_id) return;

    const tipo = socio.profiles?.tipo_socio || 'socio';
    const baseFee =
      tipo === 'vitalicio'
        ? 0
        : (baseConfigs[tipo] || baseConfigs['socio'] || baseConfigs['activo'] || 8000);

    let depoFee = 0;
    if (socio.profiles?.role === 'jugador') {
      const { data, error } = await db
        .from('jugadores')
        .select('disciplinas(monto_mensual)')
        .eq('profile_id', socio.profile_id)
        .eq('is_archived', false);
      logAdminError('cargar cuotas deportivas', error);
      if (data) {
        depoFee = (data as unknown as { disciplinas: { monto_mensual: number }[] }[]).reduce(
          (acc, curr) => acc + (curr.disciplinas?.[0]?.monto_mensual ?? 0),
          0,
        );
      }
    }

    setForm((f) => ({
      ...f,
      monto: String(form.tipo_pago === 'societaria' ? baseFee : depoFee),
    }));
  };

  const cambiarEstado = async (id: string, nuevoEstado: string) => {
    setProcessing(id);
    const pago = pagos.find((p) => p.id === id);
    const update: Record<string, unknown> = { estado: nuevoEstado };
    if (nuevoEstado === 'aprobado') update.fecha_pago = new Date().toISOString();
    const { error } = await db.from('pagos').update(update).eq('id', id);
    logAdminError('cambiar estado pago', error);

    if (!error) {
      const socioNombre = pago?.socios?.profiles?.full_name || 'Socio';
      const accion =
        nuevoEstado === 'aprobado'
          ? 'APROBAR_PAGO'
          : nuevoEstado === 'rechazado'
            ? 'RECHAZAR_PAGO'
            : 'REVERTIR_PAGO_PENDIENTE';

      logAuditEvent({
        action: accion,
        entity: 'pagos',
        entity_id: id,
        details: {
          socio: socioNombre,
          periodo: `${pago?.periodo_mes ?? '-'}/${pago?.periodo_anio ?? '-'}`,
          monto: pago?.monto,
          tipo_pago: pago?.tipo_pago,
          estado_anterior: pago?.estado,
          nuevo_estado: nuevoEstado,
        },
        user,
      });
    }

    // Si se aprobó una cuota SOCIETARIA, propagar el pago a los integrantes del grupo (si aplica)
    if (nuevoEstado === 'aprobado' && !error) {
      if (pago && pago.tipo_pago !== 'deportiva') {
        const { error: propError } = await db.rpc('propagar_pago_familiar', {
          p_pago_id: id,
        });
        logAdminError('propagar pago familiar', propError);
      }
    }

    await fetchPagos();
    setProcessing(null);
  };

  const handleSavePago = async () => {
    if (!form.socio_id || !form.monto) return alert('Completa todos los campos obligatorios');
    setSaving(true);
    const { error } = await db.from('pagos').insert({
      socio_id: form.socio_id,
      periodo_mes: form.periodo_mes,
      periodo_anio: form.periodo_anio,
      monto: parseFloat(form.monto),
      estado: form.estado,
      tipo_pago: form.tipo_pago,
      fecha_pago: form.estado === 'aprobado' ? new Date().toISOString() : null,
    });
    logAdminError('crear pago', error);
    if (!error) {
      const socioEncontrado = socios.find((s) => s.id === form.socio_id);
      logAuditEvent({
        action: 'CREAR_PAGO_MANUAL',
        entity: 'pagos',
        details: {
          socio: socioEncontrado?.profiles?.full_name || form.socio_id,
          numero_socio: socioEncontrado?.numero_socio,
          periodo: `${form.periodo_mes}/${form.periodo_anio}`,
          monto: parseFloat(form.monto),
          estado: form.estado,
          tipo_pago: form.tipo_pago,
        },
        user,
      });
    }
    setSaving(false);
    setShowForm(false);
    setForm({ ...form, monto: '', socio_id: '' });
    await fetchPagos();
    await fetchSinCuota();
  };

  const handleGenerarCuotas = async () => {
    const now = new Date();
    const mes = now.getMonth() + 1;
    const anio = now.getFullYear();

    if (!confirm(`¿Generar cuotas pendientes para ${MESES[mes - 1]} ${anio}?`)) return;
    setGenerando(true);
    setGenResult(null);

    const { data, error } = await db.rpc('generar_cuotas_mes', { p_mes: mes, p_anio: anio });
    logAdminError('generar cuotas', error);
    if (data) {
      setGenResult(data as typeof genResult);
      const creadasCount = (data as { creada: boolean }[]).filter((r) => r.creada).length;
      logAuditEvent({
        action: 'GENERAR_CUOTAS_MASIVAS',
        entity: 'pagos',
        details: {
          periodo: `${mes}/${anio}`,
          mes_nombre: MESES[mes - 1],
          total_procesadas: (data as unknown[]).length,
          cuotas_creadas: creadasCount,
        },
        user,
      });
    }
    await fetchPagos();
    await fetchSinCuota();
    setGenerando(false);
  };

  const estadoBadge = (estado: string) => {
    const map: Record<string, string> = {
      pendiente: 'status-badge--pendiente',
      aprobado: 'status-badge--aprobado',
      rechazado: 'status-badge--rechazado',
      reembolsado: 'status-badge--pendiente',
    };
    return map[estado] ?? '';
  };

  const filteredPagos = pagos.filter((p) => {
    const nombre = (p.socios?.profiles?.full_name ?? '').toLowerCase();
    const email = (p.socios?.profiles?.email ?? '').toLowerCase();
    const q = debouncedSearch.toLowerCase();
    return !debouncedSearch || nombre.includes(q) || email.includes(q);
  });

  const totalPages = Math.ceil(filteredPagos.length / PAGE_SIZE);
  const safePage = Math.min(page, Math.max(totalPages, 1));
  const paginatedPagos = filteredPagos.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [filtroEstado, filtroAnio, filtroMes, debouncedSearch]);

  const totalAprobado = filteredPagos
    .filter((p) => p.estado === 'aprobado')
    .reduce((s, p) => s + (Number(p.monto) || 0), 0);
  const totalPendiente = filteredPagos
    .filter((p) => p.estado === 'pendiente')
    .reduce((s, p) => s + (Number(p.monto) || 0), 0);

  const creadas = genResult?.filter((r) => r.creada).length ?? 0;
  const yaExistentes = genResult ? genResult.length - creadas : 0;

  // Lógica WhatsApp (Opción C)
  const handleSendWhatsApp = (pago: Pago) => {
    const rawPhone = pago.socios?.profiles?.phone;
    const cleanPhone = cleanWhatsAppPhone(rawPhone);
    if (!cleanPhone) {
      alert(
        `El socio ${pago.socios?.profiles?.full_name || ''} no tiene un teléfono registrado en su perfil.`,
      );
      return;
    }
    const msg = buildWhatsAppMessage(pago, customAlias);
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    );
    // IMPORTANTE: NO usar https://wa.me/ porque su servidor de redirección (HTTP 302)
    // decodifica como ISO-8859-1 y corrompe los caracteres UTF-8 multibyte (emojis 🔴⚫) en  (%EF%BF%BD).
    // https://web.whatsapp.com/send en computadoras y https://api.whatsapp.com/send en móviles mantienen UTF-8 nativo intacto.
    const url = isMobile
      ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(msg)}`
      : `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyWhatsApp = async (pago: Pago) => {
    const msg = buildWhatsAppMessage(pago, customAlias);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedPagoId(pago.id);
      setTimeout(() => setCopiedPagoId(null), 2500);
    } catch (err) {
      console.error('Error al copiar texto:', err);
    }
  };

  const pendientesList = pagos.filter((p) => p.estado === 'pendiente');
  const filteredPendientes = pendientesList.filter((p) => {
    if (!waSearch) return true;
    const q = waSearch.toLowerCase();
    const name = (p.socios?.profiles?.full_name || '').toLowerCase();
    const num = (p.socios?.numero_socio || '').toLowerCase();
    const phone = (p.socios?.profiles?.phone || '').toLowerCase();
    return name.includes(q) || num.includes(q) || phone.includes(q);
  });
  const pendientesConTel = pendientesList.filter((p) =>
    Boolean(cleanWhatsAppPhone(p.socios?.profiles?.phone)),
  );
  const pendientesSinTel = pendientesList.length - pendientesConTel.length;

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Gestión de Cuotas</h1>
          <p className="admin-page-subtitle">Control de pagos societarios y deportivos</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          {typeof sinCuota === 'number' && sinCuota > 0 && (
            <button className="btn btn-primary" onClick={handleGenerarCuotas} disabled={generando}>
              {generando ? (
                <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
              ) : (
                'Generar Cuotas del Mes'
              )}
              {sinCuota > 0 && (
                <span
                  className="admin-nav-badge"
                  style={{ position: 'static', marginLeft: 'var(--space-2)' }}
                >
                  {sinCuota}
                </span>
              )}
            </button>
          )}

          <button
            className="btn btn-outline"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              borderColor: '#25D366',
              color: '#166534',
              fontWeight: 600,
            }}
            onClick={() => setShowWhatsAppModal(true)}
            title="Enviar recordatorios de cuotas pendientes por WhatsApp"
          >
            <MessageCircle size={18} style={{ color: '#25D366' }} />
            <span>Recordatorios WhatsApp</span>
            {pendientesList.length > 0 && (
              <span
                className="admin-nav-badge"
                style={{
                  position: 'static',
                  backgroundColor: '#25D366',
                  color: '#fff',
                  marginLeft: 'var(--space-2)',
                  fontWeight: 700,
                }}
              >
                {pendientesList.length}
              </span>
            )}
          </button>

          <button className="btn btn-outline" onClick={() => setShowForm(true)}>
            Cargar Manual
          </button>
        </div>
      </div>

      {/* Resultado de generación */}
      {genResult && (
        <div
          className="admin-card"
          style={{
            marginBottom: 'var(--space-4)',
            borderLeft: `4px solid ${creadas > 0 ? '#16a34a' : '#f59e0b'}`,
          }}
        >
          <div
            className="admin-card-body"
            style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}
          >
            {creadas > 0 ? (
              <CheckCircle size={28} style={{ color: '#16a34a', flexShrink: 0 }} />
            ) : (
              <AlertCircle size={28} style={{ color: '#f59e0b', flexShrink: 0 }} />
            )}
            <div>
              <strong style={{ fontSize: 'var(--text-lg)' }}>
                {creadas > 0 ? `Se generaron ${creadas} cuota(s)` : 'No había cuotas pendientes'}
              </strong>
              {yaExistentes > 0 && (
                <p
                  style={{
                    margin: '4px 0 0',
                    color: 'var(--color-text-muted)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  {yaExistentes} socio(s) ya tenían cuota generada para este mes
                </p>
              )}
            </div>
            <button
              className="btn btn-outline btn-sm"
              style={{ marginLeft: 'auto' }}
              onClick={() => setGenResult(null)}
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Stats rápidas */}
      <div className="admin-stats" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="admin-stat" style={{ borderLeft: '4px solid #16a34a' }}>
          <div className="admin-stat-icon">
            <CheckCircle size={20} style={{ color: '#16a34a' }} />
          </div>
          <div className="admin-stat-value" style={{ color: '#14532d' }}>
            ${totalAprobado.toLocaleString('es-AR')}
          </div>
          <div className="admin-stat-label">Recaudado {filtroAnio}</div>
        </div>
        <div className="admin-stat" style={{ borderLeft: '4px solid #f59e0b' }}>
          <div className="admin-stat-icon">
            <Clock size={20} style={{ color: '#d97706' }} />
          </div>
          <div className="admin-stat-value" style={{ color: '#92400e' }}>
            ${totalPendiente.toLocaleString('es-AR')}
          </div>
          <div className="admin-stat-label">Pendiente de cobro</div>
        </div>
        <div className="admin-stat">
          <div className="admin-stat-icon">
            <FileText size={20} style={{ color: '#64748b' }} />
          </div>
          <div className="admin-stat-value">{filteredPagos.length}</div>
          <div className="admin-stat-label">Registros</div>
        </div>
        {sinCuota !== null && typeof sinCuota === 'number' && (
          <div
            className="admin-stat"
            style={{ borderLeft: `4px solid ${sinCuota > 0 ? '#ef4444' : '#16a34a'}` }}
          >
            <div className="admin-stat-icon">
              {sinCuota > 0 ? (
                <AlertCircle size={20} style={{ color: '#dc2626' }} />
              ) : (
                <CheckCircle size={20} style={{ color: '#16a34a' }} />
              )}
            </div>
            <div
              className="admin-stat-value"
              style={{ color: sinCuota > 0 ? '#991b1b' : '#14532d' }}
            >
              {sinCuota}
            </div>
            <div className="admin-stat-label">Socios sin cuota este mes</div>
          </div>
        )}
      </div>

      {/* Modal pago manual */}
      <AdminModal
        isOpen={showForm}
        onClose={() => setShowForm(false)}
        title="Cargar Pago Manual"
        size="md"
      >
        <div className="admin-form-row">
          <div style={{ gridColumn: '1 / -1' }}>
            <label className="form-label">Socio *</label>
            <select
              className="admin-select"
              value={form.socio_id}
              onChange={(e) => handleSocioChange(e.target.value)}
            >
              <option value="">Seleccioná un socio...</option>
              {socios.map((s) => (
                <option key={s.id} value={s.id}>
                  Nº {s.numero_socio} — {s.profiles?.full_name ?? 'Socio'}{' '}
                  {s.profiles?.role === 'jugador' ? '(Jugador)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="admin-form-row">
          <div style={{ gridColumn: '1 / -1' }}>
            <label className="form-label">Tipo de cuota</label>
            <select
              className="admin-select"
              value={form.tipo_pago}
              onChange={(e) => {
                const tipo = e.target.value;
                setForm((f) => ({ ...f, tipo_pago: tipo }));
                if (form.socio_id) handleSocioChange(form.socio_id);
              }}
            >
              <option value="societaria">Societaria</option>
              <option value="deportiva">Deportiva</option>
            </select>
          </div>
        </div>
        <div className="admin-form-row">
          <div>
            <label className="form-label">Mes</label>
            <select
              className="admin-select"
              value={form.periodo_mes}
              onChange={(e) => setForm((f) => ({ ...f, periodo_mes: Number(e.target.value) }))}
            >
              {MESES.map((m, i) => (
                <option key={i + 1} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label">Año</label>
            <input
              className="admin-input"
              type="number"
              value={form.periodo_anio}
              onChange={(e) => setForm((f) => ({ ...f, periodo_anio: Number(e.target.value) }))}
            />
          </div>
        </div>
        <div className="admin-form-row">
          <div>
            <label className="form-label">Monto ($) *</label>
            <input
              className="admin-input"
              type="number"
              value={form.monto}
              onChange={(e) => setForm((f) => ({ ...f, monto: e.target.value }))}
              placeholder="Ej: 15000"
            />
          </div>
          <div>
            <label className="form-label">Estado</label>
            <select
              className="admin-select"
              value={form.estado}
              onChange={(e) => setForm((f) => ({ ...f, estado: e.target.value }))}
            >
              <option value="pendiente">Pendiente</option>
              <option value="aprobado">Aprobado (Pagó)</option>
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-5)' }}>
          <button className="btn btn-primary" onClick={handleSavePago} disabled={saving}>
            {saving ? (
              <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
            ) : (
              'Generar Cuota'
            )}
          </button>
          <button className="btn btn-outline" onClick={() => setShowForm(false)}>
            Cancelar
          </button>
        </div>
      </AdminModal>

      <div className="admin-card">
        <div className="admin-filters">
          <select
            className="admin-select"
            style={{ width: 'auto' }}
            value={filtroAnio}
            onChange={(e) => setFiltroAnio(Number(e.target.value))}
          >
            {Array.from({ length: new Date().getFullYear() - 2024 + 2 }, (_, i) => 2024 + i).map(
              (y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ),
            )}
          </select>
          <select
            className="admin-select"
            style={{ width: 'auto' }}
            value={filtroMes}
            onChange={(e) => setFiltroMes(Number(e.target.value))}
          >
            <option value={0}>Todos los meses</option>
            {MESES.map((m, i) => (
              <option key={i + 1} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
          <select
            className="admin-select"
            style={{ width: 'auto' }}
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value)}
          >
            <option value="todos">Todos los estados</option>
            <option value="pendiente">Pendiente</option>
            <option value="aprobado">Aprobado</option>
            <option value="rechazado">Rechazado</option>
          </select>
          <input
            className="admin-input"
            placeholder="Buscar socio..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: 1 }}
          />
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
            <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
          </div>
        ) : filteredPagos.length === 0 ? (
          <div className="admin-empty">
            <div className="admin-empty-icon">
              <DollarSign size={40} />
            </div>
            <p className="admin-empty-text">No hay pagos registrados con estos filtros</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Socio</th>
                  <th>Tipo</th>
                  <th>Período</th>
                  <th>Monto</th>
                  <th>Estado</th>
                  <th>Fecha Pago</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {paginatedPagos.map((pago) => (
                  <tr key={pago.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>
                        {pago.socios?.profiles?.full_name ?? '—'}
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                        Nº {pago.socios?.numero_socio ?? '—'}
                      </div>
                    </td>
                    <td>
                      <span
                        className="status-badge"
                        style={{
                          background:
                            pago.tipo_pago === 'deportiva'
                              ? 'rgba(249,115,22,0.12)'
                              : 'rgba(22,163,74,0.12)',
                          color: pago.tipo_pago === 'deportiva' ? '#c2410c' : '#166534',
                        }}
                      >
                        {pago.tipo_pago === 'deportiva' ? 'Deportiva' : 'Societaria'}
                      </span>
                    </td>
                    <td>
                      {MESES[(pago.periodo_mes ?? 1) - 1] ?? `Mes ${pago.periodo_mes}`} {pago.periodo_anio}
                    </td>
                    <td style={{ fontWeight: 700 }}>
                      ${Number(pago.monto ?? 0).toLocaleString('es-AR')}
                    </td>
                    <td>
                      <span className={`status-badge ${estadoBadge(pago.estado)}`}>
                        {pago.estado}
                      </span>
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                      {pago.fecha_pago
                        ? new Date(pago.fecha_pago).toLocaleDateString('es-AR')
                        : '—'}
                    </td>
                    <td>
                      {pago.estado !== 'aprobado' ? (
                        <div className="admin-action-btns">
                          <button
                            className="btn-approve"
                            onClick={() => cambiarEstado(pago.id, 'aprobado')}
                            disabled={processing === pago.id}
                          >
                            Aprobar
                          </button>
                          {pago.estado === 'pendiente' && (
                            <button
                              className="btn-whatsapp"
                              onClick={() => handleSendWhatsApp(pago)}
                              title={
                                pago.socios?.profiles?.phone
                                  ? `Enviar WhatsApp a ${pago.socios.profiles.phone}`
                                  : 'Socio sin teléfono registrado'
                              }
                              disabled={!pago.socios?.profiles?.phone}
                            >
                              <MessageCircle size={13} />
                              WhatsApp
                            </button>
                          )}
                          {pago.estado !== 'rechazado' && (
                            <button
                              className="btn-reject"
                              onClick={() => cambiarEstado(pago.id, 'rechazado')}
                              disabled={processing === pago.id}
                            >
                              Rechazar
                            </button>
                          )}
                          {pago.estado !== 'pendiente' && (
                            <button
                              className="btn-edit"
                              onClick={() => cambiarEstado(pago.id, 'pendiente')}
                              disabled={processing === pago.id}
                            >
                              Pendiente
                            </button>
                          )}
                        </div>
                      ) : (
                        <span
                          style={{
                            fontSize: 'var(--text-sm)',
                            color: 'var(--color-text-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          Ya aprobado
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} />
          </div>
        )}
      </div>

      {/* Modal Recordatorios WhatsApp (Opción C) */}
      <AdminModal
        isOpen={showWhatsAppModal}
        onClose={() => setShowWhatsAppModal(false)}
        title="📲 Recordatorios por WhatsApp"
        size="lg"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {/* Info banner */}
          <div
            style={{
              background: 'rgba(37, 211, 102, 0.08)',
              border: '1px solid rgba(37, 211, 102, 0.3)',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-3) var(--space-4)',
              fontSize: 'var(--text-sm)',
              color: '#14532d',
            }}
          >
            <strong>Envío directo 1-clic:</strong> Al presionar <em>Enviar</em>, se abrirá una conversación en WhatsApp Web / App con el mensaje pre-cargado y personalizado para cada socio. No requiere saldo ni APIs de pago.
          </div>

          {/* Configuración rápida: Alias y vista previa */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-4)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
            }}
          >
            <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 200px' }}>
                <label className="form-label" style={{ marginBottom: 4 }}>
                  Alias oficial para transferencias:
                </label>
                <input
                  className="admin-input"
                  value={customAlias}
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    setCustomAlias(val);
                    try {
                      localStorage.setItem('canv_custom_alias', val);
                    } catch { }
                  }}
                  placeholder="nuevavizcaya"
                  style={{ fontWeight: 700 }}
                />
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ alignSelf: 'flex-end', height: '38px' }}
                onClick={() => setShowMsgPreview(!showMsgPreview)}
              >
                {showMsgPreview ? 'Ocultar plantilla' : 'Ver plantilla de mensaje'}
              </button>
            </div>

            {showMsgPreview && (
              <div
                style={{
                  background: '#ffffff',
                  border: '1px dashed #cbd5e1',
                  borderRadius: 'var(--radius-sm)',
                  padding: 'var(--space-3)',
                  fontSize: 'var(--text-xs)',
                  color: '#334155',
                  whiteSpace: 'pre-line',
                  lineHeight: 1.5,
                }}
              >
                {buildWhatsAppMessage(
                  pendientesList[0] || {
                    id: 'sample',
                    periodo_mes: new Date().getMonth() + 1,
                    periodo_anio: new Date().getFullYear(),
                    monto: 8000,
                    estado: 'pendiente',
                    created_at: '',
                    tipo_pago: 'societaria',
                    socios: {
                      numero_socio: '1042',
                      profiles: { full_name: 'Juan Pérez', email: 'socio@canv.com.ar' },
                    },
                  },
                  customAlias,
                )}
              </div>
            )}
          </div>

          {/* Métricas y buscador */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <span className="status-badge status-badge--pendiente">
                {pendientesList.length} pendientes
              </span>
              <span className="status-badge" style={{ background: '#dcfce7', color: '#15803d' }}>
                {pendientesConTel.length} con teléfono
              </span>
              {pendientesSinTel > 0 && (
                <span className="status-badge status-badge--rechazado">
                  {pendientesSinTel} sin teléfono
                </span>
              )}
            </div>
            <div style={{ flex: '1 1 220px', maxWidth: '320px' }}>
              <input
                className="admin-input"
                placeholder="Filtrar por nombre, Nº o teléfono..."
                value={waSearch}
                onChange={(e) => setWaSearch(e.target.value)}
                style={{ fontSize: 'var(--text-xs)' }}
              />
            </div>
          </div>

          {/* Lista de socios pendientes */}
          <div
            style={{
              maxHeight: '380px',
              overflowY: 'auto',
              border: '1px solid #e2e8f0',
              borderRadius: 'var(--radius-md)',
              background: '#fff',
            }}
          >
            {filteredPendientes.length === 0 ? (
              <div style={{ padding: 'var(--space-8)', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                No hay cuotas pendientes para mostrar con estos criterios.
              </div>
            ) : (
              filteredPendientes.map((pago) => {
                const phoneRaw = pago.socios?.profiles?.phone;
                const cleanPhone = cleanWhatsAppPhone(phoneRaw);
                const hasPhone = Boolean(cleanPhone);
                const isCopied = copiedPagoId === pago.id;

                return (
                  <div
                    key={pago.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 'var(--space-3) var(--space-4)',
                      borderBottom: '1px solid #f1f5f9',
                      gap: 'var(--space-3)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ minWidth: '220px', flex: '1' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                          {pago.socios?.profiles?.full_name || 'Socio'}
                        </span>
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                          Nº {pago.socios?.numero_socio || '—'}
                        </span>
                        <span
                          className="status-badge"
                          style={{
                            fontSize: '10px',
                            padding: '1px 6px',
                            background:
                              pago.tipo_pago === 'deportiva'
                                ? 'rgba(249,115,22,0.12)'
                                : 'rgba(22,163,74,0.12)',
                            color: pago.tipo_pago === 'deportiva' ? '#c2410c' : '#166534',
                          }}
                        >
                          {pago.tipo_pago === 'deportiva' ? 'Deportiva' : 'Social'}
                        </span>
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginTop: '2px', display: 'flex', gap: '12px' }}>
                        <span>
                          {MESES[(pago.periodo_mes ?? 1) - 1]} {pago.periodo_anio}
                        </span>
                        <span style={{ fontWeight: 600, color: '#1e293b' }}>
                          ${Number(pago.monto ?? 0).toLocaleString('es-AR')}
                        </span>
                        {hasPhone ? (
                          <span style={{ color: '#16a34a' }}>📞 {phoneRaw}</span>
                        ) : (
                          <span style={{ color: '#dc2626' }}>⚠️ Sin teléfono</span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleCopyWhatsApp(pago)}
                        title="Copiar texto del recordatorio"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-xs)' }}
                      >
                        {isCopied ? (
                          <>
                            <Check size={14} style={{ color: '#16a34a' }} />
                            <span style={{ color: '#16a34a', fontWeight: 600 }}>¡Copiado!</span>
                          </>
                        ) : (
                          <>
                            <Copy size={14} />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        className="btn-whatsapp"
                        onClick={() => handleSendWhatsApp(pago)}
                        disabled={!hasPhone}
                        title={hasPhone ? 'Abrir chat de WhatsApp' : 'El socio no tiene teléfono'}
                        style={{ fontSize: 'var(--text-xs)' }}
                      >
                        <MessageCircle size={14} />
                        <span>Enviar</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-2)' }}>
            <button className="btn btn-outline" onClick={() => setShowWhatsAppModal(false)}>
              Cerrar
            </button>
          </div>
        </div>
      </AdminModal>
    </div>
  );
}
