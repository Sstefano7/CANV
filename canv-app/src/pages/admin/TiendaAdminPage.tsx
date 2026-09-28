import { useEffect, useState, useCallback } from 'react';
import { db } from '../../lib/db';
import { logAdminError } from '../../lib/adminUtils';
import ImageUpload from '../../components/admin/ImageUpload';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { Settings, X } from '../../icons';
import './Admin.css';

interface Producto {
  id: string;
  name: string;
  description?: string;
  price: number;
  image_url?: string;
  category: string;
  is_available: boolean;
  whatsapp_link?: string;
  sort_order: number;
  created_at: string;
}

const CATEGORIAS = ['camisetas', 'shorts', 'accesorios'];
const EMPTY = {
  name: '',
  description: '',
  price: '',
  image_url: '',
  category: 'camisetas',
  is_available: true,
  whatsapp_link: '',
  sort_order: '0',
};

export default function TiendaAdminPage() {
  const { toast } = useToast();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<typeof EMPTY>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const fetchProductos = useCallback(async () => {
    setLoading(true);
    const { data, error } = await db
      .from('productos')
      .select('*')
      .order('sort_order')
      .order('name');
    logAdminError('cargar productos', error);
    if (data) setProductos(data as Producto[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchProductos();
  }, [fetchProductos]);

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast('El nombre es obligatorio.', 'error');
      return;
    }
    if (form.whatsapp_link && !form.whatsapp_link.startsWith('https://wa.me/')) {
      toast('El link de WhatsApp debe empezar con https://wa.me/...', 'error');
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name,
      description: form.description || null,
      price: Number(form.price),
      image_url: form.image_url || null,
      category: form.category,
      is_available: form.is_available,
      whatsapp_link: form.whatsapp_link || null,
      sort_order: Number(form.sort_order) || 0,
    };
    let error;
    if (editing) {
      ({ error } = await db.from('productos').update(payload).eq('id', editing));
    } else {
      ({ error } = await db.from('productos').insert(payload));
    }
    logAdminError('guardar producto', error);
    if (error) toast('Error al guardar el producto.', 'error');
    else toast(editing ? 'Producto actualizado.' : 'Producto creado.', 'success');
    setShowForm(false);
    setEditing(null);
    setSaving(false);
    setForm(EMPTY);
    await fetchProductos();
  };

  const handleDelete = async (id: string) => {
    const { error } = await db.from('productos').delete().eq('id', id);
    logAdminError('eliminar producto', error);
    if (error) toast('Error al eliminar el producto.', 'error');
    else toast('Producto eliminado.', 'success');
    await fetchProductos();
    setConfirmDelete(null);
  };

  const toggleAvailable = async (p: Producto) => {
    const { error } = await db
      .from('productos')
      .update({ is_available: !p.is_available })
      .eq('id', p.id);
    logAdminError('toggle disponible producto', error);
    await fetchProductos();
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Gestión de Tienda</h1>
          <p className="admin-page-subtitle">Administrá los productos del club</p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => {
            setForm(EMPTY);
            setEditing(null);
            setShowForm(true);
          }}
        >
          + Agregar producto
        </button>
      </div>

      <ConfirmDialog
        isOpen={confirmDelete !== null}
        title="Eliminar producto"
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
              maxWidth: '560px',
              padding: 'var(--space-6)',
              border: '1px solid var(--color-border, #e2e8f0)',
              boxShadow: 'var(--shadow-xl)',
            }}
          >
            <h2 style={{ fontWeight: 800, marginBottom: 'var(--space-5)' }}>
              {editing ? 'Editar producto' : 'Nuevo producto'}
            </h2>
            <div className="admin-form-row">
              <div>
                <label className="form-label">Nombre *</label>
                <input
                  className="admin-input"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div>
                <label className="form-label">Categoría</label>
                <select
                  className="admin-select"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                >
                  {CATEGORIAS.map((c) => (
                    <option key={c} value={c}>
                      {c.charAt(0).toUpperCase() + c.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="admin-form-row">
              <div>
                <label className="form-label">Precio ($)</label>
                <input
                  className="admin-input"
                  type="number"
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                  min={0}
                />
              </div>
              <div>
                <label className="form-label">Orden</label>
                <input
                  className="admin-input"
                  type="number"
                  value={form.sort_order}
                  onChange={(e) => setForm((f) => ({ ...f, sort_order: e.target.value }))}
                  min={0}
                />
              </div>
            </div>
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <label className="form-label">Descripción</label>
              <input
                className="admin-input"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <ImageUpload
                bucket="tienda"
                value={form.image_url}
                onChange={(url) => setForm((f) => ({ ...f, image_url: url }))}
                label="URL de imagen"
              />
            </div>
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <label className="form-label">Link de WhatsApp</label>
              <input
                className="admin-input"
                value={form.whatsapp_link}
                onChange={(e) => setForm((f) => ({ ...f, whatsapp_link: e.target.value }))}
                placeholder="https://wa.me/..."
              />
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
                checked={form.is_available}
                onChange={(e) => setForm((f) => ({ ...f, is_available: e.target.checked }))}
              />
              <span style={{ fontWeight: 600 }}>Disponible para la venta</span>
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
        {loading ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
            <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Categoría</th>
                  <th>Precio</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {productos.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                        {p.image_url && (
                          <img
                            src={p.image_url}
                            alt=""
                            style={{
                              width: 40,
                              height: 40,
                              objectFit: 'cover',
                              borderRadius: 6,
                              flexShrink: 0,
                            }}
                          />
                        )}
                        <div>
                          <div style={{ fontWeight: 700 }}>{p.name}</div>
                          {p.description && (
                            <div
                              style={{
                                fontSize: 'var(--text-xs)',
                                color: 'var(--color-text-muted)',
                              }}
                            >
                              {p.description}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>{p.category}</td>
                    <td style={{ fontWeight: 700 }}>${p.price.toLocaleString('es-AR')}</td>
                    <td>
                      <span
                        className={`status-badge ${p.is_available ? 'status-badge--aprobado' : 'status-badge--rechazado'}`}
                      >
                        {p.is_available ? 'Disponible' : 'No disponible'}
                      </span>
                    </td>
                    <td>
                      <div className="admin-action-btns">
                        <button
                          className="btn-edit"
                          onClick={() => {
                            setForm({
                              name: p.name,
                              description: p.description ?? '',
                              price: p.price.toString(),
                              image_url: p.image_url ?? '',
                              category: p.category,
                              is_available: p.is_available,
                              whatsapp_link: p.whatsapp_link ?? '',
                              sort_order: p.sort_order.toString(),
                            });
                            setEditing(p.id);
                            setShowForm(true);
                          }}
                          title="Editar"
                        >
                          <Settings size={14} />
                        </button>
                        <button
                          onClick={() => toggleAvailable(p)}
                          style={{
                            fontSize: '12px',
                            padding: '4px 8px',
                            border: 'none',
                            borderRadius: 4,
                            cursor: 'pointer',
                            background: p.is_available ? '#fee2e2' : '#dcfce7',
                            color: p.is_available ? '#7f1d1d' : '#14532d',
                            fontWeight: 700,
                          }}
                        >
                          {p.is_available ? 'Pausar' : 'Activar'}
                        </button>
                        <button
                          className="btn-delete"
                          onClick={() => setConfirmDelete(p.id)}
                          title="Eliminar"
                        >
                          <X size={14} />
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
