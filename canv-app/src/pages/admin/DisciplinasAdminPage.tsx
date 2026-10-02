import { useEffect, useState, useCallback } from 'react';
import { db } from '../../lib/db';
import { useAuth } from '../../context/AuthContext';
import { logAdminError } from '../../lib/adminUtils';
import { logAuditEvent } from '../../lib/auditService';
import AdminModal from '../../components/admin/AdminModal';
import ImageUpload from '../../components/admin/ImageUpload';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { Edit, Award } from '../../icons';
import './Admin.css';

interface DisciplinaRow {
  id: string;
  name: string;
  category: string;
  icon_url?: string;
  is_active: boolean;
  sort_order: number;
  schedules?: string;
  monto_mensual: number;
  positions?: string[];
  created_at: string;
}

const PREDEFINED_POSITIONS: Record<string, string[]> = {
  Fútbol: ['Arquero', 'Defensor', 'Mediocampista', 'Delantero'],
  Básquet: ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'],
  Vóley: ['Armador', 'Central', 'Opuesto', 'Líbero', 'Receptora'],
  Handball: ['Arquero', 'Extremo', 'Central', 'Pívot', 'Lateral'],
  'Hockey sobre césped': ['Arquero', 'Defensor', 'Mediocampista', 'Delantero'],
  Patín: ['Artístico', 'Libre', 'Parejas'],
};

const COMMON_SPORTS = Object.keys(PREDEFINED_POSITIONS);

const EMPTY_FORM = {
  name: '',
  category: '',
  icon_url: '',
  schedules: '',
  monto_mensual: 15000,
  sort_order: 0,
  positions: '',
};

