import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { logAdminError } from '../../lib/adminUtils';
import ImageUpload from '../../components/admin/ImageUpload';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { Handshake, Plus, Edit, Trash2, ExternalLink, Check, X, Eye, EyeOff } from '../../icons';
import './Admin.css';

interface Sponsor {
  id: string;
  name: string;
  logo_url: string;
  website_url?: string | null;
  tier: 'principal' | 'oficial' | 'colaborador';
  is_active: boolean;
  sort_order: number;
  created_at?: string;
}

const TIER_LABELS: Record<string, { label: string; badgeClass: string }> = {
  principal: { label: 'Principal', badgeClass: 'badge-warning' },
  oficial: { label: 'Oficial', badgeClass: 'badge-info' },
  colaborador: { label: 'Colaborador', badgeClass: 'badge-neutral' },
};

const DEFAULT_SPONSORS_SEEDS = [
  {
    name: 'Aeroposta Rural',
    logo_url: '/images/sponsors/1.jpg',
    website_url: '',
    tier: 'principal',
    sort_order: 1,
  },
  {
    name: 'Hasan Disco',
    logo_url: '/images/sponsors/2.png',
    website_url: '',
    tier: 'principal',
    sort_order: 2,
  },
  {
    name: 'Maxikioscos en Red',
    logo_url: '/images/sponsors/3.png',
    website_url: '',
    tier: 'oficial',
    sort_order: 3,
  },
  {
    name: 'Tienda El Recuerdo',
    logo_url: '/images/sponsors/4.png',
    website_url: '',
    tier: 'oficial',
    sort_order: 4,
  },
  {
    name: 'Carnicería El Moncho',
    logo_url: '/images/sponsors/5.png',
    website_url: '',
    tier: 'colaborador',
    sort_order: 5,
  },
];

const EMPTY_FORM = {
  name: '',
  logo_url: '',
  website_url: '',
  tier: 'principal' as 'principal' | 'oficial' | 'colaborador',
  sort_order: 1,
  is_active: true,
};

