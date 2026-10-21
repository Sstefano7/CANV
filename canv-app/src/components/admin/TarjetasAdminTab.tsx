import { useState, useEffect, useMemo, useCallback } from 'react';
import { db } from '../../lib/db';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/admin/AdminToast';
import AdminModal from '../../components/admin/AdminModal';
import { Shield, Plus, Trash2, Edit, AlertCircle, CheckCircle, Filter, Search } from '../../icons';
import {
  fetchMatchCards,
  addCardEvent,
  updateCardEvent,
  deleteCardEvent,
  toggleSuspensionStatus,
  computePlayerCardSummaries,
  MOTIVOS_AMARILLA,
  MOTIVOS_ROJA,
  type CardDeletionReason,
  type MatchCardEvent,
  type PlayerCardSummary,
} from '../../lib/cardsService';
import { DELEGATE_CATEGORIES } from '../../lib/delegatesService';
import { isSameCategory } from '../../lib/tournamentService';

const FECHAS_PRESET = Array.from({ length: 18 }, (_, i) => `Fecha ${i + 1}`);

const RIVALES_DEFAULT = [
  'Deportivo Federal',
  'Defensores del Sur',
  'Talleres',
  'Las Flores',
  'Malvinas',
  'Ateneo',
  'Ferrocarril',
  'Juventud Unida',
];

interface RosterJugadorRow {
  id: string;
  full_name: string;
  shirt_number?: number | null;
  disciplinas?:
    | { category?: string | null; name?: string | null }
    | { category?: string | null; name?: string | null }[]
    | null;
}

