import { useEffect, useState, useCallback } from 'react';
import { db } from '../../lib/db';
import { useAuth } from '../../context/AuthContext';
import { logAdminError } from '../../lib/adminUtils';
import { logAuditEvent } from '../../lib/auditService';
import { useDebounce } from '../../lib/useDebounce';
import Pagination from '../../components/admin/Pagination';
import type { Profile, TipoSocio, UserRole } from '../../context/AuthContext';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { User, Settings, Key, Mail, Lock, CreditCard } from '../../icons';
import { adminSetUserPassword, requestPasswordReset } from '../../lib/passwordResetService';
import SocioCuotasFichaModal from '../../components/admin/SocioCuotasFichaModal';
import './Admin.css';

type Filter = 'todos' | 'pendiente' | 'aprobado' | 'rechazado';

type UserRow = Profile;

const ROLE_LABELS: Record<string, string> = {
  socio: 'Socio',
  jugador: 'Jugador',
  profesor: 'Profesor',
  admin: 'Admin',
  superadmin: 'Super Admin',
};

const TIPO_LABELS: Record<string, string> = {
  socio: 'Socio (General)',
  vitalicio: 'Socio Vitalicio (Sin cuota)',
  activo: 'Activo (Histórico)',
  cadete: 'Cadete (Histórico)',
};

