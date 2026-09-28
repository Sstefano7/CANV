import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { logAdminError } from '../../lib/adminUtils';
import AdminModal from '../../components/admin/AdminModal';
import { Users, AlertCircle } from '../../icons';
import './Admin.css';

interface MiembroRow {
  profile_id: string;
  full_name: string;
  numero_socio: string;
  es_titular: boolean;
}

interface GrupoFamiliar {
  id: string;
  nombre: string;
  creador_nombre: string;
  miembros: MiembroRow[];
}

interface SocioDisponible {
  profile_id: string;
  full_name: string;
  numero_socio: string;
  tipo_socio: string;
}

export default function GrupoFamiliarAdminPage() {
  const [grupos, setGrupos] = useState<GrupoFamiliar[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);

  // Modal: crear grupo
  const [modalCrear, setModalCrear] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoTitularId, setNuevoTitularId] = useState('');
  const [savingCrear, setSavingCrear] = useState(false);

  // Modal: agregar integrante
  const [modalAgregar, setModalAgregar] = useState<GrupoFamiliar | null>(null);
  const [sociosDisponibles, setSociosDisponibles] = useState<SocioDisponible[]>([]);
  const [nuevoIntegranteId, setNuevoIntegranteId] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchGrupos = useCallback(async () => {
    setLoading(true);

    const [
      { data: gruposData, error: gruposError },
      { data: miembrosData, error: miembrosError },
      { data: sociosData, error: sociosError },
    ] = await Promise.all([
      supabase
        .from('grupos_familiares')
        .select(
          'id, nombre, created_by, creador:profiles!grupos_familiares_created_by_fkey(full_name)',
        )
        .order('created_at', { ascending: true }),
      supabase
        .from('grupo_familiar_miembros')
        .select('grupo_id, profile_id, es_titular, perfil:profiles(full_name)'),
      supabase.from('socios').select('profile_id, numero_socio'),
    ]);

    logAdminError('cargar grupos familiares', gruposError);
    logAdminError('cargar miembros', miembrosError);
    logAdminError('cargar socios', sociosError);

    if (!gruposData || !miembrosData || !sociosData) {
      setLoading(false);
      return;
    }

    const numeroMap: Record<string, string> = {};
    for (const s of sociosData) numeroMap[s.profile_id] = s.numero_socio;

    const miembrosPorGrupo: Record<string, MiembroRow[]> = {};
    for (const m of miembrosData as unknown as {
      grupo_id: string;
      profile_id: string;
      es_titular: boolean;
      perfil: { full_name: string } | null;
    }[]) {
      if (!miembrosPorGrupo[m.grupo_id]) miembrosPorGrupo[m.grupo_id] = [];
      miembrosPorGrupo[m.grupo_id].push({
        profile_id: m.profile_id,
        full_name: m.perfil?.full_name ?? '—',
        numero_socio: numeroMap[m.profile_id] ?? '—',
        es_titular: m.es_titular,
      });
    }

    setGrupos(
      (
        gruposData as unknown as {
          id: string;
          nombre: string;
          created_by: string;
          creador: { full_name: string } | null;
        }[]
      ).map((g) => ({
        id: g.id,
        nombre: g.nombre,
        creador_nombre: g.creador?.full_name ?? '—',
        miembros: miembrosPorGrupo[g.id] ?? [],
      })),
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchGrupos();
  }, [fetchGrupos]);

  const cargarSociosDisponibles = async (excluirMiembros: string[]) => {
    const { data } = await supabase
      .from('socios')
      .select('profile_id, numero_socio, profiles(full_name, tipo_socio)')
      .eq('estado', 'activo');

    if (data) {
      const disponibles = (
        data as unknown as {
          profile_id: string;
          numero_socio: string;
          profiles: { full_name: string; tipo_socio: string };
        }[]
      )
        .filter((s) => !excluirMiembros.includes(s.profile_id))
        .map((s) => ({
          profile_id: s.profile_id,
          full_name: s.profiles?.full_name ?? '—',
          numero_socio: s.numero_socio,
          tipo_socio: s.profiles?.tipo_socio ?? '—',
        }));
      setSociosDisponibles(disponibles);
    }
  };

  const openCrearGrupo = async () => {
    const yaAsignados = grupos.flatMap((g) => g.miembros.map((m) => m.profile_id));
    await cargarSociosDisponibles(yaAsignados);
    setNuevoNombre('');
    setNuevoTitularId('');
    setModalCrear(true);
  };

  const handleCrearGrupo = async () => {
    if (!nuevoNombre.trim() || !nuevoTitularId) return;
    setSavingCrear(true);

    const { data: nuevoGrupo, error } = await supabase
      .from('grupos_familiares')
      .insert({ nombre: nuevoNombre.trim() })
      .select('id')
      .single();
    logAdminError('crear grupo', error);

    if (nuevoGrupo) {
      const { error: titularError } = await supabase.from('grupo_familiar_miembros').insert({
        grupo_id: nuevoGrupo.id,
        profile_id: nuevoTitularId,
        es_titular: true,
      });
      logAdminError('asignar titular', titularError);
    }

    setSavingCrear(false);
    setModalCrear(false);
    await fetchGrupos();
  };

  const openAgregarIntegrante = async (grupo: GrupoFamiliar) => {
    setModalAgregar(grupo);
    setNuevoIntegranteId('');
    const yaAsignados = grupos.flatMap((g) => g.miembros.map((m) => m.profile_id));
    await cargarSociosDisponibles(yaAsignados);
  };

  const handleAgregarIntegrante = async () => {
    if (!modalAgregar || !nuevoIntegranteId) return;
    setSaving(true);

    const { error } = await supabase.from('grupo_familiar_miembros').insert({
      grupo_id: modalAgregar.id,
      profile_id: nuevoIntegranteId,
      es_titular: false,
    });

    logAdminError('agregar integrante', error);
    setSaving(false);
    setModalAgregar(null);
    await fetchGrupos();
  };

  const handleQuitarIntegrante = async (grupoId: string, integranteId: string) => {
    if (!confirm('¿Quitar a este integrante del grupo familiar?')) return;
    setProcessing(integranteId);

    const { error } = await supabase
      .from('grupo_familiar_miembros')
      .delete()
      .eq('grupo_id', grupoId)
      .eq('profile_id', integranteId);

    logAdminError('quitar integrante', error);
    setProcessing(null);
    await fetchGrupos();
  };

  const handleEliminarGrupo = async (grupo: GrupoFamiliar) => {
    if (
      !confirm(
        `¿Eliminar el grupo "${grupo.nombre}"? Los miembros quedarán como socios individuales.`,
      )
    )
      return;
    setProcessing(grupo.id);

    const { error: miembrosError } = await supabase
      .from('grupo_familiar_miembros')
      .delete()
      .eq('grupo_id', grupo.id);
    logAdminError('quitar miembros del grupo', miembrosError);

    const { error } = await supabase.from('grupos_familiares').delete().eq('id', grupo.id);
    logAdminError('eliminar grupo', error);

    setProcessing(null);
    await fetchGrupos();
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Grupos Familiares</h1>
          <p className="admin-page-subtitle">
            Creá grupos con nombre y agregá socios: el titular paga y cubre a los integrantes
          </p>
        </div>
        <button className="btn btn-primary" onClick={openCrearGrupo}>
          Crear grupo
        </button>
      </div>

      {/* Info panel */}
      <div
        className="admin-card"
        style={{
          marginBottom: 'var(--space-5)',
          borderLeft: '4px solid #9333ea',
        }}
      >
        <div
          className="admin-card-body"
          style={{ display: 'flex', gap: 'var(--space-4)', alignItems: 'flex-start' }}
        >
          <AlertCircle size={24} style={{ color: '#9333ea', flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>¿Cómo funciona?</strong>
            <p
              style={{
                margin: '4px 0 0',
                color: 'var(--color-text-muted)',
                fontSize: 'var(--text-sm)',
              }}
            >
              Cada grupo tiene un <strong>titular</strong> (quien paga la cuota societaria) y sus{' '}
              <strong>integrantes</strong> quedan con la societaria cubierta. Las{' '}
              <strong>cuotas deportivas</strong> son individuales: cada jugador paga la suya aunque
              sea integrante de un grupo.
            </p>
          </div>
        </div>
      </div>

      {/* Modal crear grupo */}
      <AdminModal
        isOpen={modalCrear}
        onClose={() => setModalCrear(false)}
        title="Crear grupo familiar"
        size="md"
      >
        <label className="form-label">Nombre del grupo (apellido de la familia)</label>
        <input
          className="admin-input"
          placeholder="Ej: Familia Pérez"
          value={nuevoNombre}
          onChange={(e) => setNuevoNombre(e.target.value)}
          style={{ marginBottom: 'var(--space-4)' }}
        />
        <label className="form-label">Titular (quien paga la cuota)</label>
        <select
          className="admin-select"
          value={nuevoTitularId}
          onChange={(e) => setNuevoTitularId(e.target.value)}
          style={{ marginBottom: 'var(--space-4)' }}
        >
          <option value="">Elegí el titular...</option>
          {sociosDisponibles.map((s) => (
            <option key={s.profile_id} value={s.profile_id}>
              Nº {s.numero_socio} — {s.full_name} ({s.tipo_socio})
            </option>
          ))}
        </select>
        <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
          <button
            className="btn btn-primary"
            onClick={handleCrearGrupo}
            disabled={!nuevoNombre.trim() || !nuevoTitularId || savingCrear}
          >
            {savingCrear ? (
              <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
            ) : (
              'Crear grupo'
            )}
          </button>
          <button className="btn btn-outline" onClick={() => setModalCrear(false)}>
            Cancelar
          </button>
        </div>
      </AdminModal>

      {/* Modal agregar integrante */}
      <AdminModal
        isOpen={modalAgregar !== null}
        onClose={() => setModalAgregar(null)}
        title={`Agregar integrante a ${modalAgregar?.nombre}`}
        size="md"
      >
        <label className="form-label">Seleccioná un socio</label>
        <select
          className="admin-select"
          value={nuevoIntegranteId}
          onChange={(e) => setNuevoIntegranteId(e.target.value)}
          style={{ marginBottom: 'var(--space-4)' }}
        >
          <option value="">Elegí un socio...</option>
          {sociosDisponibles.map((s) => (
            <option key={s.profile_id} value={s.profile_id}>
              Nº {s.numero_socio} — {s.full_name} ({s.tipo_socio})
            </option>
          ))}
        </select>
        <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
          <button
            className="btn btn-primary"
            onClick={handleAgregarIntegrante}
            disabled={!nuevoIntegranteId || saving}
          >
            {saving ? (
              <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
            ) : (
              'Agregar al grupo'
            )}
          </button>
          <button className="btn btn-outline" onClick={() => setModalAgregar(null)}>
            Cancelar
          </button>
        </div>
      </AdminModal>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
          <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
        </div>
      ) : grupos.length === 0 ? (
        <div className="admin-empty">
          <div className="admin-empty-icon">
            <Users size={40} />
          </div>
          <p className="admin-empty-text">
            No hay grupos familiares todavía.
            <br />
            Usá "Crear grupo" para armar el primero.
          </p>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
            gap: 'var(--space-5)',
          }}
        >
          {grupos.map((grupo) => {
            const titular = grupo.miembros.find((m) => m.es_titular);
            const integrantes = grupo.miembros.filter((m) => !m.es_titular);
            return (
              <div key={grupo.id} className="admin-card">
                <div className="admin-card-header" style={{ borderLeft: '4px solid #9333ea' }}>
                  <div>
                    <div className="admin-card-title">{grupo.nombre}</div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                      {titular ? (
                        <>
                          Titular: {titular.full_name} · Nº {titular.numero_socio}
                        </>
                      ) : (
                        <>Sin titular asignado</>
                      )}
                    </div>
                  </div>
                  <button
                    className="btn btn-sm btn-outline"
                    onClick={() => openAgregarIntegrante(grupo)}
                  >
                    Agregar
                  </button>
                </div>

                <div className="admin-card-body">
                  <div
                    style={{
                      fontSize: 'var(--text-xs)',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      color: 'var(--color-text-muted)',
                      marginBottom: 'var(--space-2)',
                      letterSpacing: '0.05em',
                    }}
                  >
                    Integrantes ({integrantes.length})
                  </div>

                  {integrantes.length === 0 ? (
                    <p
                      style={{
                        fontSize: 'var(--text-sm)',
                        color: 'var(--color-text-muted)',
                        textAlign: 'center',
                        padding: 'var(--space-4)',
                      }}
                    >
                      Sin integrantes. Usá "Agregar" para sumar miembros.
                    </p>
                  ) : (
                    <div
                      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}
                    >
                      {integrantes.map((integrante) => (
                        <div
                          key={integrante.profile_id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: 'var(--space-2) var(--space-3)',
                            background: 'var(--color-bg-secondary)',
                            borderRadius: 'var(--radius-md)',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                              {integrante.full_name}
                            </div>
                            <div
                              style={{
                                fontSize: 'var(--text-xs)',
                                color: 'var(--color-text-muted)',
                              }}
                            >
                              Nº {integrante.numero_socio}
                            </div>
                          </div>
                          <button
                            className="btn-reject"
                            style={{ padding: '4px 8px', fontSize: '11px' }}
                            onClick={() => handleQuitarIntegrante(grupo.id, integrante.profile_id)}
                            disabled={processing === integrante.profile_id}
                          >
                            {processing === integrante.profile_id ? '...' : 'Quitar'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ marginTop: 'var(--space-4)', textAlign: 'right' }}>
                    <button
                      className="btn-reject"
                      style={{ padding: '4px 10px', fontSize: '11px' }}
                      onClick={() => handleEliminarGrupo(grupo)}
                      disabled={processing === grupo.id}
                    >
                      {processing === grupo.id ? '...' : 'Eliminar grupo'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
