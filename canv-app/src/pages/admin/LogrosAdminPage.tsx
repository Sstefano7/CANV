import { useEffect, useState, useCallback } from 'react';
import { db } from '../../lib/db';
import { logAdminError } from '../../lib/adminUtils';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { Edit, Trash2 } from '../../icons';
import './Admin.css';

interface Logro {
  id: string;
  title: string;
  competition: string;
  year: number;
  notes?: string;
  disciplina_id?: string;
  created_at: string;
  disciplinas?: { name: string };
}

interface Disciplina {
  id: string;
  name: string;
  category: string;
}

const EMPTY = {
  title: '',
  competition: '',
  year: new Date().getFullYear(),
  notes: '',
  disciplina_id: '',
};

export default function LogrosAdminPage() {
  const { toast } = useToast();
  const [logros, setLogros] = useState<Logro[]>([]);
  const [disciplinas, setDisciplinas] = useState<Disciplina[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<typeof EMPTY>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [{ data: l, error: lError }, { data: d, error: dError }] = await Promise.all([
      db.from('palmares').select('*, disciplinas(name)').order('year', { ascending: false }),
      db.from('disciplinas').select('id, name, category').order('sort_order'),
    ]);
    logAdminError('cargar logros', lError);
    logAdminError('cargar disciplinas', dError);
    if (l) setLogros(l as unknown as Logro[]);
    if (d) setDisciplinas(d as Disciplina[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSave = async () => {
    if (!form.title.trim()) {
      toast('El título es obligatorio.', 'error');
      return;
    }
    setSaving(true);
    const payload = {
      title: form.title,
      competition: form.competition,
      year: form.year,
      notes: form.notes || null,
      disciplina_id: form.disciplina_id || null,
    };
    let error;
    if (editing) {
      ({ error } = await db.from('palmares').update(payload).eq('id', editing));
    } else {
      ({ error } = await db.from('palmares').insert(payload));
    }
    logAdminError('guardar logro', error);
    if (error) toast('Error al guardar el logro.', 'error');
    else toast(editing ? 'Logro actualizado.' : 'Logro creado.', 'success');
    setShowForm(false);
    setEditing(null);
    setSaving(false);
    setForm(EMPTY);
    await fetchData();
  };

  const handleDelete = async (id: string) => {
    const { error } = await db.from('palmares').delete().eq('id', id);
    logAdminError('eliminar logro', error);
    if (error) toast('Error al eliminar el logro.', 'error');
    else toast('Logro eliminado.', 'success');
    await fetchData();
    setConfirmDelete(null);
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Logros y Títulos</h1>
          <p className="admin-page-subtitle">Administrá los títulos y logros del club</p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => {
            setForm(EMPTY);
            setEditing(null);
            setShowForm(true);
          }}
        >
          + Agregar logro
        </button>
      </div>

      <ConfirmDialog
        isOpen={confirmDelete !== null}
        title="Eliminar logro"
        message="¿Estás seguro? Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (confirmDelete) handleDelete(confirmDelete);
        }}
        onCancel={() => setConfirmDelete(null)}
      />

      {showForm && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            zIndex: 300,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 'var(--space-6)',
          }}
        >
          <div
            style={{
              background: 'var(--color-surface, #ffffff)',
              color: 'var(--color-text-primary, #0f172a)',
              borderRadius: 'var(--radius-xl)',
              width: '100%',
              maxWidth: '540px',
              padding: 'var(--space-6)',
              border: '1px solid var(--color-border, #e2e8f0)',
              boxShadow: 'var(--shadow-xl)',
            }}
          >
            <h2 style={{ fontWeight: 800, marginBottom: 'var(--space-5)' }}>
              {editing ? 'Editar logro' : 'Nuevo logro'}
            </h2>
            <div className="admin-form-row">
              <div>
                <label className="form-label">Título *</label>
                <input
                  className="admin-input"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Campeón Provincial..."
                />
              </div>
              <div>
                <label className="form-label">Año</label>
                <input
                  className="admin-input"
                  type="number"
                  value={form.year}
                  onChange={(e) => setForm((f) => ({ ...f, year: Number(e.target.value) }))}
                  min={1900}
                  max={2100}
                />
              </div>
            </div>
            <div className="admin-form-row">
              <div>
                <label className="form-label">Competencia</label>
                <input
                  className="admin-input"
                  value={form.competition}
                  onChange={(e) => setForm((f) => ({ ...f, competition: e.target.value }))}
                  placeholder="Torneo Clausura, Copa ERF..."
                />
              </div>
              <div>
                <label className="form-label">Disciplina</label>
                <select
                  className="admin-select"
                  value={form.disciplina_id}
                  onChange={(e) => setForm((f) => ({ ...f, disciplina_id: e.target.value }))}
                >
                  <option value="">General / Club</option>
                  {disciplinas.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — {d.category}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <label className="form-label">Notas</label>
              <input
                className="admin-input"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Detalles adicionales..."
              />
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? (
                  <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                ) : (
                  'Guardar'
                )}
              </button>
              <button className="btn btn-outline" onClick={() => setShowForm(false)}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="admin-card">
        {loading ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
            <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Logro / Título</th>
                  <th>Año</th>
                  <th>Competencia</th>
                  <th>Disciplina</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {logros.map((l) => (
                  <tr key={l.id}>
                    <td style={{ fontWeight: 700 }}>{l.title}</td>
                    <td style={{ fontWeight: 800, color: 'var(--color-primary)' }}>{l.year}</td>
                    <td>{l.competition}</td>
                    <td>{l.disciplinas?.name ?? '—'}</td>
                    <td>
                      <div className="admin-action-btns">
                        <button
                          className="btn-edit"
                          onClick={() => {
                            setForm({
                              title: l.title,
                              competition: l.competition,
                              year: l.year,
                              notes: l.notes ?? '',
                              disciplina_id: l.disciplina_id ?? '',
                            });
                            setEditing(l.id);
                            setShowForm(true);
                          }}
                        >
                          <Edit size={16} />
                        </button>
                        <button className="btn-delete" onClick={() => setConfirmDelete(l.id)}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