export default function UsersPage() {
  const { user: currentAdmin } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [filter, setFilter] = useState<Filter>('pendiente');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  // Montos de cuota leídos desde la BD (cuotas_config)
  const [cuotasConfig, setCuotasConfig] = useState<Record<string, number>>({});

  // Ficha de cuotas por socio
  const [fichaProfileId, setFichaProfileId] = useState<string | null>(null);
  const [showFichaModal, setShowFichaModal] = useState(false);

  // Estado de aprobación + rol para el modal inline
  const [editRoles, setEditRoles] = useState<Record<string, UserRole>>({});
  const [editTipos, setEditTipos] = useState<Record<string, TipoSocio>>({});
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const { toast } = useToast();
  const [confirmReject, setConfirmReject] = useState<string | null>(null);
  const [resetModalUser, setResetModalUser] = useState<UserRow | null>(null);
  const [manualPassword, setManualPassword] = useState('');
  const [resetProcessing, setResetProcessing] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    let query = db.from('profiles').select('*').order('created_at', { ascending: false });

    if (filter !== 'todos') {
      query = query.eq('account_status', filter);
    }

    const [{ data, error }, { data: configData }] = await Promise.all([
      query,
      db.from('cuotas_config').select('tipo, monto'),
    ]);
    logAdminError('cargar usuarios', error);
    if (data) setUsers(data as UserRow[]);
    if (configData) {
      const cfg: Record<string, number> = {};
      configData.forEach((c: { tipo: string; monto: number }) => {
        cfg[c.tipo] = c.monto;
      });
      setCuotasConfig(cfg);
    }
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleApprove = async (user: UserRow) => {
    await ejecutarAprobacion(user);
  };

  const ejecutarAprobacion = async (user: UserRow) => {
    setProcessing(user.id);
    const role = editRoles[user.id] ?? 'socio';
    const tipo = editTipos[user.id] ?? user.tipo_socio ?? 'socio';

    const { error: updateError } = await db
      .from('profiles')
      .update({
        account_status: 'aprobado',
        role,
        tipo_socio: tipo,
        approved_at: new Date().toISOString(),
      })
      .eq('id', user.id);
    logAdminError('aprobar usuario', updateError);

    if (!updateError) {
      logAuditEvent({
        action: 'APROBAR_USUARIO',
        entity: 'profiles',
        entity_id: user.id,
        details: {
          usuario_aprobado: user.full_name || user.email,
          email: user.email,
          dni: user.dni,
          rol_asignado: role,
          tipo_socio: tipo,
        },
        user: currentAdmin,
      });
    }

    // Si no tiene número de socio todavía, crear entrada en socios
    let socioId: string | null = null;
    const { data: existing, error: searchError } = await db
      .from('socios')
      .select('id')
      .eq('profile_id', user.id)
      .single();
    logAdminError('buscar socio existente', searchError);

    if (!existing) {
      // Calcular siguiente número de socio secuencial para no violar la restricción NOT NULL
      const { data: allSocios } = await db.from('socios').select('numero_socio');
      let maxNum = 1000;
      if (allSocios && allSocios.length > 0) {
        allSocios.forEach((s: { numero_socio?: string | null }) => {
          if (s.numero_socio) {
            const match = String(s.numero_socio).match(/\d+/);
            if (match) {
              const n = parseInt(match[0], 10);
              if (n > maxNum) maxNum = n;
            }
          }
        });
      }
      const newNumero = `CANV-${maxNum + 1}`;

      const { data: newSocio, error: insertError } = await db
        .from('socios')
        .insert({
          profile_id: user.id,
          numero_socio: newNumero,
          tipo_socio: tipo === 'vitalicio' ? 'vitalicio' : 'socio',
          estado: 'activo',
          monto_cuota:
            tipo === 'vitalicio'
              ? 0
              : (cuotasConfig['socio'] ?? cuotasConfig['activo'] ?? 8000),
        })
        .select('id, numero_socio')
        .single();
      logAdminError('crear socio', insertError);
      if (newSocio) {
        const socioRec = newSocio as unknown as { id?: string } | { id?: string }[];
        socioId = Array.isArray(socioRec) ? (socioRec[0]?.id ?? null) : (socioRec.id ?? null);
      }
    } else {
      socioId = existing.id;
    }

    if (socioId && tipo !== 'vitalicio') {
      // Generar cuotas retroactivas desde el mes de alta solo si paga cuotas
      const { error: cuotasError } = await db.rpc('generar_cuotas_desde_alta', {
        p_profile: user.id,
      });
      logAdminError('generar cuotas desde alta', cuotasError);
    }

    toast('Usuario aprobado correctamente.', 'success');
    await fetchUsers();
    setProcessing(null);
  };

  const handleReject = async (userId: string) => {
    setProcessing(userId);
    const u = users.find((item) => item.id === userId);
    const { error } = await db
      .from('profiles')
      .update({
        account_status: 'rechazado',
        rejected_at: new Date().toISOString(),
      })
      .eq('id', userId);
    logAdminError('rechazar usuario', error);
    if (error) {
      toast('Error al rechazar el usuario.', 'error');
    } else {
      toast('Usuario rechazado.', 'success');
      logAuditEvent({
        action: 'RECHAZAR_USUARIO',
        entity: 'profiles',
        entity_id: userId,
        details: {
          usuario: u?.full_name || u?.email || userId,
          email: u?.email,
          dni: u?.dni,
        },
        user: currentAdmin,
      });
    }
    await fetchUsers();
    setProcessing(null);
    setConfirmReject(null);
  };

  const handleRestore = async (userId: string) => {
    setProcessing(userId);
    const u = users.find((item) => item.id === userId);
    const { error } = await db
      .from('profiles')
      .update({
        account_status: 'pendiente',
      })
      .eq('id', userId);
    logAdminError('restaurar usuario', error);
    if (!error) {
      logAuditEvent({
        action: 'RESTAURAR_USUARIO_PENDIENTE',
        entity: 'profiles',
        entity_id: userId,
        details: {
          usuario: u?.full_name || u?.email || userId,
          email: u?.email,
        },
        user: currentAdmin,
      });
    }
    await fetchUsers();
    setProcessing(null);
  };

  const handleUpdateSocio = async (user: UserRow) => {
    setProcessing(user.id);
    const role = editRoles[user.id] ?? user.role;
    const tipo = editTipos[user.id] ?? user.tipo_socio ?? 'socio';

    const { error: profileError } = await db
      .from('profiles')
      .update({
        role,
        tipo_socio: tipo === 'vitalicio' ? 'vitalicio' : 'socio',
      })
      .eq('id', user.id);
    logAdminError('actualizar perfil', profileError);

    // Actualizar también la tabla de socios con el monto desde cuotas_config
    const { error: socioError } = await db
      .from('socios')
      .update({
        tipo_socio: tipo,
        monto_cuota:
          tipo === 'vitalicio'
            ? 0
            : (cuotasConfig['socio'] ?? cuotasConfig['activo'] ?? 8000),
      })
      .eq('profile_id', user.id);
    logAdminError('actualizar socio', socioError);

    if (!profileError && !socioError) {
      logAuditEvent({
        action: 'CAMBIAR_ROL_O_TIPO',
        entity: 'profiles',
        entity_id: user.id,
        details: {
          usuario: user.full_name || user.email,
          rol_anterior: user.role,
          nuevo_rol: role,
          tipo_anterior: user.tipo_socio,
          nuevo_tipo: tipo,
        },
        user: currentAdmin,
      });
    }

    setEditingUserId(null);
    await fetchUsers();
    setProcessing(null);
  };

  const handleSendResetEmail = async (user: UserRow) => {
    if (!user.email) {
      toast('El usuario no tiene correo registrado.', 'error');
      return;
    }
    setResetProcessing(true);
    const res = await requestPasswordReset(user.email);
    setResetProcessing(false);
    if (res.ok) {
      toast('Enlace de recuperación generado y enviado por correo.', 'success');
      logAuditEvent({
        action: 'ENVIAR_RESET_PASSWORD',
        entity: 'profiles',
        entity_id: user.id,
        details: {
          usuario: user.full_name || user.email,
          email: user.email,
        },
        user: currentAdmin,
      });
      setResetModalUser(null);
    } else {
      toast(res.error || 'Error al enviar el enlace.', 'error');
    }
  };

  const handleSetManualPassword = async () => {
    if (!resetModalUser) return;
    if (manualPassword.length < 6) {
      toast('La contraseña debe tener al menos 6 caracteres.', 'error');
      return;
    }
    setResetProcessing(true);
    const res = await adminSetUserPassword(resetModalUser.id, manualPassword);
    setResetProcessing(false);
    if (res.success) {
      toast(
        `Contraseña actualizada con éxito para ${resetModalUser.full_name || resetModalUser.email}.`,
        'success',
      );
      logAuditEvent({
        action: 'CAMBIO_PASSWORD_ADMIN',
        entity: 'profiles',
        entity_id: resetModalUser.id,
        details: {
          usuario: resetModalUser.full_name || resetModalUser.email,
          email: resetModalUser.email,
        },
        user: currentAdmin,
      });
      setResetModalUser(null);
      setManualPassword('');
    } else {
      toast(res.error || 'Error al cambiar la contraseña.', 'error');
    }
  };

  const filteredUsers = users.filter(
    (u) =>
      u.full_name?.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      u.email?.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      u.dni?.includes(debouncedSearch),
  );

  const totalPages = Math.ceil(filteredUsers.length / PAGE_SIZE);
  const safePage = Math.min(page, Math.max(totalPages, 1));
  const paginatedUsers = filteredUsers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [filter, debouncedSearch]);

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Gestión de Usuarios</h1>
          <p className="admin-page-subtitle">Aprobá, rechazá y administrá los socios del club</p>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmReject !== null}
        title="Rechazar usuario"
        message="¿Estás seguro de rechazar esta solicitud? El usuario no podrá acceder al sistema."
        confirmLabel="Rechazar"
        onConfirm={() => {
          if (confirmReject) handleReject(confirmReject);
        }}
        onCancel={() => setConfirmReject(null)}
      />

      {/* Modal de Restablecer Contraseña */}
      {resetModalUser && (
        <div
          className="admin-modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 'var(--space-4)',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setResetModalUser(null);
          }}
        >
          <div
            className="admin-card"
            style={{
              maxWidth: 480,
              width: '100%',
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-lg)',
              padding: 'var(--space-6)',
              boxShadow: 'var(--shadow-xl)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-3)',
                marginBottom: 'var(--space-4)',
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  background: 'rgba(239, 68, 68, 0.15)',
                  color: 'var(--color-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Key size={20} />
              </div>
              <div>
                <h3
                  style={{
                    fontSize: 'var(--text-lg)',
                    fontWeight: 700,
                    margin: 0,
                    color: 'var(--color-text-primary)',
                  }}
                >
                  Gestión de Contraseña
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: 'var(--text-xs)',
                    color: 'var(--color-text-muted)',
                  }}
                >
                  {resetModalUser.full_name || 'Usuario'} ({resetModalUser.email})
                </p>
              </div>
            </div>

            <div style={{ marginBottom: 'var(--space-5)' }}>
              <div
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-4)',
                  marginBottom: 'var(--space-4)',
                }}
              >
                <h4
                  style={{
                    margin: '0 0 var(--space-2)',
                    fontSize: 'var(--text-sm)',
                    fontWeight: 600,
                  }}
                >
                  Opción 1: Enviar correo de recuperación
                </h4>
                <p
                  style={{
                    margin: '0 0 var(--space-3)',
                    fontSize: 'var(--text-xs)',
                    color: 'var(--color-text-light)',
                  }}
                >
                  Envía un enlace seguro al correo registrado del socio para que él mismo
                  restablezca su contraseña.
                </p>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => handleSendResetEmail(resetModalUser)}
                  disabled={resetProcessing}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Mail size={14} /> Enviar enlace por email
                </button>
              </div>

              <div
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-4)',
                }}
              >
                <h4
                  style={{
                    margin: '0 0 var(--space-2)',
                    fontSize: 'var(--text-sm)',
                    fontWeight: 600,
                  }}
                >
                  Opción 2: Asignar nueva clave manual
                </h4>
                <p
                  style={{
                    margin: '0 0 var(--space-3)',
                    fontSize: 'var(--text-xs)',
                    color: 'var(--color-text-light)',
                  }}
                >
                  Asigna una clave temporal directamente (útil para atención presencial en
                  secretaría).
                </p>
                <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                  <input
                    type="text"
                    className="admin-input"
                    placeholder="Nueva clave (mín 6 caracteres)"
                    value={manualPassword}
                    onChange={(e) => setManualPassword(e.target.value)}
                    style={{ flex: 1, fontSize: '13px' }}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={handleSetManualPassword}
                    disabled={resetProcessing || manualPassword.length < 6}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <Lock size={14} /> Guardar
                  </button>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setResetModalUser(null)}
                disabled={resetProcessing}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="admin-card">
        {/* Filtros */}
        <div className="admin-filters">
          {(['pendiente', 'aprobado', 'rechazado', 'todos'] as Filter[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-outline'}`}
            >
              {f === 'pendiente'
                ? 'Pendientes'
                : f === 'aprobado'
                  ? 'Aprobados'
                  : f === 'rechazado'
                    ? 'Rechazados'
                    : 'Todos'}
            </button>
          ))}
          <input
            type="text"
            className="admin-input"
            placeholder="Buscar por nombre, email o DNI..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: 1, minWidth: '200px' }}
          />
        </div>

        {/* Table */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
            <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="admin-empty">
            <div className="admin-empty-icon" style={{ display: 'flex', justifyContent: 'center' }}>
              <User size={36} />
            </div>
            <p className="admin-empty-text">No hay usuarios en esta categoría</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>DNI</th>
                  <th>Teléfono</th>
                  <th>Registro</th>
                  <th>Estado</th>
                  <th>Rol / Tipo</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {paginatedUsers.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="admin-table-user-cell">
                        <div className="admin-table-user-avatar">
                          {user.full_name?.charAt(0).toUpperCase() || 'U'}
                        </div>
                        <div>
                          <div className="admin-table-user-name">
                            {user.full_name || 'Sin nombre'}
                          </div>
                          <div className="admin-table-user-email">{user.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>{user.dni ?? '—'}</td>
                    <td>{user.phone ?? '—'}</td>
                    <td style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                      {user.created_at
                        ? new Date(user.created_at).toLocaleDateString('es-AR')
                        : '—'}
                    </td>
                    <td>
                      <span className={`status-badge status-badge--${user.account_status}`}>
                        {user.account_status === 'pendiente'
                          ? 'Pendiente'
                          : user.account_status === 'aprobado'
                            ? 'Aprobado'
                            : 'Rechazado'}
                      </span>
                    </td>
                    <td>
                      {user.account_status === 'pendiente' || editingUserId === user.id ? (
                        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                          <select
                            className="admin-select"
                            style={{ width: 'auto', fontSize: '12px' }}
                            value={editRoles[user.id] ?? user.role ?? 'socio'}
                            onChange={(e) =>
                              setEditRoles((r) => ({ ...r, [user.id]: e.target.value as UserRole }))
                            }
                          >
                            <option value="socio">Socio</option>
                            <option value="jugador">Jugador</option>
                            <option value="profesor">Profesor</option>
                            <option value="admin">Admin</option>
                          </select>
                          <select
                            className="admin-select"
                            style={{ width: 'auto', fontSize: '12px' }}
                            value={editTipos[user.id] ?? user.tipo_socio ?? 'socio'}
                            onChange={(e) =>
                              setEditTipos((t) => ({
                                ...t,
                                [user.id]: e.target.value as TipoSocio,
                              }))
                            }
                          >
                            {Object.entries(TIPO_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                          {editingUserId === user.id && (
                            <div style={{ display: 'flex', gap: '4px', width: '100%' }}>
                              <button
                                className="btn-approve"
                                style={{ padding: '2px 6px', fontSize: '10px' }}
                                onClick={() => handleUpdateSocio(user)}
                                disabled={processing === user.id}
                              >
                                Guardar
                              </button>
                              <button
                                className="btn-reject"
                                style={{ padding: '2px 6px', fontSize: '10px' }}
                                onClick={() => setEditingUserId(null)}
                              >
                                Cancelar
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <div>
                            <span
                              className="status-badge status-badge--aprobado"
                              style={{ background: 'transparent' }}
                            >
                              {ROLE_LABELS[user.role] ?? user.role}
                            </span>
                            {user.tipo_socio && (
                              <div
                                style={{
                                  fontSize: 'var(--text-xs)',
                                  color: 'var(--color-text-muted)',
                                  marginTop: 2,
                                }}
                              >
                                {user.tipo_socio === 'socio'
                                  ? 'Socio'
                                  : (TIPO_LABELS[user.tipo_socio] ?? user.tipo_socio)}
                              </div>
                            )}
                          </div>
                          <button
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              padding: '4px',
                              color: 'var(--color-text-muted)',
                              display: 'flex',
                              alignItems: 'center',
                            }}
                            onClick={() => {
                              setEditRoles((r) => ({ ...r, [user.id]: user.role as UserRole }));
                              setEditTipos((t) => ({
                                ...t,
                                [user.id]: user.tipo_socio as TipoSocio,
                              }));
                              setEditingUserId(user.id);
                            }}
                            title="Editar rol y tipo"
                          >
                            <Settings size={14} />
                          </button>
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="admin-action-btns">
                        <button
                          className="btn-approve"
                          style={{
                            backgroundColor: 'transparent',
                            borderColor: 'var(--color-border)',
                            color: 'var(--color-text-primary)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '4px 8px',
                            fontSize: '11px',
                          }}
                          onClick={() => {
                            setResetModalUser(user);
                            setManualPassword('');
                          }}
                          title="Restablecer o gestionar contraseña"
                        >
                          <Key size={12} /> Clave
                        </button>
                        <button
                          type="button"
                          className="btn-edit"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '4px 8px',
                            fontSize: '11px',
                            fontWeight: 600,
                          }}
                          onClick={() => {
                            setFichaProfileId(user.id);
                            setShowFichaModal(true);
                          }}
                          title="Ver estado de cuotas anual del socio (meses pagos y adeudados)"
                        >
                          <CreditCard size={12} /> Cuotas
                        </button>
                        {user.account_status === 'pendiente' && (
                          <>
                            <button
                              className="btn-approve"
                              onClick={() => handleApprove(user)}
                              disabled={processing === user.id}
                            >
                              {processing === user.id ? '...' : 'Aprobar'}
                            </button>
                            <button
                              className="btn-reject"
                              onClick={() => setConfirmReject(user.id)}
                              disabled={processing === user.id}
                            >
                              Rechazar
                            </button>
                          </>
                        )}
                        {user.account_status === 'aprobado' && (
                          <button
                            className="btn-reject"
                            onClick={() => setConfirmReject(user.id)}
                            disabled={processing === user.id}
                          >
                            Suspender
                          </button>
                        )}
                        {user.account_status === 'rechazado' && (
                          <button
                            className="btn-approve"
                            onClick={() => handleRestore(user.id)}
                            disabled={processing === user.id}
                          >
                            Restaurar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} />
          </div>
        )}
      </div>

      {/* Modal Ficha Anual de Cuotas por Socio */}
      <SocioCuotasFichaModal
        isOpen={showFichaModal}
        onClose={() => {
          setShowFichaModal(false);
          setFichaProfileId(null);
        }}
        initialProfileId={fichaProfileId}
        onPagoUpdated={fetchUsers}
      />
    </div>
  );
}
