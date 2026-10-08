import { useState, useEffect, useCallback } from 'react';
import { db } from '../../lib/db';
import { logAdminError, getErrorMessage } from '../../lib/adminUtils';
import ImageUpload from '../../components/admin/ImageUpload';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { useToast } from '../../components/admin/AdminToast';
import { Users, Edit, Trash2 } from '../../icons';

interface Disciplina {
  id: string;
  name: string;
  category: string;
}

interface StaffMember {
  id: string;
  disciplina_id: string;
  full_name: string;
  role: string;
  photo_url?: string | null;
  bio?: string | null;
  is_archived: boolean;
  created_at?: string;
  disciplinas?: Disciplina;
}

const PREDEFINED_ROLES = [
  'Director Técnico (DT)',
  'Directora Técnica (DT)',
  'Ayudante de Campo (AC)',
  'Preparador Físico (PF)',
  'Entrenador de Arqueros',
  'Médico / Kinesiólogo',
  'Kinesióloga',
  'Utilero / Indumentaria',
  'Coordinador de Fútbol',
];

const EMPTY_FORM = {
  full_name: '',
  role: 'Director Técnico (DT)',
  disciplina_id: '',
  photo_url: '',
  bio: '',
};

export default function CuerpoTecnicoAdminPage() {
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [disciplinas, setDisciplinas] = useState<Disciplina[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filtroDisciplina, setFiltroDisciplina] = useState('');
  const [search, setSearch] = useState('');
  const [confirmArchive, setConfirmArchive] = useState<{ id: string; current: boolean } | null>(
    null,
  );
  const { toast } = useToast();

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [{ data: sData, error: sErr }, { data: dData, error: dErr }] = await Promise.all([
      db
        .from('cuerpo_tecnico')
        .select('*, disciplinas(id, name, category)')
        .order('created_at', { ascending: false }),
      db.from('disciplinas').select('id, name, category').eq('is_active', true).order('sort_order'),
    ]);

    logAdminError('cargar cuerpo técnico', sErr);
    logAdminError('cargar disciplinas', dErr);

    if (sData) setStaffList(sData as StaffMember[]);
    if (dData) setDisciplinas(dData as Disciplina[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      disciplina_id: disciplinas[0]?.id || '',
    });
    setShowForm(true);
  };

  const openEdit = (member: StaffMember) => {
    setEditing(member.id);
    setForm({
      full_name: member.full_name,
      role: member.role,
      disciplina_id: member.disciplina_id,
      photo_url: member.photo_url || '',
      bio: member.bio || '',
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.full_name.trim() || !form.disciplina_id || !form.role.trim()) {
      toast('Nombre, disciplina y rol son obligatorios.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        full_name: form.full_name.trim(),
        role: form.role.trim(),
        disciplina_id: form.disciplina_id,
        photo_url: form.photo_url || null,
        bio: form.bio || null,
      };

      let res;
      if (editing) {
        res = await db.from('cuerpo_tecnico').update(payload).eq('id', editing);
      } else {
        res = await db.from('cuerpo_tecnico').insert(payload);
      }
      logAdminError('guardar cuerpo técnico', res.error);

      if (res.error) {
        toast('Error al guardar: ' + (res.error.message || res.error), 'error');
        return;
      }

      toast(
        editing ? 'Integrante actualizado con éxito' : 'Integrante agregado con éxito',
        'success',
      );
      setShowForm(false);
      setEditing(null);
      await fetchData();
    } catch (err) {
      console.error('Error al guardar cuerpo técnico:', err);
      toast('Error inesperado al guardar: ' + getErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (id: string, current: boolean) => {
    try {
      const { error } = await db
        .from('cuerpo_tecnico')
        .update({ is_archived: !current })
        .eq('id', id);
      logAdminError('archivar cuerpo técnico', error);

      if (error) {
        toast('Error al cambiar estado.', 'error');
      } else {
        toast(
          current ? 'Integrante reactivado.' : 'Integrante archivado del plantel público.',
          'success',
        );
        await fetchData();
      }
    } finally {
      setConfirmArchive(null);
    }
  };

  const filtered = staffList.filter((s) => {
    if (filtroDisciplina && s.disciplina_id !== filtroDisciplina) return false;
    if (search) {
      const q = search.toLowerCase();
      const matchName = s.full_name.toLowerCase().includes(q);
      const matchRole = s.role.toLowerCase().includes(q);
      return matchName || matchRole;
    }
    return true;
  });

  const isCustomRole = form.role && !PREDEFINED_ROLES.includes(form.role);

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Cuerpo Técnico y DT</h1>
          <p className="admin-page-subtitle">
            Administrá los Directores Técnicos, preparadores físicos y cuerpo médico de cada
            categoría
          </p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          + Agregar integrante
        </button>
      </div>

      {/* Filtros */}
      <div
        className="admin-filters-bar"
        style={{
          display: 'flex',
          gap: 'var(--space-3)',
          flexWrap: 'wrap',
          marginBottom: 'var(--space-4)',
        }}
      >
        <input
          className="admin-input"
          placeholder="Buscar por nombre o rol..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ maxWidth: 300 }}
        />
        <select
          className="admin-select"
          value={filtroDisciplina}
          onChange={(e) => setFiltroDisciplina(e.target.value)}
          style={{ maxWidth: 260 }}
        >
          <option value="">Todas las divisiones / categorías</option>
          {disciplinas.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} — {d.category}
            </option>
          ))}
        </select>
      </div>

      {/* Modal Form */}
      {showForm && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.6)',
            zIndex: 300,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            padding: 'var(--space-6)',
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              background: 'var(--color-surface, #ffffff)',
              color: 'var(--color-text-primary, #0f172a)',
              borderRadius: 'var(--radius-xl)',
              width: '100%',
              maxWidth: '620px',
              padding: 'var(--space-6)',
              boxShadow: 'var(--shadow-xl)',
              border: '1px solid var(--color-border, #e2e8f0)',
            }}
          >
            <h2
              style={{
                fontWeight: 800,
                marginBottom: 'var(--space-5)',
                fontSize: 'var(--text-xl)',
              }}
            >
              {editing
                ? 'Editar integrante del cuerpo técnico'
                : 'Nuevo integrante del cuerpo técnico'}
            </h2>

            <div className="admin-form-row">
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">Nombre y Apellido *</label>
                <input
                  className="admin-input"
                  value={form.full_name}
                  onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                  placeholder="Ej: Marcelo Gallardo / Andrea Ojeda"
                  autoFocus
                />
              </div>
            </div>

            <div className="admin-form-row">
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">División / Plantel *</label>
                <select
                  className="admin-select"
                  value={form.disciplina_id}
                  onChange={(e) => setForm((f) => ({ ...f, disciplina_id: e.target.value }))}
                >
                  <option value="">Seleccioná división...</option>
                  {disciplinas.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — {d.category}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="admin-form-row">
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">Rol / Cargo *</label>
                <select
                  className="admin-select"
                  value={isCustomRole ? '__otro__' : form.role}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__otro__') {
                      setForm((f) => ({ ...f, role: '' }));
                    } else {
                      setForm((f) => ({ ...f, role: val }));
                    }
                  }}
                >
                  <option value="">Seleccioná rol...</option>
                  {PREDEFINED_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                  <option value="__otro__">Otro (escribir personalizado)...</option>
                </select>

                {isCustomRole && (
                  <input
                    className="admin-input"
                    value={form.role}
                    onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                    placeholder="Escribí el cargo (Ej: Analista de Videos, Asistente)..."
                    style={{ marginTop: 'var(--space-2)' }}
                    autoFocus
                  />
                )}

                {/* Accesos rápidos con un click */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '6px',
                    marginTop: 'var(--space-2)',
                  }}
                >
                  {[
                    'Director Técnico (DT)',
                    'Directora Técnica (DT)',
                    'Ayudante de Campo (AC)',
                    'Preparador Físico (PF)',
                  ].map((quickRole) => (
                    <button
                      key={quickRole}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, role: quickRole }))}
                      style={{
                        fontSize: '12px',
                        padding: '3px 8px',
                        borderRadius: 'var(--radius-full)',
                        border:
                          form.role === quickRole
                            ? '1px solid var(--color-primary)'
                            : '1px solid #cbd5e1',
                        background: form.role === quickRole ? 'var(--color-primary)' : '#f8fafc',
                        color: form.role === quickRole ? '#fff' : '#334155',
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      {quickRole}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="admin-form-row">
              <div style={{ gridColumn: '1 / -1' }}>
                <ImageUpload
                  bucket="cuerpo_tecnico"
                  value={form.photo_url}
                  onChange={(url) => setForm((f) => ({ ...f, photo_url: url }))}
                  label="Foto oficial del integrante"
                />
              </div>
            </div>

            <div className="admin-form-row">
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">Biografía o Trayectoria (Opcional)</label>
                <textarea
                  className="admin-input"
                  rows={3}
                  value={form.bio}
                  onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
                  placeholder="Detalles de su carrera, experiencia previa o notas institucionales..."
                />
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                gap: 'var(--space-3)',
                justifyContent: 'flex-end',
                marginTop: 'var(--space-6)',
              }}
            >
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
                disabled={saving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? 'Guardando...' : editing ? 'Actualizar' : 'Guardar integrante'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Archive Dialog */}
      <ConfirmDialog
        isOpen={confirmArchive !== null}
        title={confirmArchive?.current ? 'Reactivar integrante' : 'Archivar integrante'}
        message={
          confirmArchive?.current
            ? '¿Deseás reactivar a este integrante para que vuelva a mostrarse en la página pública del plantel?'
            : '¿Deseás archivar a este integrante? Ya no se mostrará en el plantel público, pero podrás restaurarlo cuando quieras.'
        }
        confirmLabel={confirmArchive?.current ? 'Reactivar' : 'Archivar'}
        onConfirm={() => {
          if (confirmArchive) handleToggleArchive(confirmArchive.id, confirmArchive.current);
        }}
        onCancel={() => setConfirmArchive(null)}
      />

      {/* Table */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
          <div className="spinner" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="admin-card" style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
          <Users
            size={48}
            style={{ color: 'var(--color-text-muted)', margin: '0 auto var(--space-3)' }}
          />
          <h3 style={{ fontWeight: 700, marginBottom: 'var(--space-2)' }}>
            No hay integrantes registrados
          </h3>
          <p style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-4)' }}>
            Comenzá agregando al Director Técnico (DT) y al cuerpo técnico de cada división.
          </p>
          <button className="btn btn-primary" onClick={openCreate}>
            + Agregar primer DT / Integrante
          </button>
        </div>
      ) : (
        <div className="admin-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Foto</th>
                  <th>Nombre</th>
                  <th>Rol / Cargo</th>
                  <th>División</th>
                  <th>Estado</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id} style={{ opacity: item.is_archived ? 0.6 : 1 }}>
                    <td style={{ width: 60 }}>
                      {item.photo_url ? (
                        <img
                          src={item.photo_url}
                          alt={item.full_name}
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 'var(--radius-full)',
                            objectFit: 'cover',
                            border: '2px solid var(--color-border)',
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 'var(--radius-full)',
                            background: 'var(--color-primary-light, #fee2e2)',
                            color: 'var(--color-primary, #b21a22)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: '16px',
                          }}
                        >
                          {item.full_name.charAt(0)}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 700 }}>{item.full_name}</div>
                      {item.bio && (
                        <div
                          style={{
                            fontSize: '12px',
                            color: 'var(--color-text-muted)',
                            maxWidth: 280,
                            textOverflow: 'ellipsis',
                            overflow: 'hidden',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.bio}
                        </div>
                      )}
                    </td>
                    <td>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '4px 10px',
                          borderRadius: 'var(--radius-full)',
                          fontSize: '12px',
                          fontWeight: 700,
                          background:
                            item.role.includes('Técnico') || item.role.includes('DT')
                              ? 'rgba(178, 26, 34, 0.1)'
                              : '#f1f5f9',
                          color:
                            item.role.includes('Técnico') || item.role.includes('DT')
                              ? 'var(--color-primary)'
                              : '#475569',
                        }}
                      >
                        {item.role}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600 }}>
                        {item.disciplinas?.name} — {item.disciplinas?.category}
                      </span>
                    </td>
                    <td>
                      {item.is_archived ? (
                        <span className="status-badge status-badge--rechazado">Archivado</span>
                      ) : (
                        <span className="status-badge status-badge--aprobado">Activo</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 'var(--space-2)' }}>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => openEdit(item)}
                          title="Editar integrante"
                        >
                          <Edit size={16} />
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            setConfirmArchive({ id: item.id, current: item.is_archived })
                          }
                          title={
                            item.is_archived
                              ? 'Reactivar en plantel público'
                              : 'Archivar del plantel'
                          }
                        >
                          <Trash2
                            size={16}
                            style={{ color: item.is_archived ? 'var(--color-success)' : 'inherit' }}
                          />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
