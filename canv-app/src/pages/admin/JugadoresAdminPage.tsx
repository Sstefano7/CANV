import { useEffect, useState, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { isSameCategory } from '../../lib/tournamentService';
import { db } from '../../lib/db';
import { logAdminError, getErrorMessage } from '../../lib/adminUtils';
import ImageUpload from '../../components/admin/ImageUpload';
import AdminModal from '../../components/admin/AdminModal';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { User, Edit } from '../../icons';
import {
  fifaAttributesForPosition,
  hasCompleteFifaStats,
  type PlayerFifaStats,
} from '../../lib/playerFifaCard';
import './Admin.css';

interface Jugador {
  id: string;
  full_name: string;
  position: string;
  shirt_number?: number;
  birth_date?: string;
  nationality: string;
  photo_url?: string;
  celebration_photo_url?: string;
  fifa_stats?: PlayerFifaStats | null;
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

type PlayerForm = {
  full_name: string;
  position: string;
  shirt_number: string;
  birth_date: string;
  nationality: string;
  photo_url: string;
  celebration_photo_url: string;
  fifa_stats: PlayerFifaStats;
  bio: string;
  disciplina_id: string;
  is_captain: boolean;
  profile_id: string;
};

const EMPTY_FORM: PlayerForm = {
  full_name: '',
  position: '',
  shirt_number: '',
  birth_date: '',
  nationality: 'Argentina',
  photo_url: '',
  celebration_photo_url: '',
  fifa_stats: {},
  bio: '',
  disciplina_id: '',
  is_captain: false,
  profile_id: '',
};

export default function JugadoresAdminPage() {
  const { isDelegado, delegatedCategory } = useAuth();
  const [jugadores, setJugadores] = useState<Jugador[]>([]);
  const [disciplinas, setDisciplinas] = useState<Disciplina[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<PlayerForm>(EMPTY_FORM);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filtroDisciplina, setFiltroDisciplina] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'activos' | 'archivados'>('todos');
  const [profiles, setProfiles] = useState<{ id: string; full_name: string; email: string }[]>([]);
  const [disciplinePositions, setDisciplinePositions] = useState<string[]>([]);
  const { toast } = useToast();
  const [confirmArchive, setConfirmArchive] = useState<{
    id: string;
    current: boolean;
    name: string;
  } | null>(null);

  // Foto Oficial del Plantel (Banner Grupal)
  const [showPlantelPhotoModal, setShowPlantelPhotoModal] = useState(false);
  const [plantelPhotos, setPlantelPhotos] = useState<Record<string, string>>({
    'Primera División': '/images/club/primera.jpg',
    'Reserva Sub-25': '/images/club/reserva-3.jpg',
    'Primera División Femenino': '/images/club/femenino.jpg',
    'Pre-Veteranos': '/images/club/primera-2.jpg',
  });
  const [selectedPhotoCategory, setSelectedPhotoCategory] = useState('Primera División');
  const [savingPhoto, setSavingPhoto] = useState(false);

  const availableDisciplines = useMemo(() => {
    if (isDelegado && delegatedCategory) {
      return disciplinas.filter((d) => isSameCategory(d.category || d.name, delegatedCategory));
    }
    return disciplinas;
  }, [disciplinas, isDelegado, delegatedCategory]);

  const visibleJugadores = useMemo(() => {
    if (isDelegado && delegatedCategory) {
      return jugadores.filter((j) =>
        isSameCategory(j.disciplinas?.category || j.disciplinas?.name, delegatedCategory),
      );
    }
    return jugadores;
  }, [jugadores, isDelegado, delegatedCategory]);

  useEffect(() => {
    if (isDelegado && delegatedCategory) {
      setSelectedPhotoCategory(delegatedCategory);
    }
  }, [isDelegado, delegatedCategory]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [
      { data: jugs, error: jugsError },
      { data: discs, error: discsError },
      { data: profs, error: profsError },
      { data: photoSetting },
    ] = await Promise.all([
      db.from('jugadores').select('*, disciplinas(name, category)').order('full_name'),
      db.from('disciplinas').select('id, name, category').eq('is_active', true).order('sort_order'),
      db
        .from('profiles')
        .select('id, full_name, email')
        .eq('account_status', 'aprobado')
        .order('full_name'),
      db.from('system_settings').select('value').eq('key', 'plantel_category_photos').maybeSingle(),
    ]);
    logAdminError('cargar jugadores', jugsError);
    logAdminError('cargar disciplinas', discsError);
    logAdminError('cargar perfiles', profsError);
    if (jugs) setJugadores(jugs as unknown as Jugador[]);
    if (discs) setDisciplinas(discs as Disciplina[]);
    if (profs) setProfiles(profs);
    if (photoSetting?.value && typeof photoSetting.value === 'object') {
      setPlantelPhotos((prev) => ({
        ...prev,
        ...(photoSetting.value as Record<string, string>),
      }));
    }
    setLoading(false);
  }, []);

  const handleSavePlantelPhoto = async () => {
    if (isDelegado && delegatedCategory) {
      if (!isSameCategory(selectedPhotoCategory, delegatedCategory)) {
        toast(`Solo podés actualizar la foto oficial de ${delegatedCategory}.`, 'error');
        return;
      }
    }

    setSavingPhoto(true);
    try {
      const nowIso = new Date().toISOString();
      const photosToSave = { ...plantelPhotos };
      // Normalizar alias para garantizar compatibilidad con todas las páginas y tablas
      if (photosToSave['Reserva Sub-25']) {
        photosToSave['Reserva (Sub 25)'] = photosToSave['Reserva Sub-25'];
      }
      if (photosToSave['Reserva (Sub 25)']) {
        photosToSave['Reserva Sub-25'] = photosToSave['Reserva (Sub 25)'];
      }
      if (photosToSave['Pre-Veteranos']) {
        photosToSave['Fútbol Pre-Veteranos'] = photosToSave['Pre-Veteranos'];
      }
      if (photosToSave['Primera División Femenino']) {
        photosToSave['Fútbol Femenino'] = photosToSave['Primera División Femenino'];
      }

      const { data: existing } = await db
        .from('system_settings')
        .select('key')
        .eq('key', 'plantel_category_photos')
        .maybeSingle();

      if (existing) {
        await db
          .from('system_settings')
          .update({ value: photosToSave, updated_at: nowIso })
          .eq('key', 'plantel_category_photos');
      } else {
        await db
          .from('system_settings')
          .insert({ key: 'plantel_category_photos', value: photosToSave, updated_at: nowIso });
      }
      setPlantelPhotos(photosToSave);
      toast('Fotografía oficial del plantel guardada correctamente.', 'success');
      setShowPlantelPhotoModal(false);
    } catch {
      toast('Error al guardar la fotografía oficial del plantel.', 'error');
    } finally {
      setSavingPhoto(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openCreate = () => {
    const defaultDiscId = availableDisciplines[0]?.id || disciplinas[0]?.id || '';
    setForm({
      ...EMPTY_FORM,
      disciplina_id: defaultDiscId,
    });
    setEditing(null);
    setShowForm(true);
    if (defaultDiscId) {
      handleDisciplinaChange(defaultDiscId);
    }
  };

  const openEdit = (j: Jugador) => {
    setForm({
      full_name: j.full_name,
      position: j.position,
      shirt_number: j.shirt_number?.toString() ?? '',
      birth_date: j.birth_date ?? '',
      nationality: j.nationality ?? 'Argentina',
      photo_url: j.photo_url ?? '',
      celebration_photo_url: j.celebration_photo_url ?? '',
      fifa_stats: j.fifa_stats ?? {},
      bio: j.bio ?? '',
      disciplina_id: j.disciplina_id,
      is_captain: j.is_captain,
      profile_id: j.profile_id ?? '',
    });
    setEditing(j.id);
    setShowForm(true);
    db.from('disciplinas')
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
    if (!form.full_name.trim() || !form.disciplina_id || !form.photo_url.trim()) {
      toast('Nombre, disciplina y foto oficial son obligatorios.', 'error');
      return;
    }

    const celebrationPhotoUrl = form.celebration_photo_url.trim();
    if (celebrationPhotoUrl && !hasCompleteFifaStats(form.fifa_stats, form.position)) {
      toast('Completá los seis atributos FIFA con valores enteros entre 1 y 99.', 'error');
      return;
    }

    if (isDelegado && delegatedCategory) {
      const allowed = availableDisciplines.some((d) => d.id === form.disciplina_id);
      if (!allowed) {
        toast(`Solo podés registrar jugadores para tu categoría (${delegatedCategory}).`, 'error');
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        full_name: form.full_name.trim(),
        position: form.position || 'Jugador',
        shirt_number: form.shirt_number ? parseInt(form.shirt_number, 10) : null,
        birth_date: form.birth_date || null,
        nationality: form.nationality || 'Argentina',
        photo_url: form.photo_url.trim(),
        celebration_photo_url: celebrationPhotoUrl || null,
        fifa_stats: celebrationPhotoUrl ? form.fifa_stats : null,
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

  const handleToggleArchive = async (id: string, current: boolean) => {
    if (isDelegado && delegatedCategory) {
      const jug = jugadores.find((j) => j.id === id);
      const isAllowed = isSameCategory(
        jug?.disciplinas?.category || jug?.disciplinas?.name,
        delegatedCategory,
      );
      if (!isAllowed) {
        toast(`Solo podés modificar jugadores de ${delegatedCategory}.`, 'error');
        setConfirmArchive(null);
        return;
      }
    }

    const { error } = await db.from('jugadores').update({ is_archived: !current }).eq('id', id);
    logAdminError('cambiar estado jugador', error);
    if (error) {
      toast('Error al actualizar el estado del jugador.', 'error');
    } else {
      toast(
        current
          ? 'Jugador reactivado en el plantel público.'
          : 'Jugador archivado. Ya no aparece en el roster público.',
        'success',
      );
      await fetchData();
    }
    setConfirmArchive(null);
  };

  const filtered = (isDelegado && delegatedCategory ? visibleJugadores : jugadores).filter((j) => {
    if (filtroDisciplina && j.disciplina_id !== filtroDisciplina) return false;
    if (filtroEstado === 'activos' && j.is_archived) return false;
    if (filtroEstado === 'archivados' && !j.is_archived) return false;
    return true;
  });
  const fifaAttributes = fifaAttributesForPosition(form.position);
  const hasCelebrationPhoto = Boolean(form.celebration_photo_url.trim());

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Gestión de Jugadores</h1>
          <p className="admin-page-subtitle">Administrá los planteles de fútbol</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setShowPlantelPhotoModal(true)}
            title="Subir o cambiar la foto grupal del equipo completo por categoría"
          >
            📸 Foto Grupal del Plantel
          </button>
          <button className="btn btn-primary" onClick={openCreate}>
            + Agregar jugador
          </button>
        </div>
      </div>

      {/* Form modal */}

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
                  disabled={isDelegado && availableDisciplines.length <= 1}
                >
                  <option value="">Seleccioná...</option>
                  {availableDisciplines.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — {d.category}
                    </option>
                  ))}
                </select>
                {isDelegado && delegatedCategory && (
                  <span
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--color-text-muted)',
                      marginTop: '2px',
                      display: 'block',
                    }}
                  >
                    Asignado a: {delegatedCategory}
                  </span>
                )}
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
            </div>
            <div className="admin-form-row">
              <ImageUpload
                bucket="jugadores"
                value={form.photo_url}
                onChange={(url) => setForm((f) => ({ ...f, photo_url: url }))}
                label="Foto oficial del jugador *"
              />
              <ImageUpload
                bucket="jugadores"
                value={form.celebration_photo_url}
                onChange={(url) => setForm((f) => ({ ...f, celebration_photo_url: url }))}
                label="Foto de festejo / Carta FIFA (opcional)"
              />
            </div>
            {hasCelebrationPhoto && (
              <fieldset
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-lg)',
                  padding: 'var(--space-4)',
                  marginBottom: 'var(--space-4)',
                  background: 'var(--color-bg-section)',
                }}
              >
                <legend
                  style={{
                    padding: '0 var(--space-2)',
                    color: 'var(--color-primary)',
                    fontWeight: 800,
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  Atributos de la Carta FIFA *
                </legend>
                <p
                  style={{
                    margin: '0 0 var(--space-3)',
                    color: 'var(--color-text-muted)',
                    fontSize: 'var(--text-xs)',
                  }}
                >
                  Completá los seis atributos con valores enteros entre 1 y 99. Se mostrarán al
                  apoyar el cursor o tocar la carta.
                </p>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    gap: 'var(--space-3)',
                  }}
                >
                  {fifaAttributes.map((attribute) => (
                    <label key={attribute.key} className="form-label" style={{ margin: 0 }}>
                      {attribute.label}
                      <input
                        className="admin-input"
                        type="number"
                        min={1}
                        max={99}
                        step={1}
                        required
                        value={form.fifa_stats[attribute.key] ?? ''}
                        onChange={(e) => {
                          const value = e.target.value;
                          setForm((current) => ({
                            ...current,
                            fifa_stats: {
                              ...current.fifa_stats,
                              [attribute.key]: value === '' ? undefined : Number(value),
                            },
                          }));
                        }}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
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
          {isDelegado && delegatedCategory ? (
            <span
              className="btn btn-sm btn-primary"
              style={{
                cursor: 'default',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              🛡️ {delegatedCategory}
            </span>
          ) : (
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
          )}
          <select
            className="admin-select"
            style={{ width: 'auto' }}
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value as 'todos' | 'activos' | 'archivados')}
          >
            <option value="todos">Todos los estados</option>
            <option value="activos">Solo activos</option>
            <option value="archivados">Solo archivados</option>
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
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((j) => (
                  <tr key={j.id} style={{ opacity: j.is_archived ? 0.6 : 1 }}>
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
                      {j.is_archived ? (
                        <span className="status-badge status-badge--rechazado">Archivado</span>
                      ) : (
                        <span className="status-badge status-badge--aprobado">Activo</span>
                      )}
                    </td>
                    <td>
                      <div className="admin-action-btns">
                        <button
                          className="btn-edit"
                          onClick={() => openEdit(j)}
                          title="Editar jugador"
                        >
                          <Edit size={16} />
                        </button>
                        <button
                          className={j.is_archived ? 'btn-approve' : 'btn-delete'}
                          onClick={() =>
                            setConfirmArchive({
                              id: j.id,
                              current: j.is_archived,
                              name: j.full_name,
                            })
                          }
                          title={
                            j.is_archived ? 'Reactivar en plantel público' : 'Archivar del plantel'
                          }
                        >
                          {j.is_archived ? 'Reactivar' : 'Archivar'}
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

      {/* ========================================================
          MODAL: FOTOGRAFÍA OFICIAL DEL PLANTEL (BANNER GRUPAL)
          ======================================================== */}
      <AdminModal
        isOpen={showPlantelPhotoModal}
        onClose={() => setShowPlantelPhotoModal(false)}
        title="Fotografía Oficial del Plantel (Banner Grupal)"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <p style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', margin: 0 }}>
            Esta imagen es la fotografía oficial del equipo completo que se exhibe en el encabezado
            de la página pública de <strong>Planteles Oficiales</strong> (/plantel) para cada
            categoría.
          </p>

          {/* Selector de Categoría */}
          <div className="admin-field">
            <label className="admin-label">Seleccionar Categoría del Plantel *</label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
              {isDelegado && delegatedCategory ? (
                <span className="btn btn-xs btn-primary" style={{ cursor: 'default' }}>
                  🛡️ {delegatedCategory} (Categoría Asignada)
                </span>
              ) : (
                [
                  'Primera División',
                  'Reserva Sub-25',
                  'Primera División Femenino',
                  'Pre-Veteranos',
                ].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`btn btn-xs ${selectedPhotoCategory === cat ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setSelectedPhotoCategory(cat)}
                  >
                    {cat}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Vista previa de la foto actual */}
          <div className="admin-field">
            <label className="admin-label">Fotografía actual para {selectedPhotoCategory}:</label>
            <div
              style={{
                width: '100%',
                maxHeight: '220px',
                borderRadius: 'var(--radius-lg)',
                overflow: 'hidden',
                background: '#09090b',
                border: '1px solid var(--color-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <img
                src={plantelPhotos[selectedPhotoCategory] || '/images/club/primera.jpg'}
                alt={`Plantel ${selectedPhotoCategory}`}
                style={{ width: '100%', maxHeight: '220px', objectFit: 'contain' }}
              />
            </div>
          </div>

          {/* Subir nueva foto */}
          <div className="admin-field">
            <ImageUpload
              bucket="club"
              value={plantelPhotos[selectedPhotoCategory] || ''}
              onChange={(url) =>
                setPlantelPhotos((prev) => ({
                  ...prev,
                  [selectedPhotoCategory]: url,
                }))
              }
              label={`Subir o cambiar foto para ${selectedPhotoCategory}`}
            />
          </div>

          <div
            style={{
              display: 'flex',
              gap: 'var(--space-3)',
              justifyContent: 'flex-end',
              marginTop: 'var(--space-3)',
              borderTop: '1px solid var(--color-border)',
              paddingTop: 'var(--space-4)',
            }}
          >
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setShowPlantelPhotoModal(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSavePlantelPhoto}
              disabled={savingPhoto}
            >
              {savingPhoto ? 'Guardando...' : 'Guardar Fotografía'}
            </button>
          </div>
        </div>
      </AdminModal>

      {/* Confirm Archive / Reactivate Dialog */}
      <ConfirmDialog
        isOpen={confirmArchive !== null}
        title={confirmArchive?.current ? 'Reactivar jugador' : 'Archivar jugador'}
        message={
          confirmArchive?.current
            ? `¿Deseás reactivar a ${confirmArchive.name} para que vuelva a mostrarse en el plantel público?`
            : `¿Deseás archivar a ${confirmArchive?.name}? Ya no se mostrará en el plantel público, pero podrás restaurarlo cuando quieras.`
        }
        confirmLabel={confirmArchive?.current ? 'Reactivar' : 'Archivar'}
        onConfirm={() => {
          if (confirmArchive) handleToggleArchive(confirmArchive.id, confirmArchive.current);
        }}
        onCancel={() => setConfirmArchive(null)}
      />
    </div>
  );
}