export default function DisciplinasAdminPage() {
  const { user } = useAuth();
  const [disciplinas, setDisciplinas] = useState<DisciplinaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [filterActive, setFilterActive] = useState<'todas' | 'activas' | 'inactivas'>('activas');
  const [selectedSport, setSelectedSport] = useState('');
  const { toast } = useToast();
  const [confirmToggle, setConfirmToggle] = useState<{ id: string; current: boolean } | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const { data, error } = await db.from('disciplinas').select('*').order('sort_order');
    logAdminError('cargar disciplinas', error);
    if (data) setDisciplinas(data as DisciplinaRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const predefined = PREDEFINED_POSITIONS[form.name];
    if (!predefined || editing) return;

    const current = form.positions
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (current.length === 0) {
      setForm((f) => ({ ...f, positions: predefined.join(', ') }));
      return;
    }

    const matchesPredefined =
      predefined.length === current.length && predefined.every((p) => current.includes(p));
    if (!matchesPredefined) return;

    setForm((f) => ({ ...f, positions: predefined.join(', ') }));
  }, [form.name, form.positions, editing]);

  const handleSportSelect = (sport: string) => {
    if (!sport) return;
    setSelectedSport(sport);
    const predefined = PREDEFINED_POSITIONS[sport];
    setForm((f) => ({
      ...f,
      name: sport,
      positions: predefined?.join(', ') ?? '',
    }));
  };

  const openCreate = () => {
    const maxOrder = disciplinas.reduce((max, d) => Math.max(max, d.sort_order), 0);
    setForm({
      name: '',
      category: '',
      icon_url: '',
      schedules: '',
      monto_mensual: 15000,
      sort_order: maxOrder + 1,
      positions: '',
    });
    setSelectedSport('');
    setEditing(null);
    setShowForm(true);
  };

  const openEdit = (d: DisciplinaRow) => {
    setForm({
      name: d.name,
      category: d.category,
      icon_url: d.icon_url ?? '',
      schedules: d.schedules ?? '',
      monto_mensual: d.monto_mensual,
      sort_order: d.sort_order,
      positions: (d.positions ?? []).join(', '),
    });
    setSelectedSport(COMMON_SPORTS.includes(d.name) ? d.name : '');
    setEditing(d.id);
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast('El nombre de la disciplina es obligatorio.', 'error');
      return;
    }
    setSaving('save');
    const payload = {
      name: form.name.trim(),
      category: form.category.trim() || 'General',
      icon_url: form.icon_url.trim() || null,
      schedules: form.schedules.trim() || null,
      monto_mensual: form.monto_mensual,
      sort_order: form.sort_order,
      positions: form.positions
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean),
    };

    if (editing) {
      const { error } = await db.from('disciplinas').update(payload).eq('id', editing);
      logAdminError('actualizar disciplina', error);
      if (error) {
        toast('Error al guardar: ' + error.message, 'error');
        setSaving(null);
        return;
      }
    } else {
      const { error } = await db.from('disciplinas').insert({ ...payload, is_active: true });
      logAdminError('crear disciplina', error);
      if (error) {
        toast('Error al guardar: ' + error.message, 'error');
        setSaving(null);
        return;
      }
    }
    toast('Disciplina guardada con éxito.', 'success');
    logAuditEvent({
      action: editing ? 'EDITAR_DISCIPLINA' : 'CREAR_DISCIPLINA',
      entity: 'disciplinas',
      entity_id: editing || null,
      details: {
        nombre: payload.name,
        categoria: payload.category,
        monto_mensual: payload.monto_mensual,
      },
      user,
    });
    await fetchData();
    setShowForm(false);
    setSaving(null);
  };

  const handleToggle = async (id: string, current: boolean) => {
    setSaving(`toggle_${id}`);
    const disc = disciplinas.find((d) => d.id === id);
    const { error } = await db
      .from('disciplinas')
      .update({ is_active: !current })
      .eq('id', id);
    logAdminError('toggle disciplina', error);
    if (error) {
      toast('Error al cambiar el estado.', 'error');
    } else {
      toast(`Disciplina ${!current ? 'activada' : 'desactivada'}.`, 'success');
      logAuditEvent({
        action: !current ? 'ACTIVAR_DISCIPLINA' : 'DESACTIVAR_DISCIPLINA',
        entity: 'disciplinas',
        entity_id: id,
        details: {
          nombre: disc?.name || id,
          nuevo_estado: !current ? 'activo' : 'inactivo',
        },
        user,
      });
    }
    await fetchData();
    setSaving(null);
    setConfirmToggle(null);
  };

  const handleReorder = async (id: string, direction: 'up' | 'down') => {
    const idx = disciplinas.findIndex((d) => d.id === id);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= disciplinas.length) return;

    const current = disciplinas[idx];
    const swap = disciplinas[swapIdx];
    const tmp = current.sort_order;

    setSaving(`reorder_${id}`);
    await Promise.all([
      db.from('disciplinas').update({ sort_order: swap.sort_order }).eq('id', current.id),
      db.from('disciplinas').update({ sort_order: tmp }).eq('id', swap.id),
    ]);
    await fetchData();
    setSaving(null);
  };

  const filtered = disciplinas.filter((d) => {
    if (filterActive === 'activas' && !d.is_active) return false;
    if (filterActive === 'inactivas' && d.is_active) return false;
    if (search) {
      const q = search.toLowerCase();
      return d.name.toLowerCase().includes(q) || d.category.toLowerCase().includes(q);
    }
    return true;
  });

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
        <div className="admin-spinner" />
        <p className="admin-loading-text">Cargando disciplinas...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Disciplinas</h1>
          <p className="admin-page-subtitle">Administrá los deportes y categorías del club</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          + Nueva Disciplina
        </button>
      </div>

      <ConfirmDialog
        isOpen={confirmToggle !== null}
        title={confirmToggle?.current ? 'Desactivar Disciplina' : 'Activar Disciplina'}
        message={`¿Estás seguro de ${confirmToggle?.current ? 'desactivar' : 'activar'} esta disciplina?`}
        confirmLabel={confirmToggle?.current ? 'Desactivar' : 'Activar'}
        onConfirm={() => {
          if (confirmToggle) handleToggle(confirmToggle.id, confirmToggle.current);
        }}
        onCancel={() => setConfirmToggle(null)}
      />

      <div className="admin-card">
        <div className="admin-filters">
          {(['activas', 'inactivas', 'todas'] as const).map((opt) => (
            <button
              key={opt}
              className={`btn btn-sm ${filterActive === opt ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setFilterActive(opt)}
            >
              {opt === 'activas' ? 'Activas' : opt === 'inactivas' ? 'Inactivas' : 'Todas'}
            </button>
          ))}
          <input
            className="admin-input"
            style={{ flex: 1, minWidth: '200px' }}
            placeholder="Buscar por nombre o categoría..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>#</th>
                <th>Disciplina</th>
                <th>Categoría</th>
                <th>Horarios</th>
                <th>Monto</th>
                <th>Posiciones</th>
                <th>Estado</th>
                <th style={{ width: 180 }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((d, i) => (
                <tr key={d.id} style={{ opacity: d.is_active ? 1 : 0.6 }}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button
                        className="btn-outline"
                        style={{ padding: '0 4px', fontSize: '12px' }}
                        disabled={i === 0 || saving?.startsWith('reorder')}
                        onClick={() => handleReorder(d.id, 'up')}
                        title="Subir"
                      >
                        ▲
                      </button>
                      <span style={{ fontWeight: 600 }}>{d.sort_order}</span>
                      <button
                        className="btn-outline"
                        style={{ padding: '0 4px', fontSize: '12px' }}
                        disabled={i === filtered.length - 1 || saving?.startsWith('reorder')}
                        onClick={() => handleReorder(d.id, 'down')}
                        title="Bajar"
                      >
                        ▼
                      </button>
                    </div>
                  </td>
                  <td>
                    <strong>{d.name}</strong>
                  </td>
                  <td>
                    <span
                      className="status-badge"
                      style={{ background: '#f1f5f9', color: '#475569' }}
                    >
                      {d.category}
                    </span>
                  </td>
                  <td style={{ color: '#64748b' }}>{d.schedules ?? '—'}</td>
                  <td>${d.monto_mensual?.toLocaleString()}</td>
                  <td style={{ color: '#64748b', fontSize: '13px' }}>
                    {(d.positions ?? []).slice(0, 3).join(', ')}
                    {(d.positions ?? []).length > 3 ? '...' : ''}
                  </td>
                  <td>
                    <span
                      className={`status-badge status-badge--${d.is_active ? 'aprobado' : 'rechazado'}`}
                    >
                      {d.is_active ? 'Activa' : 'Inactiva'}
                    </span>
                  </td>
                  <td>
                    <div className="admin-action-btns">
                      <button className="btn-edit" onClick={() => openEdit(d)} aria-label="Editar">
                        <Edit size={16} />
                      </button>
                      <button
                        className={d.is_active ? 'btn-reject' : 'btn-approve'}
                        onClick={() => setConfirmToggle({ id: d.id, current: d.is_active })}
                        disabled={saving === `toggle_${d.id}`}
                      >
                        {d.is_active ? 'Desactivar' : 'Activar'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="admin-empty">
                      <div className="admin-empty-icon">
                        <Award size={40} />
                      </div>
                      <p className="admin-empty-text">No se encontraron disciplinas</p>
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
        title={editing ? 'Editar Disciplina' : 'Nueva Disciplina'}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="admin-field">
            <label className="admin-label">Deporte</label>
            <select
              className="admin-input"
              value={selectedSport}
              onChange={(e) => {
                const v = e.target.value;
                setSelectedSport(v);
                if (v && v !== '__otro__') handleSportSelect(v);
              }}
            >
              <option value="">— Seleccionar deporte —</option>
              {COMMON_SPORTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              <option value="__otro__">Otro (escribir manualmente)</option>
            </select>
          </div>
          <div className="admin-field">
            <label className="admin-label">Nombre *</label>
            <input
              className="admin-input"
              value={form.name}
              onChange={(e) => {
                const v = e.target.value;
                setForm((f) => ({ ...f, name: v }));
                const match = COMMON_SPORTS.find((s) => s.toLowerCase() === v.toLowerCase());
                setSelectedSport(match ?? '');
              }}
              placeholder="Ej: Vóley"
            />
          </div>
          <div className="admin-field">
            <label className="admin-label">Categoría</label>
            <input
              className="admin-input"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              placeholder="Ej: Primera Masculino"
            />
          </div>
          <div className="admin-field">
            <label className="admin-label">Horarios</label>
            <input
              className="admin-input"
              value={form.schedules}
              onChange={(e) => setForm((f) => ({ ...f, schedules: e.target.value }))}
              placeholder="Ej: Mar y Jue 20:00hs"
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
            <div className="admin-field">
              <label className="admin-label">Monto Mensual ($)</label>
              <input
                className="admin-input"
                type="number"
                value={form.monto_mensual}
                onChange={(e) => setForm((f) => ({ ...f, monto_mensual: Number(e.target.value) }))}
              />
            </div>
            <div className="admin-field">
              <label className="admin-label">Orden</label>
              <input
                className="admin-input"
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm((f) => ({ ...f, sort_order: Number(e.target.value) }))}
              />
            </div>
          </div>
          <div className="admin-field">
            <label className="admin-label">Posiciones</label>
            {PREDEFINED_POSITIONS[form.name] ? (
              <>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginBottom: 'var(--space-2)',
                  }}
                >
                  {PREDEFINED_POSITIONS[form.name].map((pos) => {
                    const selected = form.positions
                      .split(',')
                      .map((p) => p.trim())
                      .includes(pos);
                    return (
                      <button
                        key={pos}
                        type="button"
                        className={`admin-chip ${selected ? 'selected' : ''}`}
                        onClick={() => {
                          const current = form.positions
                            .split(',')
                            .map((p) => p.trim())
                            .filter(Boolean);
                          const next = selected
                            ? current.filter((p) => p !== pos)
                            : [...current, pos];
                          setForm((f) => ({ ...f, positions: next.join(', ') }));
                        }}
                      >
                        {pos}
                      </button>
                    );
                  })}
                </div>
                {form.positions
                  .split(',')
                  .map((p) => p.trim())
                  .filter(Boolean)
                  .filter((p) => !PREDEFINED_POSITIONS[form.name].includes(p)).length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 6,
                      marginBottom: 'var(--space-2)',
                    }}
                  >
                    {form.positions
                      .split(',')
                      .map((p) => p.trim())
                      .filter(Boolean)
                      .filter((p) => !PREDEFINED_POSITIONS[form.name].includes(p))
                      .map((pos) => (
                        <span key={pos} className="admin-badge" style={{ fontSize: '0.85em' }}>
                          {pos}
                          <button
                            type="button"
                            className="admin-chip-remove"
                            onClick={() => {
                              const current = form.positions
                                .split(',')
                                .map((p) => p.trim())
                                .filter(Boolean);
                              setForm((f) => ({
                                ...f,
                                positions: current.filter((p) => p !== pos).join(', '),
                              }));
                            }}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                  </div>
                )}
              </>
            ) : (
              <input
                className="admin-input"
                value={form.positions}
                onChange={(e) => {
                  setForm((f) => ({ ...f, positions: e.target.value }));
                }}
                placeholder="Armador, Central, Opuesto, Libero..."
                title="Separar posiciones con coma"
              />
            )}
          </div>
          <ImageUpload
            bucket="disciplinas"
            value={form.icon_url}
            onChange={(url) => setForm((f) => ({ ...f, icon_url: url }))}
            label="Icono"
          />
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
              disabled={saving === 'save' || !form.name.trim()}
              title={!form.name.trim() ? 'Completá el nombre de la disciplina' : 'Guardar'}
            >
              {saving === 'save'
                ? 'Guardando...'
                : editing
                  ? 'Guardar Cambios'
                  : 'Crear Disciplina'}
            </button>
          </div>
        </div>
      </AdminModal>
    </div>
  );
}
