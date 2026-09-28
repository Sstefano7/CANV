import { useEffect, useState, useCallback } from 'react';
import { db } from '../../lib/db';
import { logAdminError } from '../../lib/adminUtils';
import AdminModal from '../../components/admin/AdminModal';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { formatMatchDate } from '../../utils/dateUtils';
import { Calendar, Edit, Trash2, Trophy, Check, Clock } from '../../icons';
import { useAuth } from '../../context/AuthContext';
import { logAuditEvent } from '../../lib/auditService';
import './Admin.css';

interface MatchRow {
  id: string;
  disciplina_id: string;
  opponent_name: string;
  match_date: string | Date;
  location: 'local' | 'visitante';
  venue_name?: string;
  result: string;
  home_score?: number | null;
  away_score?: number | null;
  competition?: string;
  is_featured?: boolean;
  disciplina?: { name: string; category?: string };
}

interface DisciplineItem {
  id: string;
  name: string;
  category?: string;
}

function toDatetimeLocal(val: any): string {
  if (!val) return '';
  const d = new Date(val);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export default function FixtureAdminPage() {
  const { user } = useAuth();
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [disciplines, setDisciplines] = useState<DisciplineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const { toast } = useToast();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const [form, setForm] = useState({
    disciplina_id: '',
    opponent_name: '',
    match_date: '',
    location: 'local' as 'local' | 'visitante',
    venue_name: '',
    result: 'Pendiente',
    competition: 'Liga Federalense de Fútbol',
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: mData, error: mError }, { data: dData, error: dError }] = await Promise.all([
        db
          .from('partidos')
          .select('*, disciplina:disciplinas(name, category)')
          .order('match_date', { ascending: false }),
        db
          .from('disciplinas')
          .select('id, name, category')
          .eq('is_active', true)
          .order('sort_order'),
      ]);

      if (mError) logAdminError('cargar partidos', mError);
      if (dError) logAdminError('cargar disciplinas', dError);
      if (mData) setMatches(mData);
      if (dData) setDisciplines(dData);
    } catch (err) {
      logAdminError('fetchData fixture', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openCreate = () => {
    // Si hay disciplinas disponibles, pre-seleccionar la primera por defecto
    const defaultDiscId = disciplines[0]?.id || '';
    setForm({
      disciplina_id: defaultDiscId,
      opponent_name: '',
      match_date: toDatetimeLocal(new Date(Date.now() + 86400000 * 3)), // 3 días en adelante a las 16:00
      location: 'local',
      venue_name: 'Estadio C.A.N.V.',
      result: 'Pendiente',
      competition: 'Liga Federalense de Fútbol',
    });
    setEditing(null);
    setShowForm(true);
  };

  const openEdit = (m: MatchRow) => {
    setForm({
      disciplina_id: m.disciplina_id || disciplines[0]?.id || '',
      opponent_name: m.opponent_name || '',
      match_date: toDatetimeLocal(m.match_date),
      location: m.location || 'local',
      venue_name: m.venue_name || '',
      result: m.result || 'Pendiente',
      competition: m.competition || 'Liga Federalense de Fútbol',
    });
    setEditing(m.id);
    setShowForm(true);
  };

  const handleSave = async () => {
    const discId = form.disciplina_id || disciplines[0]?.id;
    if (!discId) {
      toast('Por favor seleccioná una disciplina.', 'error');
      return;
    }
    if (!form.opponent_name.trim()) {
      toast('El nombre del rival es obligatorio.', 'error');
      return;
    }
    if (!form.match_date) {
      toast('La fecha y hora del partido son obligatorias.', 'error');
      return;
    }

    const d = new Date(form.match_date);
    if (isNaN(d.getTime())) {
      toast('La fecha y hora ingresadas no son válidas.', 'error');
      return;
    }

    setSaving('save');

    // Extraer goles si el resultado tiene formato "2-1" o "2 - 1"
    let homeScore: number | null = null;
    let awayScore: number | null = null;
    const scoreMatch = form.result.trim().match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (scoreMatch) {
      homeScore = parseInt(scoreMatch[1], 10);
      awayScore = parseInt(scoreMatch[2], 10);
    }

    const payload: Record<string, any> = {
      disciplina_id: discId,
      opponent_name: form.opponent_name.trim(),
      match_date: d.toISOString(),
      location: form.location,
      venue_name: form.venue_name.trim() || (form.location === 'local' ? 'Estadio C.A.N.V.' : null),
      result: form.result.trim() || 'Pendiente',
      home_score: homeScore,
      away_score: awayScore,
      competition: form.competition.trim() || 'Liga Federalense de Fútbol',
      updated_at: new Date().toISOString(),
    };

    try {
      if (editing) {
        const { error } = await db.from('partidos').update(payload).eq('id', editing);
        if (error) {
          toast('Error al actualizar: ' + (error.message || error), 'error');
          setSaving(null);
          return;
        }
        await logAuditEvent({
          action: 'ACTUALIZAR_PARTIDO',
          entity: 'partidos',
          entity_id: editing,
          details: {
            rival: payload.opponent_name,
            resultado: payload.result,
            fecha: payload.match_date,
          },
          user: user ? { id: user.id, email: user.email } : null,
        });
      } else {
        const { data, error } = await db.from('partidos').insert(payload);
        if (error) {
          toast('Error al guardar: ' + (error.message || error), 'error');
          setSaving(null);
          return;
        }
        const createdId = Array.isArray(data) ? data[0]?.id : data?.id;
        await logAuditEvent({
          action: 'CREAR_PARTIDO',
          entity: 'partidos',
          entity_id: createdId || 'nuevo',
          details: {
            rival: payload.opponent_name,
            resultado: payload.result,
            fecha: payload.match_date,
          },
          user: user ? { id: user.id, email: user.email } : null,
        });
      }

      toast(editing ? 'Partido actualizado con éxito.' : 'Partido creado con éxito.', 'success');
      await fetchData();
      setShowForm(false);
    } catch (err: any) {
      toast('Error al guardar: ' + (err?.message || err), 'error');
    } finally {
      setSaving(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      setSaving(`delete_${id}`);
      const { error } = await db.from('partidos').delete().eq('id', id);
      if (error) {
        toast('Error al eliminar: ' + (error.message || error), 'error');
      } else {
        toast('Partido eliminado con éxito.', 'success');
        await logAuditEvent({
          action: 'ELIMINAR_PARTIDO',
          entity: 'partidos',
          entity_id: id,
          user: user ? { id: user.id, email: user.email } : null,
        });
        await fetchData();
      }
    } catch (err: any) {
      toast('Error al eliminar: ' + (err?.message || err), 'error');
    } finally {
      setSaving(null);
      setConfirmDelete(null);
    }
  };

  const handleSeedSampleMatches = async () => {
    if (disciplines.length === 0) {
      toast('Primero debe existir al menos una disciplina activa.', 'error');
      return;
    }
    setSeeding(true);

    const dPrimera =
      disciplines.find((d) => d.category?.includes('Primera'))?.id || disciplines[0].id;
    const dReserva =
      disciplines.find((d) => d.category?.includes('Reserva'))?.id || disciplines[0].id;
    const dFemenino =
      disciplines.find((d) => d.category?.includes('Femenino'))?.id || disciplines[0].id;

    const sampleMatches = [
      {
        disciplina_id: dPrimera,
        opponent_name: 'Atlético Crespo',
        match_date: new Date(Date.now() + 86400000 * 3).toISOString(),
        location: 'local',
        venue_name: 'Estadio C.A.N.V.',
        result: 'Pendiente',
        competition: 'Liga Federalense de Fútbol',
        is_featured: true,
      },
      {
        disciplina_id: dReserva,
        opponent_name: 'Sportivo Belgrano',
        match_date: new Date(Date.now() + 86400000 * 5).toISOString(),
        location: 'visitante',
        venue_name: 'Cancha Sportivo Belgrano',
        result: 'Pendiente',
        competition: 'Torneo Oficial Reserva Sub-25',
      },
      {
        disciplina_id: dFemenino,
        opponent_name: 'Unión Federalense',
        match_date: new Date(Date.now() - 86400000 * 4).toISOString(),
        location: 'local',
        venue_name: 'Estadio C.A.N.V.',
        result: '3-1',
        home_score: 3,
        away_score: 1,
        competition: 'Torneo Apertura Femenino 2026',
      },
      {
        disciplina_id: dPrimera,
        opponent_name: 'Defensores del Norte',
        match_date: new Date(Date.now() - 86400000 * 8).toISOString(),
        location: 'visitante',
        venue_name: 'Estadio Defensores',
        result: '2-1',
        home_score: 1,
        away_score: 2,
        competition: 'Liga Federalense de Fútbol',
      },
    ];

    try {
      const { error } = await db.from('partidos').insert(sampleMatches);
      if (error) {
        toast('Error al cargar partidos de muestra: ' + (error.message || error), 'error');
      } else {
        toast('Fixture inicial cargado con 4 partidos de ejemplo.', 'success');
        await logAuditEvent({
          action: 'CARGAR_FIXTURE_INICIAL',
          entity: 'partidos',
          entity_id: 'lote_inicial',
          details: { count: sampleMatches.length },
          user: user ? { id: user.id, email: user.email } : null,
        });
        await fetchData();
      }
    } catch (err: any) {
      toast('Error al importar fixture: ' + (err?.message || err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
        <div className="admin-spinner" />
        <p className="admin-loading-text">Cargando fixture...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Fixture y Partidos</h1>
          <p className="admin-page-subtitle">
            Administrá los partidos jugados, resultados y próximos encuentros oficiales
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          {matches.length === 0 && (
            <button
              className="btn btn-outline"
              onClick={handleSeedSampleMatches}
              disabled={seeding}
              title="Cargar encuentros de muestra para empezar"
            >
              <Trophy size={16} /> {seeding ? 'Cargando...' : 'Cargar Partidos de Muestra'}
            </button>
          )}
          <button className="btn btn-primary" onClick={openCreate}>
            + Cargar Partido
          </button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmDelete !== null}
        title="Eliminar Partido"
        message="¿Estás seguro de que querés eliminar este partido? Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (confirmDelete) handleDelete(confirmDelete);
        }}
        onCancel={() => setConfirmDelete(null)}
      />

      <div className="admin-card">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Fecha y Hora</th>
                <th>Disciplina / Categoría</th>
                <th>Rival</th>
                <th>Condición / Estadio</th>
                <th>Torneo</th>
                <th>Resultado</th>
                <th style={{ width: 120 }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{formatMatchDate(String(m.match_date))}</strong>
                  </td>
                  <td>
                    <span
                      className="status-badge"
                      style={{ background: '#f1f5f9', color: '#1e293b', fontWeight: 600 }}
                    >
                      {m.disciplina?.category || m.disciplina?.name || 'Fútbol'}
                    </span>
                  </td>
                  <td>
                    <strong style={{ fontSize: '0.95rem' }}>{m.opponent_name}</strong>
                  </td>
                  <td>
                    <span className="admin-cell-muted">
                      {m.location === 'local' ? '🏠 Local' : '✈️ Visitante'}
                      {m.venue_name ? ` (${m.venue_name})` : ''}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                      {m.competition || 'Liga Federalense'}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`status-badge status-badge--${
                        m.result === 'Pendiente' ? 'pendiente' : 'aprobado'
                      }`}
                      style={{ fontWeight: 700 }}
                    >
                      {m.result}
                    </span>
                  </td>
                  <td>
                    <div className="admin-action-btns">
                      <button
                        className="btn-edit"
                        onClick={() => openEdit(m)}
                        aria-label="Editar partido"
                        title="Editar partido"
                      >
                        <Edit size={16} />
                      </button>
                      <button
                        className="btn-reject"
                        onClick={() => setConfirmDelete(m.id)}
                        disabled={saving === `delete_${m.id}`}
                        aria-label="Eliminar partido"
                        title="Eliminar partido"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {matches.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="admin-empty">
                      <div className="admin-empty-icon">
                        <Calendar size={42} />
                      </div>
                      <p className="admin-empty-text" style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                        No hay partidos registrados en la base de datos
                      </p>
                      <p
                        className="admin-empty-sub"
                        style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-4)' }}
                      >
                        Podés crear tu primer encuentro con el botón "+ Cargar Partido" o cargar partidos de muestra con un clic.
                      </p>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={handleSeedSampleMatches}
                        disabled={seeding}
                      >
                        <Trophy size={16} /> Cargar Partidos de Muestra
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Crear / Editar Partido */}
      <AdminModal
        isOpen={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Editar Partido' : 'Nuevo Partido Oficial'}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="admin-field">
            <label className="admin-label">Disciplina / Categoría *</label>
            <select
              className="admin-input"
              value={form.disciplina_id}
              onChange={(e) => setForm((f) => ({ ...f, disciplina_id: e.target.value }))}
            >
              {disciplines.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} {d.category ? `— ${d.category}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label className="admin-label">Equipo Rival *</label>
            <input
              className="admin-input"
              value={form.opponent_name}
              onChange={(e) => setForm((f) => ({ ...f, opponent_name: e.target.value }))}
              placeholder="Ej: Club Atlético Pilar, Sportivo Belgrano, etc."
            />
          </div>

          <div className="admin-field">
            <label className="admin-label">Fecha y Hora del Encuentro *</label>
            <input
              type="datetime-local"
              className="admin-input"
              value={form.match_date}
              onChange={(e) => setForm((f) => ({ ...f, match_date: e.target.value }))}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
            <div className="admin-field">
              <label className="admin-label">Condición</label>
              <select
                className="admin-input"
                value={form.location}
                onChange={(e) => {
                  const loc = e.target.value as 'local' | 'visitante';
                  setForm((f) => ({
                    ...f,
                    location: loc,
                    venue_name:
                      loc === 'local' && (!f.venue_name || f.venue_name === '')
                        ? 'Estadio C.A.N.V.'
                        : f.venue_name,
                  }));
                }}
              >
                <option value="local">🏠 Local</option>
                <option value="visitante">✈️ Visitante</option>
              </select>
            </div>
            <div className="admin-field">
              <label className="admin-label">Cancha / Estadio</label>
              <input
                className="admin-input"
                value={form.venue_name}
                onChange={(e) => setForm((f) => ({ ...f, venue_name: e.target.value }))}
                placeholder="Ej: Estadio C.A.N.V."
              />
            </div>
          </div>

          <div className="admin-field">
            <label className="admin-label">Torneo / Competición</label>
            <input
              className="admin-input"
              value={form.competition}
              onChange={(e) => setForm((f) => ({ ...f, competition: e.target.value }))}
              placeholder="Ej: Liga Federalense de Fútbol, Torneo Apertura 2026"
            />
          </div>

          <div className="admin-field">
            <label className="admin-label">Resultado del Partido</label>
            <input
              className="admin-input"
              value={form.result}
              onChange={(e) => setForm((f) => ({ ...f, result: e.target.value }))}
              placeholder="Ej: Pendiente, 2-1, 0-0, 3-0"
            />
            {/* Botones rápidos de resultado */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
              {['Pendiente', '1-0', '2-1', '2-0', '3-0', '1-1', '0-0', '0-1', 'Suspendido'].map(
                (preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="btn btn-ghost btn-xs"
                    style={{
                      fontSize: '0.72rem',
                      padding: '2px 8px',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                    onClick={() => setForm((f) => ({ ...f, result: preset }))}
                  >
                    {preset}
                  </button>
                ),
              )}
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
              Dejá "Pendiente" si aún no se jugó. Para partidos finalizados, ingresá el marcador en formato <strong>Local - Visitante</strong> (ej: 2-1).
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 'var(--space-3)',
              justifyContent: 'flex-end',
              marginTop: 'var(--space-4)',
            }}
          >
            <button className="btn btn-outline" onClick={() => setShowForm(false)}>
              Cancelar
            </button>
            <button
              className="btn btn-primary"
              onClick={handleSave}
              disabled={saving === 'save'}
            >
              {saving === 'save' ? 'Guardando...' : editing ? 'Guardar Cambios' : 'Crear Partido'}
            </button>
          </div>
        </div>
      </AdminModal>
    </div>
  );
}
