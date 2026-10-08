import { useEffect, useState, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../lib/db';
import { sanitizeArticleHtml } from '../../lib/sanitizeArticleHtml';
import { logAdminError } from '../../lib/adminUtils';
import { logAuditEvent } from '../../lib/auditService';
import ImageUpload from '../../components/admin/ImageUpload';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { Newspaper, Trash2 } from '../../icons';
import './Admin.css';

interface Noticia {
  id: string;
  title: string;
  slug: string;
  excerpt?: string;
  content: string;
  image_url?: string;
  category: string;
  is_published: boolean;
  is_featured: boolean;
  published_at?: string;
  created_at: string;
}

const CATEGORIAS = [
  'Institucional',
  'Primera División',
  'Reserva Sub-25',
  'Femenino',
  'Pre-Veteranos',
  'Social',
];

const EMPTY: Partial<Noticia> = {
  title: '',
  slug: '',
  excerpt: '',
  content: '',
  image_url: '',
  category: 'Institucional',
  is_published: false,
  is_featured: false,
};

export default function NoticiasAdminPage() {
  const { toast } = useToast();
  const { user, isDelegado, delegatedCategory } = useAuth();
  const [noticias, setNoticias] = useState<Noticia[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Partial<Noticia>>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  // Mapear categoría delegada a la lista de categorías de noticias
  const targetNewsCategory = useMemo(() => {
    if (!delegatedCategory) return 'Institucional';
    const s = delegatedCategory.toLowerCase();
    if (s.includes('femenino')) return 'Femenino';
    if (s.includes('reserva') || s.includes('sub25')) return 'Reserva Sub-25';
    if (s.includes('veteran')) return 'Pre-Veteranos';
    return 'Primera División';
  }, [delegatedCategory]);

  const visibleNoticias = useMemo(() => {
    if (isDelegado && delegatedCategory) {
      return noticias.filter((n) => {
        const c1 = (n.category || '').toLowerCase();
        const t = targetNewsCategory.toLowerCase();
        return c1 === t || c1.includes(t) || t.includes(c1);
      });
    }
    return noticias;
  }, [noticias, isDelegado, delegatedCategory, targetNewsCategory]);

  const fetchNoticias = useCallback(async () => {
    setLoading(true);
    const { data, error } = await db
      .from('noticias')
      .select('*')
      .order('created_at', { ascending: false });
    logAdminError('cargar noticias', error);
    if (data) setNoticias(data as Noticia[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchNoticias();
  }, [fetchNoticias]);

  const openCreate = () => {
    setForm({
      ...EMPTY,
      category: isDelegado && delegatedCategory ? targetNewsCategory : 'Institucional',
    });
    setEditing(null);
    setShowForm(true);
  };

  const openEdit = (n: Noticia) => {
    setForm(n);
    setEditing(n.id);
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.title?.trim()) {
      toast('El título es obligatorio.', 'error');
      return;
    }
    setSaving(true);

    try {
      const slugGenerated =
        form.title
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-') +
        '-' +
        Date.now().toString().slice(-6);

      const payload = {
        title: form.title.trim(),
        slug: form.slug?.trim() || slugGenerated,
        excerpt: form.excerpt?.trim() || null,
        content: sanitizeArticleHtml(form.content || ''),
        image_url: form.image_url?.trim() || null,
        category:
          isDelegado && delegatedCategory ? targetNewsCategory : (form.category ?? 'Institucional'),
        is_published: form.is_published ?? false,
        is_featured: form.is_featured ?? false,
        published_at: form.is_published ? form.published_at || new Date().toISOString() : null,
      };

      let error;
      if (editing) {
        ({ error } = await db.from('noticias').update(payload).eq('id', editing));
      } else {
        ({ error } = await db.from('noticias').insert(payload));
      }

      if (error) {
        logAdminError('guardar noticia', error);
        toast(typeof error === 'string' ? error : 'Error al guardar la noticia.', 'error');
        return;
      }

      toast(editing ? 'Noticia actualizada.' : 'Noticia creada.', 'success');
      logAuditEvent({
        action: editing ? 'EDITAR_NOTICIA' : 'CREAR_NOTICIA',
        entity: 'noticias',
        entity_id: editing || null,
        details: {
          titulo: payload.title,
          categoria: payload.category,
          publicada: payload.is_published,
          destacada: payload.is_featured,
        },
        user,
      });
      setShowForm(false);
      setForm(EMPTY);
      setEditing(null);
      await fetchNoticias();
    } catch (err) {
      console.error('Error al guardar noticia:', err);
      toast('Error inesperado al guardar la noticia.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (n: Noticia) => {
    const { error } = await db
      .from('noticias')
      .update({
        is_published: !n.is_published,
        published_at: !n.is_published ? new Date().toISOString() : null,
      })
      .eq('id', n.id);
    logAdminError('toggle publicar noticia', error);
    if (!error) {
      logAuditEvent({
        action: !n.is_published ? 'PUBLICAR_NOTICIA' : 'DESPUBLICAR_NOTICIA',
        entity: 'noticias',
        entity_id: n.id,
        details: {
          titulo: n.title,
          categoria: n.category,
        },
        user,
      });
    }
    await fetchNoticias();
  };

  const handleDelete = async (id: string) => {
    const deletedItem = noticias.find((item) => item.id === id);
    const { error } = await db.from('noticias').delete().eq('id', id);
    logAdminError('eliminar noticia', error);
    if (error) {
      toast('Error al eliminar la noticia.', 'error');
    } else {
      toast('Noticia eliminada.', 'success');
      logAuditEvent({
        action: 'ELIMINAR_NOTICIA',
        entity: 'noticias',
        entity_id: id,
        details: {
          titulo: deletedItem?.title || id,
          categoria: deletedItem?.category,
        },
        user,
      });
    }
    await fetchNoticias();
    setConfirmDelete(null);
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">
            Gestión de Noticias {isDelegado && delegatedCategory ? `— ${delegatedCategory}` : ''}
          </h1>
          <p className="admin-page-subtitle">
            {isDelegado && delegatedCategory
              ? `Creá, editá y publicá noticias exclusivas para ${delegatedCategory}`
              : 'Creá, editá y publicá noticias del club'}
          </p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          + Nueva noticia
        </button>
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
              maxWidth: '700px',
              padding: 'var(--space-6)',
              position: 'relative',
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
              {editing ? 'Editar noticia' : 'Nueva noticia'}
            </h2>

            <div className="admin-form-row">
              <div>
                <label className="form-label">Título *</label>
                <input
                  className="admin-input"
                  value={form.title ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Título de la noticia"
                />
              </div>
              <div>
                <label className="form-label">Categoría</label>
                {isDelegado && delegatedCategory ? (
                  <input
                    type="text"
                    className="admin-input"
                    value={targetNewsCategory}
                    disabled
                    style={{ background: 'var(--color-surface-2)', fontWeight: 700 }}
                  />
                ) : (
                  <select
                    className="admin-select"
                    value={form.category ?? 'Institucional'}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  >
                    {CATEGORIAS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div style={{ marginBottom: 'var(--space-4)' }}>
              <label className="form-label">Resumen / Excerpt</label>
              <input
                className="admin-input"
                value={form.excerpt ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))}
                placeholder="Breve descripción..."
              />
            </div>

            <div style={{ marginBottom: 'var(--space-4)' }}>
              <ImageUpload
                bucket="noticias"
                value={form.image_url ?? ''}
                onChange={(url) => setForm((f) => ({ ...f, image_url: url }))}
                label="URL de imagen"
              />
            </div>

            <div style={{ marginBottom: 'var(--space-4)' }}>
              <label className="form-label">Contenido</label>
              <textarea
                className="admin-input"
                style={{ minHeight: '200px', resize: 'vertical', fontFamily: 'monospace' }}
                value={form.content ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                placeholder="Contenido completo de la noticia..."
              />
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-4)', marginBottom: 'var(--space-5)' }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-2)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={form.is_published ?? false}
                  onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))}
                />
                <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>Publicar</span>
              </label>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-2)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={form.is_featured ?? false}
                  onChange={(e) => setForm((f) => ({ ...f, is_featured: e.target.checked }))}
                />
                <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>Destacada</span>
              </label>
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? (
                  <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                ) : (
                  'Guardar'
                )}
              </button>
              <button
                className="btn btn-outline"
                onClick={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ConfirmDialog para eliminar */}
      <ConfirmDialog
        isOpen={confirmDelete !== null}
        title="Eliminar noticia"
        message="¿Estás seguro? Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (confirmDelete) handleDelete(confirmDelete);
        }}
        onCancel={() => setConfirmDelete(null)}
      />

      <div className="admin-card">
        {loading ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
            <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
          </div>
        ) : visibleNoticias.length === 0 ? (
          <div className="admin-empty">
            <div className="admin-empty-icon">
              <Newspaper size={40} />
            </div>
            <p className="admin-empty-text">
              {isDelegado && delegatedCategory
                ? `No hay noticias todavía para ${delegatedCategory}`
                : 'No hay noticias todavía'}
            </p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Noticia</th>
                  <th>Categoría</th>
                  <th>Estado</th>
                  <th>Fecha</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibleNoticias.map((n) => (
                  <tr key={n.id}>
                    <td>
                      <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                        {n.image_url && (
                          <img
                            src={n.image_url}
                            alt=""
                            style={{
                              width: 48,
                              height: 36,
                              objectFit: 'cover',
                              borderRadius: 4,
                              flexShrink: 0,
                            }}
                          />
                        )}
                        <div>
                          <div style={{ fontWeight: 700 }}>{n.title}</div>
                          {n.is_featured && (
                            <span
                              className="status-badge status-badge--aprobado"
                              style={{ fontSize: '10px' }}
                            >
                              Destacada
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>{n.category}</td>
                    <td>
                      <span
                        className={`status-badge ${n.is_published ? 'status-badge--aprobado' : 'status-badge--pendiente'}`}
                      >
                        {n.is_published ? 'Publicada' : 'Borrador'}
                      </span>
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                      {new Date(n.created_at).toLocaleDateString('es-AR')}
                    </td>
                    <td>
                      <div className="admin-action-btns">
                        <button
                          className="btn-edit"
                          onClick={() => openEdit(n)}
                          aria-label="Editar noticia"
                        >
                          Editar
                        </button>
                        <button
                          className={n.is_published ? 'btn-reject' : 'btn-approve'}
                          onClick={() => togglePublish(n)}
                          aria-label={n.is_published ? 'Despublicar' : 'Publicar'}
                        >
                          {n.is_published ? 'Despublicar' : 'Publicar'}
                        </button>
                        <button
                          className="btn-delete"
                          onClick={() => setConfirmDelete(n.id)}
                          aria-label="Eliminar noticia"
                        >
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
