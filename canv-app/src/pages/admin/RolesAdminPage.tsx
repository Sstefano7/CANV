import { useEffect, useState, useCallback, useMemo } from 'react';
import { db } from '../../lib/db';
import { useAuth } from '../../context/AuthContext';
import { logAuditEvent } from '../../lib/auditService';
import { useToast } from '../../components/admin/AdminToast';
import AdminModal from '../../components/admin/AdminModal';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { Shield, Plus, Trash2, Edit } from '../../icons';
import {
  fetchDelegatedRoles,
  saveDelegatedRole,
  deleteDelegatedRole,
  DELEGATE_CATEGORIES,
  DEFAULT_DELEGATE_PERMISSIONS,
  type DelegatedRole,
  type DelegatedCategory,
  type DelegatedPermissions,
} from '../../lib/delegatesService';
import './Admin.css';

interface UserCandidate {
  id: string;
  full_name: string;
  email?: string;
  dni?: string;
  role: string;
}

export default function RolesAdminPage() {
  const { isSuperAdmin, user: currentUser } = useAuth();
  const { toast } = useToast();

  const [rolesMap, setRolesMap] = useState<Record<string, DelegatedRole>>({});
  const [candidates, setCandidates] = useState<UserCandidate[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal de Asignar / Editar Delegado
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Formulario
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<DelegatedCategory>('Primera División');
  const [roleTitle, setRoleTitle] = useState('Delegado Primera División');
  const [permissions, setPermissions] = useState<DelegatedPermissions>(
    DEFAULT_DELEGATE_PERMISSIONS,
  );
  const [userSearch, setUserSearch] = useState('');

  // Diálogo de Confirmación para Revocar
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [map, usersRes] = await Promise.all([
        fetchDelegatedRoles(),
        db
          .from('profiles')
          .select('id, full_name, email, dni, role')
          .order('full_name', { ascending: true }),
      ]);
      setRolesMap(map || {});
      if (usersRes.data) {
        setCandidates(usersRes.data as UserCandidate[]);
      }
    } catch (err) {
      console.error('Error loading roles data:', err);
      toast('Error al cargar la información de roles.', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Lista de delegados activos
  const activeDelegates = useMemo(() => Object.values(rolesMap), [rolesMap]);

  // Manejar cambio de categoría para sugerir título
  const handleCategoryChange = (cat: DelegatedCategory) => {
    setSelectedCategory(cat);
    setRoleTitle(`Delegado ${cat}`);
  };

  const openCreateModal = () => {
    setEditingUserId(null);
    setSelectedUserId('');
    setSelectedCategory('Primera División');
    setRoleTitle('Delegado Primera División');
    setPermissions(DEFAULT_DELEGATE_PERMISSIONS);
    setUserSearch('');
    setModalOpen(true);
  };

  const openEditModal = (delegate: DelegatedRole) => {
    setEditingUserId(delegate.userId);
    setSelectedUserId(delegate.userId);
    setSelectedCategory(delegate.category);
    setRoleTitle(delegate.roleTitle || `Delegado ${delegate.category}`);
    setPermissions(delegate.permissions || DEFAULT_DELEGATE_PERMISSIONS);
    setUserSearch('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) {
      toast('Por favor, seleccioná un usuario registrado.', 'error');
      return;
    }

    const candidate = candidates.find((c) => c.id === selectedUserId);
    const existing = rolesMap[selectedUserId];

    const roleToSave: DelegatedRole = {
      userId: selectedUserId,
      userFullName: candidate?.full_name || existing?.userFullName || 'Usuario',
      userEmail: candidate?.email || existing?.userEmail || '',
      category: selectedCategory,
      roleTitle: roleTitle.trim() || `Delegado ${selectedCategory}`,
      permissions,
      assignedAt: existing?.assignedAt || new Date().toISOString(),
      assignedBy: currentUser?.email || 'Superadmin',
    };

    setSaving(true);
    try {
      await saveDelegatedRole(roleToSave);
      toast(`Rol asignado correctamente a ${roleToSave.userFullName}.`, 'success');
      logAuditEvent({
        action: 'ASIGNAR_ROL_DELEGADO',
        entity: 'profiles',
        entity_id: roleToSave.userId,
        details: {
          usuario: roleToSave.userFullName,
          email: roleToSave.userEmail,
          categoria: roleToSave.category,
          titulo_rol: roleToSave.roleTitle,
        },
        user: currentUser,
      });
      setModalOpen(false);
      await loadData();
    } catch (err) {
      console.error('Error saving delegated role:', err);
      toast('Error al guardar el rol delegado.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeConfirm = async () => {
    if (!confirmRevoke) return;
    const del = rolesMap[confirmRevoke];
    try {
      await deleteDelegatedRole(confirmRevoke);
      toast(`Rol de delegado revocado para ${del?.userFullName || 'el usuario'}.`, 'success');
      logAuditEvent({
        action: 'REVOCAR_ROL_DELEGADO',
        entity: 'profiles',
        entity_id: confirmRevoke,
        details: {
          usuario: del?.userFullName,
          email: del?.userEmail,
          categoria: del?.category,
        },
        user: currentUser,
      });
      setConfirmRevoke(null);
      await loadData();
    } catch (err) {
      console.error('Error revoking role:', err);
      toast('Error al revocar el rol.', 'error');
    }
  };

  // Filtrar candidatos para el selector
  const filteredCandidates = useMemo(() => {
    if (!userSearch.trim()) return candidates.slice(0, 30);
    const q = userSearch.toLowerCase();
    return candidates
      .filter(
        (c) =>
          c.full_name?.toLowerCase().includes(q) ||
          c.email?.toLowerCase().includes(q) ||
          c.dni?.includes(q),
      )
      .slice(0, 30);
  }, [candidates, userSearch]);

  if (!isSuperAdmin) {
    return (
      <div className="admin-page">
        <div className="empty-state" style={{ paddingTop: 'var(--space-12)' }}>
          <div className="empty-state-icon" style={{ display: 'flex', justifyContent: 'center' }}>
            <Shield size={44} color="#ef4444" />
          </div>
          <h2 className="empty-state-title">Acceso Restringido a Superadmin</h2>
          <p className="empty-state-text">
            La creación y administración de roles delegados está reservada exclusivamente a la
            máxima autoridad del club.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page">
      {/* Encabezado */}
      <div className="admin-page-header">
        <div>
          <h1
            className="admin-page-title"
            style={{ display: 'flex', alignItems: 'center', gap: '10px' }}
          >
            <Shield size={24} color="var(--color-primary)" />
            Gestión de Roles y Delegados de Categoría
          </h1>
          <p className="admin-page-subtitle">
            Asigná delegados para que gestionen fixture, resultados, posiciones, fotos y noticias de
            su categoría sin acceso a datos sensibles.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="btn btn-primary"
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
        >
          <Plus size={16} />
          Asignar Nuevo Delegado
        </button>
      </div>

      {/* Resumen de Categorías */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: 'var(--space-4)',
          marginBottom: 'var(--space-6)',
        }}
      >
        {DELEGATE_CATEGORIES.map((cat) => {
          const delegatesInCat = activeDelegates.filter((d) => d.category === cat.id);
          const hasDelegates = delegatesInCat.length > 0;

          return (
            <div
              key={cat.id}
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-4)',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
              >
                <span style={{ fontSize: '1.4rem' }}>{cat.icon}</span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: hasDelegates
                      ? 'rgba(34, 197, 94, 0.12)'
                      : 'rgba(148, 163, 184, 0.15)',
                    color: hasDelegates ? '#16a34a' : 'var(--color-text-muted)',
                  }}
                >
                  {hasDelegates
                    ? `${delegatesInCat.length} asignado${delegatesInCat.length > 1 ? 's' : ''}`
                    : 'Sin delegado'}
                </span>
              </div>
              <div
                style={{
                  marginTop: 'var(--space-2)',
                  fontWeight: 700,
                  fontSize: '0.92rem',
                  color: 'var(--color-text-primary)',
                }}
              >
                {cat.label}
              </div>
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--color-text-muted)',
                  marginTop: '2px',
                  lineHeight: 1.3,
                }}
              >
                {cat.description}
              </div>

              {hasDelegates && (
                <div
                  style={{
                    marginTop: 'var(--space-3)',
                    borderTop: '1px solid var(--color-border)',
                    paddingTop: '6px',
                  }}
                >
                  {delegatesInCat.map((d) => (
                    <div
                      key={d.userId}
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        color: 'var(--color-text-secondary)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      👤 {d.userFullName}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Tabla de Delegados Activos */}
      <div className="admin-card">
        <div className="admin-card-header">
          <h2 className="admin-card-title">
            Delegados con Permisos Activos ({activeDelegates.length})
          </h2>
        </div>
        <div className="admin-card-body" style={{ padding: 0 }}>
          {loading ? (
            <div
              style={{
                padding: 'var(--space-8)',
                textAlign: 'center',
                color: 'var(--color-text-muted)',
              }}
            >
              Cargando roles delegados...
            </div>
          ) : activeDelegates.length === 0 ? (
            <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
              <div style={{ fontSize: '2rem', marginBottom: '8px' }}>📋</div>
              <div style={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                No hay delegados asignados todavía
              </div>
              <p
                style={{
                  fontSize: '0.82rem',
                  color: 'var(--color-text-muted)',
                  maxWidth: '420px',
                  margin: '4px auto 16px',
                }}
              >
                Podés tomar a cualquier usuario registrado del club y darle acceso exclusivo a una
                categoría (ej. Delegado Primera División).
              </p>
              <button type="button" onClick={openCreateModal} className="btn btn-primary btn-sm">
                + Asignar Primer Delegado
              </button>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Usuario Delegado</th>
                    <th>Categoría Asignada</th>
                    <th>Título del Rol</th>
                    <th>Módulos Habilitados</th>
                    <th>Asignado Por</th>
                    <th style={{ textAlign: 'right' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {activeDelegates.map((del) => (
                    <tr key={del.userId}>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                          {del.userFullName}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)' }}>
                          {del.userEmail || 'Sin email registrado'}
                        </div>
                      </td>
                      <td>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 10px',
                            borderRadius: '999px',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            background:
                              del.category === 'Primera División'
                                ? 'rgba(37, 99, 235, 0.12)'
                                : del.category === 'Reserva Sub-25'
                                  ? 'rgba(16, 185, 129, 0.12)'
                                  : del.category === 'Primera División Femenino'
                                    ? 'rgba(236, 72, 153, 0.12)'
                                    : 'rgba(245, 158, 11, 0.12)',
                            color:
                              del.category === 'Primera División'
                                ? '#2563eb'
                                : del.category === 'Reserva Sub-25'
                                  ? '#10b981'
                                  : del.category === 'Primera División Femenino'
                                    ? '#ec4899'
                                    : '#f59e0b',
                          }}
                        >
                          {del.category}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600, fontSize: '0.82rem' }}>{del.roleTitle}</td>
                      <td>
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '4px',
                            maxWidth: '320px',
                          }}
                        >
                          {del.permissions.matches && (
                            <span
                              style={{
                                fontSize: '0.7rem',
                                padding: '2px 6px',
                                background: 'var(--color-surface-2)',
                                borderRadius: '4px',
                              }}
                            >
                              Fixture
                            </span>
                          )}
                          {del.permissions.standings && (
                            <span
                              style={{
                                fontSize: '0.7rem',
                                padding: '2px 6px',
                                background: 'var(--color-surface-2)',
                                borderRadius: '4px',
                              }}
                            >
                              Posiciones
                            </span>
                          )}
                          {del.permissions.scorers && (
                            <span
                              style={{
                                fontSize: '0.7rem',
                                padding: '2px 6px',
                                background: 'var(--color-surface-2)',
                                borderRadius: '4px',
                              }}
                            >
                              Goleadores
                            </span>
                          )}
                          {del.permissions.cards && (
                            <span
                              style={{
                                fontSize: '0.7rem',
                                padding: '2px 6px',
                                background: 'rgba(234, 179, 8, 0.15)',
                                color: '#854d0e',
                                borderRadius: '4px',
                                fontWeight: 600,
                              }}
                            >
                              Tarjetas
                            </span>
                          )}
                          {del.permissions.roster && (
                            <span
                              style={{
                                fontSize: '0.7rem',
                                padding: '2px 6px',
                                background: 'var(--color-surface-2)',
                                borderRadius: '4px',
                              }}
                            >
                              Plantel
                            </span>
                          )}
                          {del.permissions.news && (
                            <span
                              style={{
                                fontSize: '0.7rem',
                                padding: '2px 6px',
                                background: 'var(--color-surface-2)',
                                borderRadius: '4px',
                              }}
                            >
                              Noticias
                            </span>
                          )}
                          {del.permissions.gallery && (
                            <span
                              style={{
                                fontSize: '0.7rem',
                                padding: '2px 6px',
                                background: 'var(--color-surface-2)',
                                borderRadius: '4px',
                              }}
                            >
                              Fotos
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
                        {del.assignedBy || 'Superadmin'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => openEditModal(del)}
                            className="btn btn-secondary btn-sm"
                            title="Editar permisos o categoría"
                          >
                            <Edit size={14} />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRevoke(del.userId)}
                            className="btn btn-danger btn-sm"
                            title="Revocar rol de delegado"
                          >
                            <Trash2 size={14} />
                            Revocar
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

      {/* Modal: Asignar / Editar Delegado */}
      {modalOpen && (
        <AdminModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editingUserId ? 'Editar Delegado de Categoría' : 'Asignar Nuevo Delegado'}
        >
          <form
            onSubmit={handleSave}
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
          >
            {/* Paso 1: Seleccionar Usuario (si es nuevo) */}
            {!editingUserId ? (
              <div>
                <label className="form-label" style={{ fontWeight: 700 }}>
                  1. Seleccionar Usuario Registrado:
                </label>
                <input
                  type="text"
                  placeholder="Buscar por nombre, email o DNI..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="form-input"
                  style={{ marginBottom: '8px' }}
                />

                <select
                  required
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="form-input"
                  size={5}
                  style={{ fontSize: '0.85rem' }}
                >
                  <option value="" disabled>
                    -- Hacé clic en un usuario de la lista --
                  </option>
                  {filteredCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} ({c.email || 'sin email'}) {c.dni ? `• DNI: ${c.dni}` : ''}{' '}
                      {c.role === 'admin' ? '[Admin]' : ''}
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
                  Al asignarlo como delegado, tendrá permiso para ingresar al panel de
                  administración únicamente a su categoría.
                </span>
              </div>
            ) : (
              <div
                style={{
                  background: 'var(--color-surface-2)',
                  padding: '10px 14px',
                  borderRadius: '8px',
                }}
              >
                <span
                  style={{
                    fontSize: '0.75rem',
                    color: 'var(--color-text-muted)',
                    textTransform: 'uppercase',
                    fontWeight: 700,
                  }}
                >
                  Usuario Asignado
                </span>
                <div
                  style={{
                    fontSize: '1rem',
                    fontWeight: 700,
                    color: 'var(--color-text-primary)',
                    marginTop: '2px',
                  }}
                >
                  {rolesMap[editingUserId]?.userFullName}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                  {rolesMap[editingUserId]?.userEmail}
                </div>
              </div>
            )}

            {/* Paso 2: Categoría */}
            <div>
              <label className="form-label" style={{ fontWeight: 700 }}>
                2. Categoría a Cargo:
              </label>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                  gap: '8px',
                }}
              >
                {DELEGATE_CATEGORIES.map((cat) => {
                  const isSelected = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleCategoryChange(cat.id)}
                      style={{
                        padding: '10px',
                        borderRadius: '8px',
                        border: isSelected
                          ? '2px solid var(--color-primary)'
                          : '1px solid var(--color-border)',
                        background: isSelected ? 'rgba(37, 99, 235, 0.08)' : 'var(--color-surface)',
                        color: 'var(--color-text-primary)',
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <span style={{ fontSize: '1.2rem' }}>{cat.icon}</span>
                      <span style={{ fontSize: '0.8rem', fontWeight: isSelected ? 700 : 500 }}>
                        {cat.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paso 3: Título personalizable */}
            <div>
              <label className="form-label" style={{ fontWeight: 700 }}>
                3. Título del Rol:
              </label>
              <input
                type="text"
                required
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                className="form-input"
                placeholder="Ej. Delegado Primera División"
              />
            </div>

            {/* Paso 4: Módulos permitidos */}
            <div>
              <label className="form-label" style={{ fontWeight: 700 }}>
                4. Módulos que puede gestionar para esta categoría:
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={permissions.matches}
                    onChange={(e) => setPermissions({ ...permissions, matches: e.target.checked })}
                  />
                  <span>⚽ Fixture y Resultados</span>
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={permissions.standings}
                    onChange={(e) =>
                      setPermissions({ ...permissions, standings: e.target.checked })
                    }
                  />
                  <span>🏆 Tabla de Posiciones</span>
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={permissions.scorers}
                    onChange={(e) => setPermissions({ ...permissions, scorers: e.target.checked })}
                  />
                  <span>🎯 Tabla de Goleadores</span>
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={permissions.cards ?? true}
                    onChange={(e) => setPermissions({ ...permissions, cards: e.target.checked })}
                  />
                  <span>🟨 Tarjetas y Sanciones</span>
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={permissions.roster}
                    onChange={(e) => setPermissions({ ...permissions, roster: e.target.checked })}
                  />
                  <span>🏃 Plantel y Jugadores</span>
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={permissions.news}
                    onChange={(e) => setPermissions({ ...permissions, news: e.target.checked })}
                  />
                  <span>📰 Noticias de la categoría</span>
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={permissions.gallery}
                    onChange={(e) => setPermissions({ ...permissions, gallery: e.target.checked })}
                  />
                  <span>📸 Fotos de la categoría</span>
                </label>
              </div>
            </div>

            {/* Botones de acción */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '10px',
                marginTop: 'var(--space-2)',
              }}
            >
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="btn btn-secondary"
                disabled={saving}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || (!editingUserId && !selectedUserId)}
              >
                {saving
                  ? 'Guardando...'
                  : editingUserId
                    ? 'Guardar Cambios'
                    : 'Confirmar y Asignar Rol'}
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {/* Diálogo de Confirmación para Revocar */}
      <ConfirmDialog
        isOpen={!!confirmRevoke}
        onCancel={() => setConfirmRevoke(null)}
        onConfirm={handleRevokeConfirm}
        title="¿Revocar Rol de Delegado?"
        message={`¿Estás seguro de que deseás revocar el rol de delegado a ${
          confirmRevoke ? rolesMap[confirmRevoke]?.userFullName : ''
        }? El usuario volverá a tener rol de socio y ya no podrá ingresar a administrar la categoría.`}
        confirmLabel="Sí, Revocar Rol"
        cancelLabel="Cancelar"
        variant="danger"
      />
    </div>
  );
}
