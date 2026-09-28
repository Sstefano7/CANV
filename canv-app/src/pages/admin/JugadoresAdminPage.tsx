import { useEffect, useState, useCallback } from 'react';
import { db } from '../../lib/db';
import { logAdminError, getErrorMessage } from '../../lib/adminUtils';
import ImageUpload from '../../components/admin/ImageUpload';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { User, Edit } from '../../icons';
import './Admin.css';

interface Jugador {
  id: string;
  full_name: string;
  position: string;
  shirt_number?: number;
  birth_date?: string;
  nationality: string;
  photo_url?: string;
  bio?: string;
  is_captain: boolean;
  is_archived: boolean;
  disciplina_id: string;
  profile_id?: string;
  created_at: string;
  disciplinas?: { name: string; category: string };
}

interface Disciplina {
  id: string;
  name: string;
  category: string;
}

const POSITIONS_MASCULINO = [
  'Arquero',
  'Defensor',
  'Mediocampista',
  'Delantero',
  'Lateral Derecho',
  'Lateral Izquierdo',
  'Defensor Central',
  'Volante Central',
  'Volante por Derecha',
  'Volante por Izquierda',
  'Enganche',
  'Extremo',
  'Delantero Centro',
];

const POSITIONS_FEMENINO = [
  'Arquera',
  'Defensora',
  'Mediocampista',
  'Delantera',
  'Lateral Derecha',
  'Lateral Izquierda',
  'Defensora Central',
  'Volante Central',
  'Volante por Derecha',
  'Volante por Izquierda',
  'Enganche',
  'Extrema',
  'Delantera Centro',
];

const EMPTY_FORM = {
  full_name: '',
  position: '',
  shirt_number: '',
  birth_date: '',
  nationality: 'Argentina',
  photo_url: '',
  bio: '',
  disciplina_id: '',
  is_captain: false,
  profile_id: '',
};

