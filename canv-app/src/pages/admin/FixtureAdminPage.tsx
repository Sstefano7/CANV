import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { logAdminError } from '../../lib/adminUtils';
import AdminModal from '../../components/admin/AdminModal';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { formatMatchDate } from '../../utils/dateUtils';
import { Calendar, Edit, Trash2 } from '../../icons';
import './Admin.css';

interface MatchRow {
  id: string;
  disciplina_id: string;
  opponent_name: string;
  match_date: string;
  location: 'local' | 'visitante';
  venue_name?: string;
  result: string;
  is_featured: boolean;
  disciplina?: { name: string; category?: string };
}

interface DisciplineItem {
  id: string;
  name: string;
  category?: string;
}

export default function FixtureAdminPage() {
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [disciplines, setDisciplines] = useState<DisciplineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const { toast } = useToast();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const [form, setForm] = useState({
    disciplina_id: '',
    opponent_name: '',
    match_date: '',
    location: 'local' as 'local' | 'visitante',
    venue_name: '',
    result: 'Pendiente',
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [{ data: mData, error: mError }, { data: dData }] = await Promise.all([
      supabase
        .from('partidos')
        .select('*, disciplina:disciplinas(name, category)')
        .order('match_date', { ascending: false }),
      supabase
        .from('disciplinas')
        .select('id, name, category')
        .eq('is_active', true)
        .order('sort_order'),
    ]);

    if (mError) logAdminError('cargar partidos', mError);
    if (mData) setMatches(mData);
    if (dData) setDisciplines(dData);

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openCreate = () => {
    setForm({
      disciplina_id: disciplines[0]?.id || '',
      opponent_name: '',
      match_date: '',
      location: 'local',
      venue_name: '',
      result: 'Pendiente',
    });
    setEditing(null);
    setShowForm(true);
  };

  const openEdit = (m: MatchRow) => {
    setForm({
      disciplina_id: m.disciplina_id,
      opponent_name: m.opponent_name,
      match_date: m.match_date ? m.match_date.slice(0, 16) : '', // To fit datetime-local input yyyy-MM-ddThh:mm
      location: m.location,
      venue_name: m.venue_name || '',
      result: m.result || 'Pendiente',
    });
    setEditing(m.id);
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.disciplina_id || !form.opponent_name || !form.match_date) {
      toast('Disciplina, Rival y Fecha son obligatorios.', 'error');
      return;
    }

    setSaving('save');
    const payload = {
      disciplina_id: form.disciplina_id,
      opponent_name: form.opponent_name.trim(),
      match_date: new Date(form.match_date).toISOString(),
      location: form.location,
      venue_name: form.venue_name.trim() || null,
      result: form.result.trim() || 'Pendiente',
    };

    if (editing) {
      const { error } = await supabase.from('partidos').update(payload).eq('id', editing);
      if (error) {
        toast('Error al guardar: ' + error.message, 'error');
        setSaving(null);
        return;
      }
    } else {
      const { error } = await supabase.from('partidos').insert(payload);
      if (error) {
        toast('Error al guardar: ' + error.message, 'error');
        setSaving(null);
        return;
      }
    }

    toast('Partido guardado con éxito.', 'success');
    await fetchData();
    setShowForm(false);
    setSaving(null);
  };

  const handleDelete = async (id: string) => {
    setSaving(`delete_${id}`);
    const { error } = await supabase.from('partidos').delete().eq('id', id);
    if (error) toast('Error al eliminar.', 'error');
    else toast('Partido eliminado.', 'success');
    await fetchData();
    setSaving(null);
    setConfirmDelete(null);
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
          <p className="admin-page-subtitle">Administrá los partidos jugados y por jugar</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          + Cargar Partido
        </button>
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
                <th>Fecha</th>
                <th>Disciplina</th>
                <th>Rival</th>
                <th>Lugar</th>
                <th>Resultado</th>
                <th style={{ width: 120 }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{formatMatchDate(m.match_date)}</strong>
                  </td>
                  <td>
                    <span
                      className="status-badge"
                      style={{ background: '#f1f5f9', color: '#475569' }}
                    >
                      {m.disciplina?.name}{' '}
                      {m.disciplina?.category ? `(${m.disciplina.category})` : ''}
                    </span>
                  </td>
                  <td>
                    <strong>{m.opponent_name}</strong>
                  </td>
                  <td>
                    <span className="admin-cell-muted">
                      {m.location === 'local' ? 'Local' : 'Visitante'}
                      {m.venue_name ? ` - ${m.venue_name}` : ''}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`status-badge status-badge--${m.result === 'Pendiente' ? 'pendiente' : 'aprobado'}`}
                    >
                      {m.result}
                    </span>
                  </td>
                  <td>
                    <div className="admin-action-btns">
                      <button className="btn-edit" onClick={() => openEdit(m)} aria-label="Editar">
                        <Edit size={16} />
                      </button>
                      <button
                        className="btn-reject"
                        onClick={() => setConfirmDelete(m.id)}
                        disabled={saving === `delete_${m.id}`}
                        aria-label="Eliminar"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {matches.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="admin-empty">
                      <div className="admin-empty-icon">
                        <Calendar size={40} />
                      </div>
                      <p className="admin-empty-text">No hay partidos registrados</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AdminModal
        isOpen={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Editar Partido' : 'Nuevo Partido'}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="admin-field">
            <label className="admin-label">Disciplina *</label>
            <select
              className="admin-input"
              value={form.disciplina_id}
              onChange={(e) => setForm((f) => ({ ...f, disciplina_id: e.target.value }))}
            >
              <option value="">— Seleccionar —</option>
              {disciplines.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} {d.category ? `(${d.category})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label className="admin-label">Rival *</label>
            <input
              className="admin-input"
              value={form.opponent_name}
              onChange={(e) => setForm((f) => ({ ...f, opponent_name: e.target.value }))}
              placeholder="Ej: Club Atlético Pilar"
            />
          </div>

          <div className="admin-field">
            <label className="admin-label">Fecha y Hora *</label>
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
                onChange={(e) =>
                  setForm((f) => ({ ...f, location: e.target.value as 'local' | 'visitante' }))
                }
              >
                <option value="local">Local</option>
                <option value="visitante">Visitante</option>
              </select>
            </div>
            <div className="admin-field">
              <label className="admin-label">Cancha / Estadio</label>
              <input
                className="admin-input"
                value={form.venue_name}
                onChange={(e) => setForm((f) => ({ ...f, venue_name: e.target.value }))}
                placeholder="Ej: Estadio CANV"
              />
            </div>
          </div>

          <div className="admin-field">
            <label className="admin-label">Resultado</label>
            <input
              className="admin-input"
              value={form.result}
              onChange={(e) => setForm((f) => ({ ...f, result: e.target.value }))}
              placeholder="Ej: 3-0, Pendiente, Suspendido"
            />
            <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
              Dejá "Pendiente" si aún no se jugó. Usá el formato Local-Visitante (ej. 2-1).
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
              disabled={
                saving === 'save' || !form.disciplina_id || !form.opponent_name || !form.match_date
              }
            >
              {saving === 'save' ? 'Guardando...' : editing ? 'Guardar Cambios' : 'Crear Partido'}
            </button>
          </div>
        </div>
      </AdminModal>
    </div>
  );
}