export default function SponsorsAdminPage() {
  const { toast } = useToast();
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const fetchSponsors = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('sponsors')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });

    logAdminError('cargar sponsors', error);
    if (data) {
      setSponsors(data as Sponsor[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchSponsors();
  }, [fetchSponsors]);

  const handleOpenCreate = () => {
    const nextOrder =
      sponsors.length > 0 ? Math.max(...sponsors.map((s) => s.sort_order || 0)) + 1 : 1;
    setForm({ ...EMPTY_FORM, sort_order: nextOrder });
    setEditingId(null);
    setShowForm(true);
  };

  const handleOpenEdit = (sponsor: Sponsor) => {
    setForm({
      name: sponsor.name,
      logo_url: sponsor.logo_url || '',
      website_url: sponsor.website_url || '',
      tier: (sponsor.tier as 'principal' | 'oficial' | 'colaborador') || 'principal',
      sort_order: sponsor.sort_order || 1,
      is_active: sponsor.is_active ?? true,
    });
    setEditingId(sponsor.id);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast('El nombre del sponsor es obligatorio.', 'error');
      return;
    }
    if (!form.logo_url.trim()) {
      toast('Debes subir o indicar un logo para el sponsor.', 'error');
      return;
    }

    setSaving(true);
    const payload = {
      name: form.name.trim(),
      logo_url: form.logo_url.trim(),
      website_url: form.website_url.trim() || null,
      tier: form.tier,
      sort_order: Number(form.sort_order) || 1,
      is_active: form.is_active,
    };

    let error;
    if (editingId) {
      ({ error } = await supabase.from('sponsors').update(payload).eq('id', editingId));
    } else {
      ({ error } = await supabase.from('sponsors').insert(payload));
    }

    logAdminError('guardar sponsor', error);
    if (error) {
      toast('Error al guardar el sponsor: ' + error.message, 'error');
    } else {
      toast(editingId ? 'Sponsor actualizado con éxito.' : 'Sponsor creado con éxito.', 'success');
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await fetchSponsors();
    }
    setSaving(false);
  };

  const handleToggleActive = async (sponsor: Sponsor) => {
    const newStatus = !sponsor.is_active;
    const { error } = await supabase
      .from('sponsors')
      .update({ is_active: newStatus })
      .eq('id', sponsor.id);

    logAdminError('cambiar estado sponsor', error);
    if (error) {
      toast('Error al cambiar el estado del sponsor.', 'error');
    } else {
      toast(`Sponsor ${newStatus ? 'activado' : 'pausado'}.`, 'success');
      setSponsors((prev) =>
        prev.map((s) => (s.id === sponsor.id ? { ...s, is_active: newStatus } : s)),
      );
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('sponsors').delete().eq('id', id);
    logAdminError('eliminar sponsor', error);
    if (error) {
      toast('Error al eliminar el sponsor.', 'error');
    } else {
      toast('Sponsor eliminado correctamente.', 'success');
      setSponsors((prev) => prev.filter((s) => s.id !== id));
    }
    setConfirmDelete(null);
  };

  const handleSeedDefaults = async () => {
    setLoading(true);
    try {
      for (const s of DEFAULT_SPONSORS_SEEDS) {
        await supabase.from('sponsors').insert({
          name: s.name,
          logo_url: s.logo_url,
          website_url: s.website_url || null,
          tier: s.tier,
          sort_order: s.sort_order,
          is_active: true,
        });
      }
      toast('Sponsors iniciales cargados con éxito.', 'success');
      await fetchSponsors();
    } catch {
      toast('Error al cargar sponsors iniciales.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const activeSponsors = sponsors.filter((s) => s.is_active);

  return (
    <div className="admin-page">
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1
            className="admin-page-title"
            style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}
          >
            <Handshake size={28} /> Sponsors y Patrocinadores
          </h1>
          <p className="admin-page-subtitle">
            Subí y gestioná los logos de los sponsors que se muestran en el carrusel animado del
            inicio y en la sección institucional.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          {sponsors.length === 0 && !loading && (
            <button
              onClick={handleSeedDefaults}
              className="btn btn-outline btn-sm"
              title="Cargar sponsors oficiales de muestra"
            >
              Cargar sponsors oficiales del club
            </button>
          )}
          <button onClick={handleOpenCreate} className="btn btn-primary btn-sm">
            <Plus size={16} /> Nuevo Sponsor
          </button>
        </div>
      </div>

      {/* Live Preview del Carrusel */}
      <div
        style={{
          background: 'var(--color-primary-deeper, #0a1f14)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-4) var(--space-6)',
          marginBottom: 'var(--space-6)',
          border: '1px solid rgba(255,255,255,0.1)',
          boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 'var(--space-3)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <Eye size={16} style={{ color: 'var(--color-primary-light, #4ade80)' }} />
            <span
              style={{
                fontSize: 'var(--text-xs)',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'rgba(255,255,255,0.8)',
              }}
            >
              Vista previa en vivo del carrusel de inicio
            </span>
          </div>
          <span style={{ fontSize: 'var(--text-xs)', color: 'rgba(255,255,255,0.6)' }}>
            {activeSponsors.length} activo{activeSponsors.length !== 1 ? 's' : ''} para mostrar
          </span>
        </div>

        {activeSponsors.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: 'var(--space-4)',
              color: 'rgba(255,255,255,0.5)',
              fontSize: 'var(--text-sm)',
            }}
          >
            No hay sponsors activos para mostrar en el carrusel. Creá uno o activá alguno existente.
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-6)',
              overflowX: 'auto',
              padding: 'var(--space-2) 0',
            }}
          >
            {activeSponsors.map((sponsor) => (
              <div
                key={sponsor.id}
                title={`${sponsor.name} (${TIER_LABELS[sponsor.tier]?.label || sponsor.tier})`}
                style={{
                  height: 60,
                  padding: '6px 16px',
                  background: 'rgba(255,255,255,0.06)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  transition: 'transform 0.15s ease',
                }}
              >
                <img
                  src={sponsor.logo_url}
                  alt={sponsor.name}
                  style={{
                    maxHeight: 46,
                    maxWidth: 130,
                    objectFit: 'contain',
                    filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))',
                  }}
                  onError={(e) => {
                    (e.currentTarget as HTMLElement).style.display = 'none';
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tabla de Sponsors */}
      <div className="admin-card">
        {loading ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-8)' }}>
            <span className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
            <p style={{ marginTop: 'var(--space-2)', color: 'var(--color-text-muted)' }}>
              Cargando sponsors...
            </p>
          </div>
        ) : sponsors.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
            <Handshake
              size={48}
              style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-3)' }}
            />
            <h3>No hay sponsors registrados</h3>
            <p style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-4)' }}>
              Comenzá agregando los sponsors que apoyan al Club Atlético Nicolás Viola.
            </p>
            <button onClick={handleOpenCreate} className="btn btn-primary btn-sm">
              <Plus size={16} /> Agregar Primer Sponsor
            </button>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th style={{ width: 80, textAlign: 'center' }}>Orden</th>
                  <th style={{ width: 140 }}>Logo</th>
                  <th>Nombre</th>
                  <th style={{ width: 140 }}>Nivel / Tier</th>
                  <th>Enlace Web</th>
                  <th style={{ width: 120, textAlign: 'center' }}>Estado</th>
                  <th style={{ width: 110, textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {sponsors.map((sponsor) => {
                  const tierInfo = TIER_LABELS[sponsor.tier] || {
                    label: sponsor.tier,
                    badgeClass: 'badge-neutral',
                  };
                  return (
                    <tr key={sponsor.id} style={{ opacity: sponsor.is_active ? 1 : 0.6 }}>
                      <td style={{ textAlign: 'center', fontWeight: 700 }}>
                        #{sponsor.sort_order}
                      </td>
                      <td>
                        <div
                          style={{
                            width: 100,
                            height: 48,
                            borderRadius: 'var(--radius-sm)',
                            background: '#0e1713',
                            border: '1px solid var(--color-border)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: 4,
                          }}
                        >
                          <img
                            src={sponsor.logo_url}
                            alt={sponsor.name}
                            style={{
                              maxWidth: '100%',
                              maxHeight: '100%',
                              objectFit: 'contain',
                            }}
                            onError={(e) => {
                              (e.currentTarget as HTMLElement).style.display = 'none';
                            }}
                          />
                        </div>
                      </td>
                      <td>
                        <strong>{sponsor.name}</strong>
                      </td>
                      <td>
                        <span className={`badge ${tierInfo.badgeClass}`}>{tierInfo.label}</span>
                      </td>
                      <td>
                        {sponsor.website_url ? (
                          <a
                            href={sponsor.website_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              color: 'var(--color-primary)',
                              fontSize: 'var(--text-xs)',
                            }}
                          >
                            <ExternalLink size={13} />
                            {sponsor.website_url.replace(/^https?:\/\//, '').substring(0, 24)}
                            {sponsor.website_url.length > 30 ? '...' : ''}
                          </a>
                        ) : (
                          <span
                            style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-xs)' }}
                          >
                            —
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(sponsor)}
                          className={`btn btn-sm ${sponsor.is_active ? 'btn-outline' : 'btn-ghost'}`}
                          style={{
                            padding: '2px 8px',
                            fontSize: '11px',
                            borderRadius: 999,
                            gap: 4,
                            color: sponsor.is_active ? '#10b981' : 'var(--color-text-muted)',
                            borderColor: sponsor.is_active ? '#10b981' : 'var(--color-border)',
                          }}
                          title={
                            sponsor.is_active ? 'Hacé clic para pausar' : 'Hacé clic para activar'
                          }
                        >
                          {sponsor.is_active ? (
                            <>
                              <Check size={12} /> Activo
                            </>
                          ) : (
                            <>
                              <EyeOff size={12} /> Pausado
                            </>
                          )}
                        </button>
                      </td>
                      <td>
                        <div
                          style={{
                            display: 'flex',
                            gap: 'var(--space-1)',
                            justifyContent: 'center',
                          }}
                        >
                          <button
                            onClick={() => handleOpenEdit(sponsor)}
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '4px 6px' }}
                            title="Editar sponsor"
                          >
                            <Edit size={16} />
                          </button>
                          <button
                            onClick={() => setConfirmDelete(sponsor.id)}
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '4px 6px', color: 'var(--color-danger, #ef4444)' }}
                            title="Eliminar sponsor"
                          >
                            <Trash2 size={16} />
                          </button>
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

      {/* Modal Crear / Editar */}
      {showForm && (
        <div
          className="admin-overlay"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
        >
          <div
            className="admin-card"
            style={{
              width: '100%',
              maxWidth: 540,
              maxHeight: '90vh',
              overflowY: 'auto',
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-xl)',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
              padding: 'var(--space-6)',
              margin: 'var(--space-4)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 'var(--space-4)',
                borderBottom: '1px solid var(--color-border)',
                paddingBottom: 'var(--space-3)',
              }}
            >
              <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 800 }}>
                {editingId ? 'Editar Sponsor' : 'Nuevo Sponsor'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="btn btn-ghost btn-sm"
                style={{ padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
            >
              {/* Nombre */}
              <div>
                <label className="form-label" style={{ fontWeight: 600 }}>
                  Nombre de la Empresa o Marca *
                </label>
                <input
                  type="text"
                  className="admin-input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej: Distribuidora El Progreso"
                  required
                />
              </div>

              {/* Subida de Logo */}
              <div>
                <label className="form-label" style={{ fontWeight: 600 }}>
                  Logo del Sponsor *
                </label>
                <ImageUpload
                  bucket="sponsors"
                  value={form.logo_url}
                  onChange={(url) => setForm({ ...form, logo_url: url })}
                />
                <div style={{ marginTop: 'var(--space-2)' }}>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                    O podés ingresar una URL directa de la imagen o ruta:
                  </span>
                  <input
                    type="text"
                    className="admin-input"
                    style={{ marginTop: 4, fontSize: 'var(--text-xs)' }}
                    value={form.logo_url}
                    onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                    placeholder="https://... o /images/sponsors/1.jpg"
                  />
                </div>
              </div>

              {/* Vista previa del logo cargado */}
              {form.logo_url && (
                <div
                  style={{
                    padding: 'var(--space-3)',
                    background: '#0a1f14',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    textAlign: 'center',
                  }}
                >
                  <span
                    style={{
                      fontSize: '11px',
                      color: 'rgba(255,255,255,0.6)',
                      display: 'block',
                      marginBottom: 6,
                    }}
                  >
                    Vista previa de visualización sobre fondo oscuro:
                  </span>
                  <div
                    style={{
                      height: 60,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <img
                      src={form.logo_url}
                      alt="Preview"
                      style={{ maxHeight: 50, maxWidth: 180, objectFit: 'contain' }}
                      onError={(e) => {
                        (e.currentTarget as HTMLElement).style.display = 'none';
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Sitio Web */}
              <div>
                <label className="form-label" style={{ fontWeight: 600 }}>
                  Sitio Web o Red Social (Opcional)
                </label>
                <input
                  type="url"
                  className="admin-input"
                  value={form.website_url}
                  onChange={(e) => setForm({ ...form, website_url: e.target.value })}
                  placeholder="https://www.sponsor.com.ar"
                />
              </div>

              {/* Nivel / Tier y Orden */}
              <div
                style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}
              >
                <div>
                  <label className="form-label" style={{ fontWeight: 600 }}>
                    Nivel / Categoría
                  </label>
                  <select
                    className="admin-select"
                    value={form.tier}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        tier: e.target.value as 'principal' | 'oficial' | 'colaborador',
                      })
                    }
                  >
                    <option value="principal">Sponsor Principal (Dorado)</option>
                    <option value="oficial">Patrocinador Oficial (Plateado)</option>
                    <option value="colaborador">Colaborador (Bronce)</option>
                  </select>
                </div>

                <div>
                  <label className="form-label" style={{ fontWeight: 600 }}>
                    Orden de aparición
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    className="admin-input"
                    value={form.sort_order}
                    onChange={(e) =>
                      setForm({ ...form, sort_order: parseInt(e.target.value, 10) || 1 })
                    }
                  />
                </div>
              </div>

              {/* Activo / Visible */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-2)',
                  marginTop: 'var(--space-1)',
                }}
              >
                <input
                  type="checkbox"
                  id="sponsor-is-active"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  style={{
                    width: 18,
                    height: 18,
                    cursor: 'pointer',
                    accentColor: 'var(--color-primary)',
                  }}
                />
                <label
                  htmlFor="sponsor-is-active"
                  style={{ fontSize: 'var(--text-sm)', fontWeight: 600, cursor: 'pointer' }}
                >
                  Mostrar en el carrusel de inicio y en la web
                </label>
              </div>

              {/* Botones modal */}
              <div
                style={{
                  display: 'flex',
                  gap: 'var(--space-2)',
                  justifyContent: 'flex-end',
                  marginTop: 'var(--space-3)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                  className="btn btn-outline"
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Guardando...' : editingId ? 'Guardar Cambios' : 'Crear Sponsor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmar Eliminación */}
      {confirmDelete && (
        <ConfirmDialog
          isOpen={Boolean(confirmDelete)}
          title="Eliminar Sponsor"
          message="¿Estás seguro de que deseas eliminar este sponsor? Dejará de mostrarse inmediatamente en el carrusel del sitio."
          confirmLabel="Eliminar"
          onConfirm={() => handleDelete(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
