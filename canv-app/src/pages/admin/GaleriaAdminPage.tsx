import { useEffect, useState, useCallback, useMemo } from 'react';
import { db } from '../../lib/db';
import { logAdminError } from '../../lib/adminUtils';
import { logAuditEvent } from '../../lib/auditService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { Image, Trash2, Star, Calendar } from '../../icons';
import { CATEGORIAS_GALERIA } from './galeriaConstants';
import type { GaleriaItem } from './galeriaConstants';
import './Admin.css';

export default function GaleriaAdminPage() {
  const { toast } = useToast();
  const { user, profile, isDelegado, delegatedCategory } = useAuth();
  const [fotos, setFotos] = useState<GaleriaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [activeFilter, setActiveFilter] = useState('Todas');

  // Mapear categoría delegada a la categoría de la galería
  const targetGalleryCategory = useMemo(() => {
    if (!delegatedCategory) return 'Primera División';
    const s = delegatedCategory.toLowerCase();
    if (s.includes('femenino')) return 'Fútbol Femenino';
    if (s.includes('reserva') || s.includes('sub25')) return 'Reserva Sub-25';
    if (s.includes('veteran')) return 'Pre-Veteranos';
    return 'Primera División';
  }, [delegatedCategory]);

  const [form, setForm] = useState({
    title: '',
    category: 'Primera División',
    event_name: '',
    year: '',
    image_url: '',
  });

  useEffect(() => {
    if (isDelegado && delegatedCategory) {
      setActiveFilter(targetGalleryCategory);
      setForm((f) => ({ ...f, category: targetGalleryCategory }));
    }
  }, [isDelegado, delegatedCategory, targetGalleryCategory]);

  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const fetchFotos = useCallback(async () => {
    setLoading(true);
    const { data, error } = await db
      .from('galeria')
      .select('*')
      .order('created_at', { ascending: false });
    logAdminError('cargar galería', error);
    if (data) {
      setFotos(data as GaleriaItem[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchFotos();
  }, [fetchFotos]);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const ext = file.name.split('.').pop();
    const path = `galeria/${Date.now()}.${ext}`;
    const { data, error } = await db.storage.from('galeria').upload(path, file, { upsert: true });
    logAdminError('subir imagen', error);
    if (!error && data) {
      const publicUrl =
        data.publicUrl || db.storage.from('galeria').getPublicUrl(path).data?.publicUrl;
      if (publicUrl) {
        setForm((f) => ({ ...f, image_url: publicUrl }));
        toast('Foto cargada con éxito', 'success');
      }
    } else {
      toast('Error al subir la imagen.', 'error');
    }
    setUploading(false);
  };

  const handleAdd = async () => {
    if (!form.image_url) {
      toast('Subí una imagen o ingresá una URL.', 'error');
      return;
    }

    const finalCategory = isDelegado && delegatedCategory ? targetGalleryCategory : form.category;

    const payload: Record<string, unknown> = {
      image_url: form.image_url,
      title: form.title.trim() || null,
      category: finalCategory,
      event_name: form.event_name.trim() || finalCategory,
      year: form.year.trim() || null,
      is_featured: false,
    };

    const { error } = await db.from('galeria').insert(payload);
    logAdminError('agregar foto', error);

    if (error) {
      toast('Error al agregar la foto: ' + (error.message || ''), 'error');
      return;
    }

    toast('Foto agregada a la galería.', 'success');

    // Auditoría
    logAuditEvent({
      action: 'CREAR_FOTO_GALERIA',
      entity: 'galeria',
      details: {
        titulo: form.title || 'Sin título',
        categoria: finalCategory,
        año: form.year || null,
        url: form.image_url,
      },
      user: { id: user?.id, email: user?.email, full_name: profile?.full_name },
    });

    setForm({
      title: '',
      category: isDelegado && delegatedCategory ? targetGalleryCategory : 'Primera División',
      event_name: '',
      year: '',
      image_url: '',
    });
    await fetchFotos();
  };

  const handleDelete = async (id: string) => {
    const foto = fotos.find((f) => f.id === id);

    if (isDelegado && delegatedCategory) {
      const cat = (foto?.category || foto?.event_name || '').toLowerCase();
      const t = targetGalleryCategory.toLowerCase();
      if (!cat.includes(t) && !t.includes(cat)) {
        toast(`Solo podés eliminar fotos correspondientes a ${delegatedCategory}.`, 'error');
        setConfirmDelete(null);
        return;
      }
    }

    const { error } = await db.from('galeria').delete().eq('id', id);
    logAdminError('eliminar foto', error);

    if (error) {
      toast('Error al eliminar la foto.', 'error');
    } else {
      toast('Foto eliminada.', 'success');
      logAuditEvent({
        action: 'ELIMINAR_FOTO_GALERIA',
        entity: 'galeria',
        entity_id: id,
        details: {
          titulo: foto?.title || 'Sin título',
          categoria: foto?.category || foto?.event_name || 'General',
        },
        user: { id: user?.id, email: user?.email, full_name: profile?.full_name },
      });
      await fetchFotos();
    }
    setConfirmDelete(null);
  };

  const toggleFeatured = async (foto: GaleriaItem) => {
    const nextFeatured = !foto.is_featured;
    const { error } = await db
      .from('galeria')
      .update({ is_featured: nextFeatured })
      .eq('id', foto.id);
    logAdminError('toggle destacar foto', error);

    if (!error) {
      logAuditEvent({
        action: nextFeatured ? 'DESTACAR_FOTO' : 'QUITAR_DESTACADO_FOTO',
        entity: 'galeria',
        entity_id: foto.id,
        details: { titulo: foto.title },
        user: { id: user?.id, email: user?.email, full_name: profile?.full_name },
      });
      await fetchFotos();
    }
  };

  const filteredFotos =
    activeFilter === 'Todas'
      ? fotos
      : fotos.filter((f) => {
          const cat = f.category || f.event_name;
          return cat === activeFilter;
        });

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Gestión de Galería</h1>
          <p className="admin-page-subtitle">
            Subí fotos por categoría (Primera, Reserva, Femenino) y gestioná el archivo de Fotos
            Históricas del club
          </p>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmDelete !== null}
        title="Eliminar foto"
        message="¿Estás seguro de eliminar esta foto? Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (confirmDelete) handleDelete(confirmDelete);
        }}
        onCancel={() => setConfirmDelete(null)}
      />

      {/* Upload form */}
      <div className="admin-card" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="admin-card-header">
          <h2 className="admin-card-title">
            <span style={{ marginRight: '8px' }}>📸</span> Agregar nueva foto
          </h2>
        </div>
        <div className="admin-card-body">
          <div className="admin-form-row">
            <div>
              <label className="form-label">
                Categoría / División <span style={{ color: 'var(--color-primary)' }}>*</span>
              </label>
              {isDelegado && delegatedCategory ? (
                <input
                  type="text"
                  className="admin-input"
                  value={targetGalleryCategory}
                  disabled
                  style={{ background: 'var(--color-surface-2)', fontWeight: 700 }}
                />
              ) : (
                <select
                  className="admin-select"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                >
                  {CATEGORIAS_GALERIA.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.icon} {cat.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="form-label">Título o descripción principal</label>
              <input
                className="admin-input"
                placeholder={
                  form.category === 'Fotos Históricas'
                    ? 'Ej: Primer equipo campeón provincial 1978'
                    : 'Ej: Festejo de gol frente a San Martín'
                }
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>
          </div>

          <div className="admin-form-row" style={{ marginTop: 'var(--space-3)' }}>
            {form.category === 'Fotos Históricas' ? (
              <div
                style={{
                  background: '#fef3c7',
                  border: '1px solid #fde68a',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-3)',
                }}
              >
                <label className="form-label" style={{ color: '#92400e', fontWeight: 600 }}>
                  <Calendar size={14} style={{ display: 'inline', marginRight: 4 }} />
                  Año / Década / Época Histórica
                </label>
                <input
                  className="admin-input"
                  style={{ background: '#fff' }}
                  placeholder="Ej: 1982, 1994, Década del 70, Fundación..."
                  value={form.year}
                  onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))}
                />
                <span
                  style={{ fontSize: '11px', color: '#b45309', marginTop: 4, display: 'block' }}
                >
                  Aparecerá destacado en la pestaña "Fotos Históricas" de la galería pública.
                </span>
              </div>
            ) : (
              <div>
                <label className="form-label">Año / Temporada (opcional)</label>
                <input
                  className="admin-input"
                  placeholder="Ej: 2025, 2026"
                  value={form.year}
                  onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))}
                />
              </div>
            )}

            <div>
              <label className="form-label">Detalle de Evento / Partido (opcional)</label>
              <input
                className="admin-input"
                placeholder="Ej: Torneo Clausura - Fecha 4"
                value={form.event_name}
                onChange={(e) => setForm((f) => ({ ...f, event_name: e.target.value }))}
              />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 'var(--space-4)',
              alignItems: 'flex-end',
              flexWrap: 'wrap',
              marginTop: 'var(--space-3)',
            }}
          >
            <div style={{ flex: 1 }}>
              <label className="form-label">Subir archivo de imagen</label>
              <input
                type="file"
                accept="image/*"
                onChange={handleUploadFile}
                style={{ fontSize: 'var(--text-sm)' }}
              />
              {uploading && (
                <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
                  Subiendo...
                </span>
              )}
            </div>
            <div style={{ flex: 1 }}>
              <label className="form-label">O ingresar URL directa</label>
              <input
                className="admin-input"
                placeholder="https://..."
                value={form.image_url}
                onChange={(e) => setForm((f) => ({ ...f, image_url: e.target.value }))}
              />
            </div>
          </div>

          {form.image_url && (
            <div
              style={{
                marginTop: 'var(--space-3)',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <img
                src={form.image_url}
                alt="Preview"
                style={{
                  height: 100,
                  width: 140,
                  objectFit: 'cover',
                  borderRadius: 'var(--radius-md)',
                }}
              />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                Vista previa de la imagen cargada
              </span>
            </div>
          )}

          <button
            className="btn btn-primary"
            style={{ marginTop: 'var(--space-4)' }}
            onClick={handleAdd}
          >
            Agregar a galería
          </button>
        </div>
      </div>

      {/* Filtros de la Galería */}
      <div
        style={{ marginBottom: 'var(--space-4)', display: 'flex', gap: '8px', flexWrap: 'wrap' }}
      >
        {isDelegado && delegatedCategory ? (
          <button className="btn btn-sm btn-primary" style={{ cursor: 'default' }}>
            🛡️ {targetGalleryCategory} ({filteredFotos.length})
          </button>
        ) : (
          <>
            <button
              className={`btn btn-sm ${activeFilter === 'Todas' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveFilter('Todas')}
            >
              Todas ({fotos.length})
            </button>
            {CATEGORIAS_GALERIA.map((cat) => {
              const count = fotos.filter((f) => (f.category || f.event_name) === cat.id).length;
              return (
                <button
                  key={cat.id}
                  className={`btn btn-sm ${activeFilter === cat.id ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setActiveFilter(cat.id)}
                >
                  <span>{cat.icon}</span> {cat.label} ({count})
                </button>
              );
            })}
          </>
        )}
      </div>

      {/* Grid de fotos */}
      <div className="admin-card">
        <div
          className="admin-card-header"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <h2 className="admin-card-title">
            Fotos {activeFilter !== 'Todas' ? `— ${activeFilter}` : ''} ({filteredFotos.length})
          </h2>
        </div>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
            <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
          </div>
        ) : filteredFotos.length === 0 ? (
          <div className="admin-empty">
            <div className="admin-empty-icon">
              <Image size={40} />
            </div>
            <p className="admin-empty-text">No hay fotos registradas en esta categoría.</p>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: 'var(--space-4)',
              padding: 'var(--space-4)',
            }}
          >
            {filteredFotos.map((foto) => {
              const cat = foto.category || foto.event_name || 'General';
              const isHistorical = cat === 'Fotos Históricas';

              return (
                <div
                  key={foto.id}
                  style={{
                    borderRadius: 'var(--radius-lg)',
                    overflow: 'hidden',
                    border: foto.is_featured
                      ? '2px solid #f59e0b'
                      : isHistorical
                        ? '2px solid #b45309'
                        : '1px solid #e2e8f0',
                    background: '#fff',
                    position: 'relative',
                    boxShadow: 'var(--shadow-sm)',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <div style={{ position: 'relative' }}>
                    <img
                      src={foto.image_url}
                      alt={foto.title ?? ''}
                      style={{
                        width: '100%',
                        height: 160,
                        objectFit: 'cover',
                        display: 'block',
                        filter: isHistorical ? 'sepia(0.2)' : 'none',
                      }}
                    />
                    {/* Badge de Categoría */}
                    <span
                      style={{
                        position: 'absolute',
                        top: 8,
                        left: 8,
                        background: isHistorical
                          ? 'rgba(180, 83, 9, 0.9)'
                          : 'rgba(15, 23, 42, 0.8)',
                        color: '#fff',
                        fontSize: '10px',
                        fontWeight: 600,
                        padding: '3px 8px',
                        borderRadius: '12px',
                        backdropFilter: 'blur(4px)',
                      }}
                    >
                      {isHistorical ? '📜 Histórica' : cat}
                    </span>

                    {/* Badge de Año si existe */}
                    {foto.year && (
                      <span
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          background: '#fef3c7',
                          color: '#92400e',
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '8px',
                          border: '1px solid #fde68a',
                        }}
                      >
                        {foto.year}
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      padding: 'var(--space-3)',
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 'var(--text-sm)',
                        fontWeight: 600,
                        color: 'var(--color-text)',
                        marginBottom: '4px',
                      }}
                    >
                      {foto.title || 'Sin título'}
                    </div>

                    {foto.event_name && foto.event_name !== cat && (
                      <div
                        style={{
                          fontSize: '11px',
                          color: 'var(--color-text-muted)',
                          marginBottom: '8px',
                        }}
                      >
                        {foto.event_name}
                      </div>
                    )}

                    <div
                      style={{
                        marginTop: 'auto',
                        display: 'flex',
                        gap: 'var(--space-2)',
                        paddingTop: '8px',
                      }}
                    >
                      <button
                        onClick={() => toggleFeatured(foto)}
                        style={{
                          flex: 1,
                          fontSize: '11px',
                          padding: '6px',
                          border: 'none',
                          borderRadius: 6,
                          cursor: 'pointer',
                          background: foto.is_featured ? '#fef3c7' : '#f1f5f9',
                          color: foto.is_featured ? '#92400e' : '#475569',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '4px',
                        }}
                      >
                        <Star
                          size={12}
                          fill={foto.is_featured ? '#f59e0b' : 'none'}
                          color="#f59e0b"
                        />
                        {foto.is_featured ? 'Destacada' : 'Destacar'}
                      </button>
                      <button
                        onClick={() => setConfirmDelete(foto.id)}
                        aria-label="Eliminar foto"
                        style={{
                          fontSize: '11px',
                          padding: '6px 10px',
                          border: 'none',
                          borderRadius: 6,
                          cursor: 'pointer',
                          background: '#fee2e2',
                          color: '#7f1d1d',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