export default function TarjetasAdminTab() {
  const { isDelegado, delegatedCategory, isSuperAdmin } = useAuth();
  const { toast } = useToast();

  const [cards, setCards] = useState<MatchCardEvent[]>([]);
  const [loading, setLoading] = useState(true);

  // Categoría seleccionada
  const initialCategory = isDelegado && delegatedCategory ? delegatedCategory : 'Primera División';
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);

  // Sub-vista: 'jugadores' (acumuladas) o 'fechas' (cronológico)
  const [subView, setSubView] = useState<'jugadores' | 'fechas'>('jugadores');

  // Filtros
  const [searchJugador, setSearchJugador] = useState('');
  const [filtroFecha, setFiltroFecha] = useState('Todas');
  const [filtroTipo, setFiltroTipo] = useState<'todas' | 'amarilla' | 'roja'>('todas');

  // Jugadores del club en la categoría seleccionada (desde tabla jugadores)
  const [rosterPlayers, setRosterPlayers] = useState<
    { id: string; full_name: string; shirt_number?: number }[]
  >([]);

  // Modal Crear / Editar
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<MatchCardEvent | null>(null);
  const [saving, setSaving] = useState(false);

  // Campos del formulario
  const [formJugadorModo, setFormJugadorModo] = useState<'roster' | 'manual'>('roster');
  const [formJugadorId, setFormJugadorId] = useState('');
  const [formJugadorNombre, setFormJugadorNombre] = useState('');
  const [formDorsal, setFormDorsal] = useState<number | ''>('');
  const [formTorneo, setFormTorneo] = useState('Torneo Oficial 2026');
  const [formFechaNumero, setFormFechaNumero] = useState('Fecha 1');
  const [formPartido, setFormPartido] = useState('vs. Deportivo Federal');
  const [formTipoTarjeta, setFormTipoTarjeta] = useState<'amarilla' | 'roja'>('amarilla');
  const [formMinuto, setFormMinuto] = useState('');
  const [formMotivo, setFormMotivo] = useState(MOTIVOS_AMARILLA[0]);
  const [formMotivoCustom, setFormMotivoCustom] = useState('');
  const [formFechaPartido, setFormFechaPartido] = useState(new Date().toISOString().split('T')[0]);
  const [formSancionFechas, setFormSancionFechas] = useState<number>(1);
  const [formEstadoSancion, setFormEstadoSancion] = useState<'activa' | 'cumplida' | 'sin_sancion'>(
    'sin_sancion',
  );

  // Modal Historial Jugador
  const [historyModalPlayer, setHistoryModalPlayer] = useState<PlayerCardSummary | null>(null);

  // Diálogo Eliminar
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletionReason, setDeletionReason] = useState<CardDeletionReason>('tribunal_disciplina');

  // Cargar tarjetas
  const loadCards = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchMatchCards();
      setCards(data);
    } catch {
      toast('Error al cargar datos de tarjetas.', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // Cargar jugadores de la BD para la categoría seleccionada
  const loadRoster = useCallback(async (cat: string) => {
    try {
      const { data, error } = await db
        .from('jugadores')
        .select('id, full_name, shirt_number, disciplinas(category, name)')
        .eq('is_archived', false)
        .order('shirt_number', { ascending: true });

      if (!error && data) {
        const filtered = (data as unknown as RosterJugadorRow[])
          .filter((j) => {
            const disc = Array.isArray(j.disciplinas) ? j.disciplinas[0] : j.disciplinas;
            return isSameCategory(disc?.category || disc?.name, cat);
          })
          .map((j) => ({
            id: j.id,
            full_name: j.full_name,
            shirt_number: j.shirt_number ?? undefined,
          }));
        setRosterPlayers(filtered);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadCards();
  }, [loadCards]);

  useEffect(() => {
    if (isDelegado && delegatedCategory) {
      setSelectedCategory(delegatedCategory);
    }
  }, [isDelegado, delegatedCategory]);

  useEffect(() => {
    loadRoster(selectedCategory);
  }, [selectedCategory, loadRoster]);

  // Tarjetas filtradas por categoría
  const categoryCards = useMemo(() => {
    return cards.filter((c) => isSameCategory(c.categoria, selectedCategory));
  }, [cards, selectedCategory]);

  // Resúmenes por jugador
  const playerSummaries = useMemo(() => {
    return computePlayerCardSummaries(cards, selectedCategory);
  }, [cards, selectedCategory]);

  // Resúmenes filtrados por búsqueda
  const filteredSummaries = useMemo(() => {
    if (!searchJugador.trim()) return playerSummaries;
    const q = searchJugador.toLowerCase();
    return playerSummaries.filter(
      (p) =>
        p.jugador_nombre.toLowerCase().includes(q) ||
        (p.dorsal && String(p.dorsal).includes(q)) ||
        p.motivo_estado.toLowerCase().includes(q),
    );
  }, [playerSummaries, searchJugador]);

  // Tarjetas filtradas para la vista cronológica
  const filteredTimelineCards = useMemo(() => {
    return categoryCards.filter((c) => {
      if (filtroFecha !== 'Todas' && c.fecha_numero !== filtroFecha) return false;
      if (filtroTipo !== 'todas' && c.tipo_tarjeta !== filtroTipo) return false;
      if (searchJugador.trim()) {
        const q = searchJugador.toLowerCase();
        if (
          !c.jugador_nombre.toLowerCase().includes(q) &&
          !c.partido.toLowerCase().includes(q) &&
          !(c.motivo && c.motivo.toLowerCase().includes(q))
        ) {
          return false;
        }
      }
      return true;
    });
  }, [categoryCards, filtroFecha, filtroTipo, searchJugador]);

  // Métricas generales de la categoría
  const stats = useMemo(() => {
    const totalAmarillas = categoryCards.filter((c) => c.tipo_tarjeta === 'amarilla').length;
    const totalRojas = categoryCards.filter((c) => c.tipo_tarjeta === 'roja').length;
    const enCapilla = playerSummaries.filter((p) => p.estado === 'en_capilla').length;
    const suspendidos = playerSummaries.filter((p) => p.estado === 'suspendido').length;
    return { totalAmarillas, totalRojas, enCapilla, suspendidos };
  }, [categoryCards, playerSummaries]);

  // Abrir modal crear
  const openCreateModal = () => {
    setEditingCard(null);
    setFormJugadorModo('roster');
    setFormJugadorId(rosterPlayers[0]?.id || '');
    setFormJugadorNombre(rosterPlayers[0]?.full_name || '');
    setFormDorsal(rosterPlayers[0]?.shirt_number || '');
    setFormTorneo('Torneo Oficial 2026');
    setFormFechaNumero('Fecha 1');
    setFormPartido(RIVALES_DEFAULT[0] ? `vs. ${RIVALES_DEFAULT[0]}` : 'vs. Rival');
    setFormTipoTarjeta('amarilla');
    setFormMinuto('');
    setFormMotivo(MOTIVOS_AMARILLA[0]);
    setFormMotivoCustom('');
    setFormFechaPartido(new Date().toISOString().split('T')[0]);
    setFormSancionFechas(1);
    setFormEstadoSancion('sin_sancion');
    setModalOpen(true);
  };

  // Abrir modal editar
  const openEditModal = (card: MatchCardEvent) => {
    setEditingCard(card);
    setFormJugadorModo('manual');
    setFormJugadorId(card.jugador_id || '');
    setFormJugadorNombre(card.jugador_nombre);
    setFormDorsal(card.dorsal || '');
    setFormTorneo(card.torneo || 'Torneo Oficial 2026');
    setFormFechaNumero(card.fecha_numero || 'Fecha 1');
    setFormPartido(card.partido || '');
    setFormTipoTarjeta(card.tipo_tarjeta);
    setFormMinuto(card.minuto || '');

    const motivosList = card.tipo_tarjeta === 'roja' ? MOTIVOS_ROJA : MOTIVOS_AMARILLA;
    if (motivosList.includes(card.motivo || '')) {
      setFormMotivo(card.motivo || motivosList[0]);
      setFormMotivoCustom('');
    } else {
      setFormMotivo('Otro');
      setFormMotivoCustom(card.motivo || '');
    }

    setFormFechaPartido(card.fecha_partido || new Date().toISOString().split('T')[0]);
    setFormSancionFechas(card.sancion_fechas || 1);
    setFormEstadoSancion(
      card.estado_sancion || (card.tipo_tarjeta === 'roja' ? 'activa' : 'sin_sancion'),
    );
    setModalOpen(true);
  };

  // Guardar tarjeta (crear o editar)
  const handleSubmitCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formJugadorNombre.trim()) {
      toast('Ingresá el nombre del jugador.', 'error');
      return;
    }

    setSaving(true);
    const motivoFinal = formMotivo === 'Otro' ? formMotivoCustom.trim() || 'Otro' : formMotivo;

    const payload = {
      jugador_id: formJugadorId || undefined,
      jugador_nombre: formJugadorNombre.trim(),
      dorsal: typeof formDorsal === 'number' ? formDorsal : undefined,
      equipo: 'C.A.N.V.',
      es_canv: true,
      categoria: selectedCategory,
      torneo: formTorneo.trim() || 'Torneo Oficial 2026',
      fecha_numero: formFechaNumero,
      partido: formPartido.trim(),
      tipo_tarjeta: formTipoTarjeta,
      minuto: formMinuto.trim() || undefined,
      motivo: motivoFinal,
      fecha_partido: formFechaPartido,
      sancion_fechas: formTipoTarjeta === 'roja' ? Number(formSancionFechas) || 1 : 0,
      estado_sancion: (formTipoTarjeta === 'roja'
        ? formEstadoSancion === 'cumplida'
          ? 'cumplida'
          : 'activa'
        : 'sin_sancion') as 'activa' | 'cumplida' | 'sin_sancion',
    };

    try {
      if (editingCard) {
        const { success, cards: updated } = await updateCardEvent(editingCard.id, payload);
        if (success) {
          setCards(updated);
          toast('Tarjeta actualizada con éxito.', 'success');
          setModalOpen(false);
        } else {
          toast('Error al actualizar la tarjeta.', 'error');
        }
      } else {
        const { success, cards: updated } = await addCardEvent(payload);
        if (success) {
          setCards(updated);
          toast('Tarjeta registrada con éxito.', 'success');
          setModalOpen(false);
        } else {
          toast('Error al registrar la tarjeta.', 'error');
        }
      }
    } catch {
      toast('Error inesperado al guardar.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Eliminar tarjeta
  const openDeleteDialog = (id: string) => {
    setDeletionReason('tribunal_disciplina');
    setConfirmDeleteId(id);
  };

  const handleDeleteCard = async (id: string) => {
    if (!isSuperAdmin) {
      toast('Solo un superadministrador puede anular una tarjeta.', 'error');
      setConfirmDeleteId(null);
      return;
    }
    try {
      const { success, cards: updated } = await deleteCardEvent(id, deletionReason);
      if (success) {
        setCards(updated);
        setHistoryModalPlayer(null);
        toast(
          deletionReason === 'tribunal_disciplina'
            ? 'Tarjeta anulada por resolución del Tribunal.'
            : 'Tarjeta eliminada por carga incorrecta.',
          'success',
        );
      } else {
        toast('Error al eliminar.', 'error');
      }
    } catch {
      toast('Error al eliminar.', 'error');
    } finally {
      setConfirmDeleteId(null);
    }
  };

  // Conmutar estado de sanción (cumplida / activa)
  const handleToggleSancion = async (card: MatchCardEvent) => {
    const nextStatus = card.estado_sancion === 'activa' ? 'cumplida' : 'activa';
    try {
      const { success, cards: updated } = await toggleSuspensionStatus(card.id, nextStatus);
      if (success) {
        setCards(updated);
        toast(
          nextStatus === 'cumplida'
            ? 'Sanción marcada como cumplida. El jugador queda habilitado.'
            : 'Sanción reactivada.',
          'info',
        );
      }
    } catch {
      toast('Error al cambiar el estado de la sanción.', 'error');
    }
  };

  return (
    <div>
      {/* ── Encabezado y Filtro de Categoría ── */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-4)',
          marginBottom: 'var(--space-5)',
        }}
      >
        <div>
          <h2
            style={{
              fontSize: 'var(--text-xl)',
              fontWeight: 800,
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span>🟨🟥</span> Control de Tarjetas y Sanciones
          </h2>
          <p
            style={{
              margin: '4px 0 0',
              fontSize: 'var(--text-sm)',
              color: 'var(--color-text-muted)',
            }}
          >
            Llevá la cuenta de amonestaciones y expulsiones por jugador y por fecha
          </p>
        </div>

        <div
          style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}
        >
          {/* Selector de Categoría */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <span
              style={{
                fontSize: 'var(--text-xs)',
                fontWeight: 700,
                color: 'var(--color-text-muted)',
                textTransform: 'uppercase',
              }}
            >
              Categoría:
            </span>
            {isDelegado && delegatedCategory ? (
              <span
                style={{
                  background: 'rgba(227,6,19,0.1)',
                  color: 'var(--color-primary)',
                  fontWeight: 700,
                  fontSize: 'var(--text-sm)',
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid rgba(227,6,19,0.2)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Shield size={14} /> {delegatedCategory}
              </span>
            ) : (
              <select
                className="admin-select"
                style={{ minWidth: 200, fontWeight: 700 }}
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
              >
                {DELEGATE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Botón Nueva Tarjeta */}
          <button
            type="button"
            className="btn btn-primary"
            onClick={openCreateModal}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={16} /> Registrar Tarjeta
          </button>
        </div>
      </div>

      {/* ── Tarjetas de Métricas Rápidas ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 'var(--space-4)',
          marginBottom: 'var(--space-6)',
        }}
      >
        <div
          className="admin-card"
          style={{ padding: 'var(--space-4)', borderLeft: '4px solid #eab308' }}
        >
          <div
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--color-text-muted)',
              fontWeight: 600,
              textTransform: 'uppercase',
            }}
          >
            Tarjetas Amarillas
          </div>
          <div
            style={{ fontSize: 'var(--text-2xl)', fontWeight: 900, color: '#ca8a04', marginTop: 4 }}
          >
            {stats.totalAmarillas}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: 2 }}>
            Amonestaciones en {selectedCategory}
          </div>
        </div>

        <div
          className="admin-card"
          style={{ padding: 'var(--space-4)', borderLeft: '4px solid #ef4444' }}
        >
          <div
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--color-text-muted)',
              fontWeight: 600,
              textTransform: 'uppercase',
            }}
          >
            Tarjetas Rojas
          </div>
          <div
            style={{ fontSize: 'var(--text-2xl)', fontWeight: 900, color: '#dc2626', marginTop: 4 }}
          >
            {stats.totalRojas}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: 2 }}>
            Expulsiones registradas
          </div>
        </div>

        <div
          className="admin-card"
          style={{ padding: 'var(--space-4)', borderLeft: '4px solid #f97316' }}
        >
          <div
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--color-text-muted)',
              fontWeight: 600,
              textTransform: 'uppercase',
            }}
          >
            En riesgo (4 amarillas)
          </div>
          <div
            style={{ fontSize: 'var(--text-2xl)', fontWeight: 900, color: '#ea580c', marginTop: 4 }}
          >
            {stats.enCapilla}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: 2 }}>
            Jugadores al límite de suspensión
          </div>
        </div>

        <div
          className="admin-card"
          style={{ padding: 'var(--space-4)', borderLeft: '4px solid #b91c1c' }}
        >
          <div
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--color-text-muted)',
              fontWeight: 600,
              textTransform: 'uppercase',
            }}
          >
            Suspendidos
          </div>
          <div
            style={{ fontSize: 'var(--text-2xl)', fontWeight: 900, color: '#991b1b', marginTop: 4 }}
          >
            {stats.suspendidos}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: 2 }}>
            Sanción activa para la próxima fecha
          </div>
        </div>
      </div>

      {/* ── Sub-navegación: Acumuladas vs Cronológico ── */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 'var(--space-3)',
          marginBottom: 'var(--space-4)',
        }}
      >
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button
            type="button"
            className={`btn btn-sm ${subView === 'jugadores' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubView('jugadores')}
            style={{ fontWeight: 700 }}
          >
            Acumuladas por Jugador ({playerSummaries.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${subView === 'fechas' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubView('fechas')}
            style={{ fontWeight: 700 }}
          >
            Historial por Fecha ({categoryCards.length})
          </button>
        </div>

        {/* Buscador de jugador */}
        <div style={{ position: 'relative', width: 240 }}>
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--color-text-muted)',
            }}
          />
          <input
            type="text"
            className="form-input"
            style={{ paddingLeft: 30, fontSize: 'var(--text-xs)', height: 34 }}
            placeholder="Buscar jugador..."
            value={searchJugador}
            onChange={(e) => setSearchJugador(e.target.value)}
          />
        </div>
      </div>

      {/* ── VISTA 1: TABLA ACUMULADA POR JUGADOR ── */}
      {subView === 'jugadores' && (
        <div className="admin-card">
          <div
            className="admin-card-header"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <h3 className="admin-card-title" style={{ fontSize: 'var(--text-base)' }}>
              Tabla Acumulada de Tarjetas — {selectedCategory}
            </h3>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
              * 5 amarillas = 1 fecha de suspensión automática
            </span>
          </div>

          <div className="admin-card-body" style={{ padding: 0 }}>
            {loading ? (
              <div style={{ textAlign: 'center', padding: 'var(--space-8)' }}>
                <span className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
              </div>
            ) : filteredSummaries.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: 'var(--space-8)',
                  color: 'var(--color-text-muted)',
                }}
              >
                No se registraron amonestaciones ni expulsiones para {selectedCategory}.
              </div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Jugador</th>
                      <th style={{ textAlign: 'center' }}>Dorsal</th>
                      <th style={{ textAlign: 'center' }}>🟨 Amarillas</th>
                      <th style={{ textAlign: 'center' }}>🟥 Rojas</th>
                      <th>Estado Disciplinario</th>
                      <th style={{ textAlign: 'center' }}>Total</th>
                      <th style={{ textAlign: 'right' }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSummaries.map((p) => {
                      const isSuspendido = p.estado === 'suspendido';
                      const isEnCapilla = p.estado === 'en_capilla';

                      return (
                        <tr
                          key={p.jugador_nombre}
                          style={{
                            background: isSuspendido
                              ? 'rgba(239, 68, 68, 0.05)'
                              : isEnCapilla
                                ? 'rgba(249, 115, 22, 0.05)'
                                : undefined,
                          }}
                        >
                          <td>
                            <div
                              style={{
                                fontWeight: 700,
                                color: 'var(--color-text)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                              }}
                            >
                              {p.jugador_nombre}
                              <span
                                style={{
                                  fontSize: '10px',
                                  background: 'var(--color-surface-2)',
                                  padding: '1px 5px',
                                  borderRadius: 4,
                                  color: 'var(--color-text-muted)',
                                }}
                              >
                                {p.equipo}
                              </span>
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                              {p.tarjetas.length} registro{p.tarjetas.length > 1 ? 's' : ''} en el
                              torneo
                            </div>
                          </td>

                          <td
                            style={{
                              textAlign: 'center',
                              fontWeight: 700,
                              color: 'var(--color-text-muted)',
                            }}
                          >
                            {p.dorsal ? `#${p.dorsal}` : '—'}
                          </td>

                          <td style={{ textAlign: 'center' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                minWidth: 26,
                                height: 26,
                                padding: '0 6px',
                                borderRadius: 4,
                                background: '#fef08a',
                                color: '#854d0e',
                                fontWeight: 900,
                                fontSize: 'var(--text-sm)',
                                border: '1px solid #eab308',
                              }}
                            >
                              {p.amarillas}
                            </span>
                          </td>

                          <td style={{ textAlign: 'center' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                minWidth: 26,
                                height: 26,
                                padding: '0 6px',
                                borderRadius: 4,
                                background: p.rojas > 0 ? '#fecaca' : '#f1f5f9',
                                color: p.rojas > 0 ? '#b91c1c' : '#94a3b8',
                                fontWeight: 900,
                                fontSize: 'var(--text-sm)',
                                border: p.rojas > 0 ? '1px solid #ef4444' : '1px solid #e2e8f0',
                              }}
                            >
                              {p.rojas}
                            </span>
                          </td>

                          <td>
                            {isSuspendido ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  padding: '3px 8px',
                                  borderRadius: 12,
                                  background: '#fee2e2',
                                  color: '#b91c1c',
                                  fontWeight: 700,
                                  fontSize: '11px',
                                }}
                              >
                                <AlertCircle size={13} /> {p.motivo_estado}
                              </span>
                            ) : isEnCapilla ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  padding: '3px 8px',
                                  borderRadius: 12,
                                  background: '#ffedd5',
                                  color: '#c2410c',
                                  fontWeight: 700,
                                  fontSize: '11px',
                                }}
                              >
                                <AlertCircle size={13} /> En riesgo (4 amonestaciones)
                              </span>
                            ) : (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  padding: '3px 8px',
                                  borderRadius: 12,
                                  background: '#dcfce7',
                                  color: '#15803d',
                                  fontWeight: 600,
                                  fontSize: '11px',
                                }}
                              >
                                <CheckCircle size={13} /> Habilitado
                              </span>
                            )}
                          </td>

                          <td style={{ textAlign: 'center', fontWeight: 700 }}>
                            {p.total_tarjetas}
                          </td>

                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => setHistoryModalPlayer(p)}
                              style={{ fontSize: '11px', padding: '3px 8px' }}
                            >
                              Ver Historial ({p.tarjetas.length})
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── VISTA 2: HISTORIAL CRONOLÓGICO POR FECHA ── */}
      {subView === 'fechas' && (
        <div>
          {/* Barra de filtros secundarios */}
          <div
            className="admin-card"
            style={{
              padding: 'var(--space-3) var(--space-4)',
              marginBottom: 'var(--space-4)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 'var(--space-3)',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <Filter size={14} color="var(--color-text-muted)" />
              <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700 }}>
                Filtrar por Fecha:
              </span>
              <select
                className="admin-select"
                style={{ fontSize: 'var(--text-xs)', height: 32 }}
                value={filtroFecha}
                onChange={(e) => setFiltroFecha(e.target.value)}
              >
                <option value="Todas">Todas las fechas</option>
                {FECHAS_PRESET.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700 }}>Tipo:</span>
              <select
                className="admin-select"
                style={{ fontSize: 'var(--text-xs)', height: 32 }}
                value={filtroTipo}
                onChange={(e) => setFiltroTipo(e.target.value as 'todas' | 'amarilla' | 'roja')}
              >
                <option value="todas">Amarillas y Rojas</option>
                <option value="amarilla">Solo Amarillas</option>
                <option value="roja">Solo Rojas</option>
              </select>
            </div>
          </div>

          <div className="admin-card">
            <div className="admin-card-body" style={{ padding: 0 }}>
              {filteredTimelineCards.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: 'var(--space-8)',
                    color: 'var(--color-text-muted)',
                  }}
                >
                  No hay tarjetas que coincidan con los filtros seleccionados.
                </div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Fecha / Partido</th>
                        <th>Jugador</th>
                        <th style={{ textAlign: 'center' }}>Tarjeta</th>
                        <th style={{ textAlign: 'center' }}>Minuto</th>
                        <th>Motivo / Causa</th>
                        <th>Sanción Disciplinaria</th>
                        <th style={{ textAlign: 'right' }}>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTimelineCards.map((card) => {
                        const isRoja = card.tipo_tarjeta === 'roja';
                        return (
                          <tr key={card.id}>
                            <td>
                              <div style={{ fontWeight: 700, color: 'var(--color-text)' }}>
                                {card.fecha_numero}
                              </div>
                              <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                                {card.partido} {card.fecha_partido ? `(${card.fecha_partido})` : ''}
                              </div>
                            </td>

                            <td>
                              <div style={{ fontWeight: 600 }}>{card.jugador_nombre}</div>
                              {card.dorsal && (
                                <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                                  Camiseta #{card.dorsal}
                                </div>
                              )}
                            </td>

                            <td style={{ textAlign: 'center' }}>
                              {isRoja ? (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    background: '#fee2e2',
                                    color: '#b91c1c',
                                    padding: '2px 8px',
                                    borderRadius: 4,
                                    fontWeight: 800,
                                    fontSize: '11px',
                                    border: '1px solid #ef4444',
                                  }}
                                >
                                  🟥 ROJA
                                </span>
                              ) : (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    background: '#fef08a',
                                    color: '#854d0e',
                                    padding: '2px 8px',
                                    borderRadius: 4,
                                    fontWeight: 800,
                                    fontSize: '11px',
                                    border: '1px solid #eab308',
                                  }}
                                >
                                  🟨 AMARILLA
                                </span>
                              )}
                            </td>

                            <td
                              style={{
                                textAlign: 'center',
                                fontWeight: 600,
                                color: 'var(--color-text-muted)',
                              }}
                            >
                              {card.minuto || '—'}
                            </td>

                            <td style={{ fontSize: 'var(--text-xs)', maxWidth: 220 }}>
                              {card.motivo || 'Sin motivo especificado'}
                            </td>

                            <td>
                              {isRoja ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span
                                    style={{
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      padding: '2px 6px',
                                      borderRadius: 4,
                                      background:
                                        card.estado_sancion === 'cumplida' ? '#dcfce7' : '#fee2e2',
                                      color:
                                        card.estado_sancion === 'cumplida' ? '#15803d' : '#b91c1c',
                                    }}
                                  >
                                    {card.estado_sancion === 'cumplida'
                                      ? 'Sanción Cumplida'
                                      : `${card.sancion_fechas || 1} fecha(s) activa`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleSancion(card)}
                                    className="btn btn-outline btn-sm"
                                    style={{ fontSize: '10px', padding: '1px 5px' }}
                                    title="Conmutar estado de cumplimiento"
                                  >
                                    {card.estado_sancion === 'cumplida'
                                      ? 'Reactivar'
                                      : 'Marcar cumplida'}
                                  </button>
                                </div>
                              ) : (
                                <span
                                  style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}
                                >
                                  Acumulativa
                                </span>
                              )}
                            </td>

                            <td style={{ textAlign: 'right' }}>
                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  onClick={() => openEditModal(card)}
                                  style={{ padding: '3px 6px' }}
                                  title="Editar tarjeta"
                                >
                                  <Edit size={13} />
                                </button>
                                {isSuperAdmin && (
                                  <button
                                    type="button"
                                    className="btn btn-danger btn-sm"
                                    onClick={() => openDeleteDialog(card.id)}
                                    style={{ padding: '3px 6px' }}
                                    title="Eliminar tarjeta"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: REGISTRAR / EDITAR TARJETA ── */}
      <AdminModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCard ? 'Editar Tarjeta' : 'Registrar Amonestación o Expulsión'}
      >
        <form
          onSubmit={handleSubmitCard}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
        >
          {/* Info de Categoría */}
          <div
            style={{
              background: 'var(--color-surface-2)',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <span
                style={{
                  fontSize: '11px',
                  color: 'var(--color-text-muted)',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                }}
              >
                Categoría
              </span>
              <div
                style={{
                  fontWeight: 800,
                  fontSize: 'var(--text-base)',
                  color: 'var(--color-primary)',
                }}
              >
                {selectedCategory}
              </div>
            </div>
            <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
              C.A.N.V. Oficial
            </span>
          </div>

          {/* Tipo de Tarjeta */}
          <div>
            <label className="form-label" style={{ fontWeight: 700 }}>
              Tipo de Tarjeta *
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: 'var(--space-3)',
                  borderRadius: 'var(--radius-md)',
                  border: `2px solid ${formTipoTarjeta === 'amarilla' ? '#eab308' : 'var(--color-border)'}`,
                  background: formTipoTarjeta === 'amarilla' ? '#fef08a' : 'transparent',
                  color: formTipoTarjeta === 'amarilla' ? '#854d0e' : 'inherit',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="tipo_tarjeta"
                  value="amarilla"
                  checked={formTipoTarjeta === 'amarilla'}
                  onChange={() => {
                    setFormTipoTarjeta('amarilla');
                    setFormMotivo(MOTIVOS_AMARILLA[0]);
                  }}
                />
                <span>🟨 Tarjeta Amarilla</span>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: 'var(--space-3)',
                  borderRadius: 'var(--radius-md)',
                  border: `2px solid ${formTipoTarjeta === 'roja' ? '#ef4444' : 'var(--color-border)'}`,
                  background: formTipoTarjeta === 'roja' ? '#fee2e2' : 'transparent',
                  color: formTipoTarjeta === 'roja' ? '#b91c1c' : 'inherit',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="tipo_tarjeta"
                  value="roja"
                  checked={formTipoTarjeta === 'roja'}
                  onChange={() => {
                    setFormTipoTarjeta('roja');
                    setFormMotivo(MOTIVOS_ROJA[0]);
                  }}
                />
                <span>🟥 Tarjeta Roja</span>
              </label>
            </div>
          </div>

          {/* Selección de Jugador */}
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 4,
              }}
            >
              <label className="form-label" style={{ fontWeight: 700, margin: 0 }}>
                Jugador *
              </label>
              {!editingCard && rosterPlayers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFormJugadorModo((m) => (m === 'roster' ? 'manual' : 'roster'))}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--color-primary)',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {formJugadorModo === 'roster'
                    ? 'Escribir nombre manualmente'
                    : 'Elegir del plantel oficial'}
                </button>
              )}
            </div>

            {formJugadorModo === 'roster' && rosterPlayers.length > 0 ? (
              <select
                className="admin-select"
                style={{ width: '100%' }}
                value={formJugadorId}
                onChange={(e) => {
                  const id = e.target.value;
                  setFormJugadorId(id);
                  const p = rosterPlayers.find((r) => r.id === id);
                  if (p) {
                    setFormJugadorNombre(p.full_name);
                    setFormDorsal(p.shirt_number || '');
                  }
                }}
                required
              >
                <option value="">-- Seleccionar Jugador del Plantel --</option>
                {rosterPlayers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shirt_number ? `#${p.shirt_number} ` : ''}
                    {p.full_name}
                  </option>
                ))}
              </select>
            ) : (
              <div
                style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 'var(--space-2)' }}
              >
                <input
                  type="text"
                  className="form-input"
                  placeholder="Nombre y Apellido del jugador"
                  value={formJugadorNombre}
                  onChange={(e) => setFormJugadorNombre(e.target.value)}
                  required
                />
                <input
                  type="number"
                  className="form-input"
                  placeholder="Dorsal"
                  min={1}
                  max={99}
                  value={formDorsal}
                  onChange={(e) => setFormDorsal(e.target.value ? Number(e.target.value) : '')}
                />
              </div>
            )}
          </div>

          {/* Fecha del Torneo y Partido/Rival */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <div>
              <label className="form-label" style={{ fontWeight: 700 }}>
                Fecha del Torneo *
              </label>
              <select
                className="admin-select"
                style={{ width: '100%' }}
                value={formFechaNumero}
                onChange={(e) => setFormFechaNumero(e.target.value)}
              >
                {FECHAS_PRESET.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="form-label" style={{ fontWeight: 700 }}>
                Minuto (opcional)
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="Ej. 34' o 89'"
                value={formMinuto}
                onChange={(e) => setFormMinuto(e.target.value)}
              />
            </div>
          </div>

          {/* Partido / Rival y Fecha Calendario */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 'var(--space-3)' }}>
            <div>
              <label className="form-label" style={{ fontWeight: 700 }}>
                Partido / Rival *
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="Ej. vs. Deportivo Federal"
                value={formPartido}
                onChange={(e) => setFormPartido(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="form-label" style={{ fontWeight: 700 }}>
                Día del Partido
              </label>
              <input
                type="date"
                className="form-input"
                value={formFechaPartido}
                onChange={(e) => setFormFechaPartido(e.target.value)}
              />
            </div>
          </div>

          {/* Motivo de la Sanción */}
          <div>
            <label className="form-label" style={{ fontWeight: 700 }}>
              Causa / Motivo del Árbitro
            </label>
            <select
              className="admin-select"
              style={{ width: '100%', marginBottom: formMotivo === 'Otro' ? 6 : 0 }}
              value={formMotivo}
              onChange={(e) => setFormMotivo(e.target.value)}
            >
              {(formTipoTarjeta === 'roja' ? MOTIVOS_ROJA : MOTIVOS_AMARILLA).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              <option value="Otro">Otro motivo (especificar)...</option>
            </select>

            {formMotivo === 'Otro' && (
              <input
                type="text"
                className="form-input"
                placeholder="Describí el motivo según informe arbitral..."
                value={formMotivoCustom}
                onChange={(e) => setFormMotivoCustom(e.target.value)}
                required
              />
            )}
          </div>

          {/* Campos de Suspensión (Si es Roja) */}
          {formTipoTarjeta === 'roja' && (
            <div
              style={{
                background: 'rgba(239, 68, 68, 0.06)',
                border: '1px solid rgba(239, 68, 68, 0.2)',
                borderRadius: 'var(--radius-md)',
                padding: 'var(--space-3)',
                display: 'grid',
                gridTemplateColumns: '120px 1fr',
                gap: 'var(--space-3)',
                alignItems: 'center',
              }}
            >
              <div>
                <label className="form-label" style={{ fontWeight: 700, margin: 0 }}>
                  Fechas sanción
                </label>
                <input
                  type="number"
                  className="form-input"
                  min={1}
                  max={10}
                  value={formSancionFechas}
                  onChange={(e) => setFormSancionFechas(Number(e.target.value) || 1)}
                />
              </div>

              <div>
                <label className="form-label" style={{ fontWeight: 700, margin: 0 }}>
                  Estado de la Suspensión
                </label>
                <select
                  className="admin-select"
                  style={{ width: '100%' }}
                  value={formEstadoSancion}
                  onChange={(e) =>
                    setFormEstadoSancion(e.target.value as 'activa' | 'cumplida' | 'sin_sancion')
                  }
                >
                  <option value="activa">Activa (Inhabilitado para la próxima fecha)</option>
                  <option value="cumplida">Cumplida (Habilitado para jugar)</option>
                </select>
              </div>
            </div>
          )}

          {/* Botones */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 'var(--space-2)',
              marginTop: 'var(--space-3)',
            }}
          >
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : editingCard ? 'Guardar Cambios' : 'Registrar Tarjeta'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* ── MODAL: HISTORIAL DEL JUGADOR ── */}
      {historyModalPlayer && (
        <AdminModal
          isOpen={true}
          onClose={() => setHistoryModalPlayer(null)}
          title={`Historial Disciplinario — ${historyModalPlayer.jugador_nombre}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {/* Cabecera del Jugador */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 'var(--space-3) var(--space-4)',
                background: 'var(--color-surface-2)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <div>
                <div style={{ fontWeight: 800, fontSize: 'var(--text-lg)' }}>
                  {historyModalPlayer.dorsal ? `#${historyModalPlayer.dorsal} ` : ''}
                  {historyModalPlayer.jugador_nombre}
                </div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                  {historyModalPlayer.categoria} — {historyModalPlayer.equipo}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <span
                  style={{
                    background: '#fef08a',
                    color: '#854d0e',
                    fontWeight: 900,
                    padding: '3px 8px',
                    borderRadius: 4,
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  🟨 {historyModalPlayer.amarillas}
                </span>
                <span
                  style={{
                    background: historyModalPlayer.rojas > 0 ? '#fee2e2' : '#f1f5f9',
                    color: historyModalPlayer.rojas > 0 ? '#b91c1c' : '#94a3b8',
                    fontWeight: 900,
                    padding: '3px 8px',
                    borderRadius: 4,
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  🟥 {historyModalPlayer.rojas}
                </span>
              </div>
            </div>

            {/* Estado Actual */}
            <div
              style={{
                padding: 'var(--space-3)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-bg)',
                border: '1px solid var(--color-border)',
              }}
            >
              <div
                style={{
                  fontSize: '11px',
                  color: 'var(--color-text-muted)',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                }}
              >
                Situación Reglamentaria
              </div>
              <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', marginTop: 2 }}>
                {historyModalPlayer.motivo_estado}
              </div>
            </div>

            {/* Listado de tarjetas de este jugador */}
            <div>
              <div
                style={{
                  fontSize: 'var(--text-xs)',
                  fontWeight: 700,
                  color: 'var(--color-text-muted)',
                  marginBottom: 8,
                  textTransform: 'uppercase',
                }}
              >
                Detalle por Partido:
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {historyModalPlayer.tarjetas.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 'var(--space-2) var(--space-3)',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--color-surface-2)',
                      borderLeft: `4px solid ${t.tipo_tarjeta === 'roja' ? '#ef4444' : '#eab308'}`,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                        {t.fecha_numero} {t.partido ? `— ${t.partido}` : ''}{' '}
                        {t.minuto ? `(${t.minuto})` : ''}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                        {t.motivo || 'Sin motivo'} {t.fecha_partido ? `• ${t.fecha_partido}` : ''}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          fontWeight: 800,
                          fontSize: '11px',
                          color: t.tipo_tarjeta === 'roja' ? '#b91c1c' : '#854d0e',
                        }}
                      >
                        {t.tipo_tarjeta === 'roja' ? '🟥 ROJA' : '🟨 AMARILLA'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ padding: '2px 5px', fontSize: '10px' }}
                        onClick={() => {
                          setHistoryModalPlayer(null);
                          openEditModal(t);
                        }}
                      >
                        Editar
                      </button>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          style={{ padding: '2px 5px', fontSize: '10px' }}
                          onClick={() => openDeleteDialog(t.id)}
                          title="Eliminar tarjeta"
                        >
                          Anular
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-2)' }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setHistoryModalPlayer(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </AdminModal>
      )}

      {/* ── DIÁLOGO ELIMINAR TARJETA ── */}
      <AdminModal
        isOpen={confirmDeleteId !== null}
        onClose={() => setConfirmDeleteId(null)}
        title="Eliminar Registro de Tarjeta"
        size="md"
      >
        <p style={{ margin: '0 0 var(--space-4)', color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
          La tarjeta se eliminará del historial y se recalculará la acumulación del jugador. Indicá el motivo para dejarlo registrado en la auditoría.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
            <input
              type="radio"
              name="deletion-reason"
              value="tribunal_disciplina"
              checked={deletionReason === 'tribunal_disciplina'}
              onChange={() => setDeletionReason('tribunal_disciplina')}
            />
            <span>Anulada por el Tribunal de Disciplina</span>
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
            <input
              type="radio"
              name="deletion-reason"
              value="carga_incorrecta"
              checked={deletionReason === 'carga_incorrecta'}
              onChange={() => setDeletionReason('carga_incorrecta')}
            />
            <span>Se cargó incorrectamente</span>
          </label>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-5)' }}>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              if (confirmDeleteId) handleDeleteCard(confirmDeleteId);
            }}
          >
            Eliminar Tarjeta
          </button>
          <button type="button" className="btn btn-outline" onClick={() => setConfirmDeleteId(null)}>
            Cancelar
          </button>
        </div>
      </AdminModal>
    </div>
  );
}