export default function JugadoresAdminPage() {
  const [jugadores, setJugadores] = useState<Jugador[]>([]);
  const [disciplinas, setDisciplinas] = useState<Disciplina[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<typeof EMPTY_FORM>(EMPTY_FORM);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filtroDisciplina, setFiltroDisciplina] = useState('');
  const [profiles, setProfiles] = useState<{ id: string; full_name: string; email: string }[]>([]);
  const [disciplinePositions, setDisciplinePositions] = useState<string[]>([]);
  const { toast } = useToast();
  const [confirmArchive, setConfirmArchive] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [
      { data: jugs, error: jugsError },
      { data: discs, error: discsError },
      { data: profs, error: profsError },
    ] = await Promise.all([
      db
        .from('jugadores')
        .select('*, disciplinas(name, category)')
        .eq('is_archived', false)
        .order('full_name'),
      db
        .from('disciplinas')
        .select('id, name, category')
        .eq('is_active', true)
        .order('sort_order'),
      db
        .from('profiles')
        .select('id, full_name, email')
        .eq('account_status', 'aprobado')
        .order('full_name'),
    ]);
    logAdminError('cargar jugadores', jugsError);
    logAdminError('cargar disciplinas', discsError);
    logAdminError('cargar perfiles', profsError);
    if (jugs) setJugadores(jugs as unknown as Jugador[]);
    if (discs) setDisciplinas(discs as Disciplina[]);
    if (profs) setProfiles(profs);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setEditing(null);
    setShowForm(true);
  };

  const openEdit = (j: Jugador) => {
    setForm({
      full_name: j.full_name,
      position: j.position,
      shirt_number: j.shirt_number?.toString() ?? '',
      birth_date: j.birth_date ?? '',
      nationality: j.nationality ?? 'Argentina',
      photo_url: j.photo_url ?? '',
      bio: j.bio ?? '',
      disciplina_id: j.disciplina_id,
      is_captain: j.is_captain,
      profile_id: j.profile_id ?? '',
    });
    setEditing(j.id);
    setShowForm(true);
    db
      .from('disciplinas')
      .select('positions')
      .eq('id', j.disciplina_id)
      .single()
      .then(({ data, error }) => {
        logAdminError('cargar posiciones', error);
        setDisciplinePositions(data?.positions ? (data.positions as string[]) : []);
      });
  };

  const handleDisciplinaChange = async (disciplinaId: string) => {
    setForm((f) => ({ ...f, disciplina_id: disciplinaId, position: '' }));
    if (!disciplinaId) {
      setDisciplinePositions([]);
      return;
    }
    const { data, error } = await db
      .from('disciplinas')
      .select('positions')
      .eq('id', disciplinaId)
      .single();
    logAdminError('cargar posiciones', error);
    if (data?.positions) setDisciplinePositions(data.positions as string[]);
    else setDisciplinePositions([]);
  };

  const handleSave = async () => {
    if (!form.full_name.trim() || !form.disciplina_id) {
      toast('Nombre y disciplina son obligatorios.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        full_name: form.full_name.trim(),
        position: form.position || 'Jugador',
        shirt_number: form.shirt_number ? parseInt(form.shirt_number, 10) : null,
        birth_date: form.birth_date || null,
        nationality: form.nationality || 'Argentina',
        photo_url: form.photo_url || null,
        bio: form.bio || null,
        disciplina_id: form.disciplina_id,
        is_captain: Boolean(form.is_captain),
        profile_id: form.profile_id || null,
      };

      let res;
      if (editing) {
        res = await db.from('jugadores').update(payload).eq('id', editing);
      } else {
        res = await db.from('jugadores').insert(payload);
      }
      logAdminError('guardar jugador', res.error);

      if (res.error) {
        toast('Error al guardar jugador: ' + (res.error.message || res.error), 'error');
        return;
      }

      // Actualizar el rol del usuario a 'jugador' si se vinculó una cuenta
      if (form.profile_id) {
        const { error: roleError } = await db
          .from('profiles')
          .update({ role: 'jugador' })
          .eq('id', form.profile_id);
        logAdminError('actualizar rol a jugador', roleError);
      }

      toast(editing ? 'Jugador actualizado con éxito' : 'Jugador guardado con éxito', 'success');
      setShowForm(false);
      setEditing(null);
      await fetchData();
    } catch (err) {
      console.error('Error al guardar jugador:', err);
      toast('Error inesperado al guardar jugador: ' + getErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (id: string) => {
    const { error } = await db.from('jugadores').update({ is_archived: true }).eq('id', id);
    logAdminError('archivar jugador', error);
    if (error) toast('Error al archivar el jugador.', 'error');
    else toast('Jugador archivado. Ya no aparece en el roster público.', 'success');
    await fetchData();
    setConfirmArchive(null);
  };

  const filtered = jugadores.filter(
    (j) => !filtroDisciplina || j.disciplina_id === filtroDisciplina,
  );

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Gestión de Jugadores</h1>
          <p className="admin-page-subtitle">Administrá los planteles de fútbol</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          + Agregar jugador
        </button>
      </div>

      {/* Form modal */}
      <ConfirmDialog
        isOpen={confirmArchive !== null}
        title="Archivar jugador"
        message="¿Estás seguro? El jugador se ocultará del roster público. Podés volver a activarlo después."
        confirmLabel="Archivar"
        onConfirm={() => {
          if (confirmArchive) handleArchive(confirmArchive);
        }}
        onCancel={() => setConfirmArchive(null)}
      />

      {showForm && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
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
              maxWidth: '640px',
              padding: 'var(--space-6)',
              border: '1px solid var(--color-border, #e2e8f0)',
              boxShadow: 'var(--shadow-xl)',
            }}
          >
            <h2
              style={{
                fontWeight: 800,
                marginBottom: 'var(--space-5)',
                fontSize: 'var(--text-xl)',
              }}
            >
              {editing ? 'Editar jugador' : 'Nuevo jugador'}
            </h2>
            <div className="admin-form-row">
              <div>
                <label className="form-label">Usuario / Socio (Opcional) *</label>
                <select
                  className="admin-select"
                  value={form.profile_id}
                  onChange={(e) => {
                    const sel = profiles.find((p) => p.id === e.target.value);
                    setForm((f) => ({
                      ...f,
                      profile_id: e.target.value,
                      full_name: sel ? sel.full_name : f.full_name,
                    }));
                  }}
                >
                  <option value="">(Jugador sin cuenta / Escribir manual)</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.email})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Nombre para mostrar *</label>
                <input
                  className="admin-input"
                  value={form.full_name}
                  onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                  placeholder="Ej: Lionel Messi"
                />
              </div>
            </div>
            <div className="admin-form-row">
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">Disciplina *</label>
                <select
                  className="admin-select"
                  value={form.disciplina_id}
                  onChange={(e) => handleDisciplinaChange(e.target.value)}
                >
                  <option value="">Seleccioná...</option>
                  {disciplinas.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — {d.category}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="admin-form-row">
              <div>
                <label className="form-label">Posición</label>
                {(() => {
                  const selDisc = disciplinas.find((d) => d.id === form.disciplina_id);
                  const isFem =
                    selDisc?.name?.toLowerCase().includes('femenino') ||
                    selDisc?.category?.toLowerCase().includes('femenino');
                  const posList =
                    disciplinePositions.length > 0
                      ? disciplinePositions
                      : isFem
                        ? POSITIONS_FEMENINO
                        : POSITIONS_MASCULINO;
                  const isCustom = form.position && !posList.includes(form.position);

                  return (
                    <>
                      <select
                        className="admin-select"
                        value={isCustom ? '__otra__' : form.position}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__otra__') {
                            setForm((f) => ({ ...f, position: '' }));
                          } else {
                            setForm((f) => ({ ...f, position: val }));
                          }
                        }}
                      >
                        <option value="">Seleccioná posición...</option>
                        {posList.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                        <option value="__otra__">Otra (escribir manual)...</option>
                      </select>

                      {isCustom && (
                        <input
                          className="admin-input"
                          value={form.position}
                          onChange={(e) => setForm((f) => ({ ...f, position: e.target.value }))}
                          placeholder="Escribí la posición..."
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
                        {(isFem
                          ? ['Arquera', 'Defensora', 'Mediocampista', 'Delantera']
                          : ['Arquero', 'Defensor', 'Mediocampista', 'Delantero']
                        ).map((quickPos) => (
                          <button
                            key={quickPos}
                            type="button"
                            onClick={() => setForm((f) => ({ ...f, position: quickPos }))}
                            style={{
                              fontSize: '12px',
                              padding: '2px 8px',
                              borderRadius: 'var(--radius-full)',
                              border:
                                form.position === quickPos
                                  ? '1px solid var(--color-primary)'
                                  : '1px solid #cbd5e1',
                              background:
                                form.position === quickPos ? 'var(--color-primary)' : '#f8fafc',
                              color: form.position === quickPos ? '#fff' : '#334155',
                              cursor: 'pointer',
                              fontWeight: 600,
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {quickPos}
                          </button>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
              <div>
                <label className="form-label">Número de camiseta</label>
                <input
                  className="admin-input"
                  type="number"
                  value={form.shirt_number}
                  onChange={(e) => setForm((f) => ({ ...f, shirt_number: e.target.value }))}
                  min={1}
                  max={99}
                />
              </div>
            </div>
            <div className="admin-form-row">
              <div>
                <label className="form-label">Fecha de nacimiento</label>
                <input
                  className="admin-input"
                  type="date"
                  value={form.birth_date}
                  onChange={(e) => setForm((f) => ({ ...f, birth_date: e.target.value }))}
                />
              </div>
              <div>
                <ImageUpload
                  bucket="jugadores"
                  value={form.photo_url}
                  onChange={(url) => setForm((f) => ({ ...f, photo_url: url }))}
                  label="URL de foto"
                />
              </div>
            </div>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-2)',
                marginBottom: 'var(--space-4)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={form.is_captain}
                onChange={(e) => setForm((f) => ({ ...f, is_captain: e.target.checked }))}
              />
              <span style={{ fontWeight: 600 }}>Es capitán</span>
            </label>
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
        <div className="admin-filters">
          <select
            className="admin-select"
            style={{ width: 'auto' }}
            value={filtroDisciplina}
            onChange={(e) => setFiltroDisciplina(e.target.value)}
          >
            <option value="">Todas las disciplinas</option>
            {disciplinas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} — {d.category}
              </option>
            ))}
          </select>
          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
            {filtered.length} jugadores
          </span>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
            <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Jugador</th>
                  <th>Nº</th>
                  <th>Posición</th>
                  <th>Disciplina</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((j) => (
                  <tr key={j.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                        {j.photo_url ? (
                          <img
                            src={j.photo_url}
                            alt=""
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: '50%',
                              objectFit: 'cover',
                              flexShrink: 0,
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: '50%',
                              background: '#e2e8f0',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              color: '#64748b',
                            }}
                          >
                            <User size={18} />
                          </div>
                        )}
                        <div>
                          <div style={{ fontWeight: 700 }}>{j.full_name}</div>
                          {j.is_captain && (
                            <span
                              style={{
                                fontSize: '11px',
                                color: 'var(--color-primary)',
                                fontWeight: 700,
                              }}
                            >
                              Capitán (C)
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>{j.shirt_number ?? '—'}</td>
                    <td>{j.position || '—'}</td>
                    <td>
                      <span className="status-badge status-badge--aprobado">
                        {j.disciplinas?.name} — {j.disciplinas?.category}
                      </span>
                    </td>
                    <td>
                      <div className="admin-action-btns">
                        <button className="btn-edit" onClick={() => openEdit(j)}>
                          <Edit size={16} />
                        </button>
                        <button className="btn-delete" onClick={() => setConfirmArchive(j.id)}>
                          Archivar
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
