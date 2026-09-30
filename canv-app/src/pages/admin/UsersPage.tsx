import { useEffect, useState, useCallback } from 'react';
import { db } from '../../lib/db';
import { logAdminError } from '../../lib/adminUtils';
import { useDebounce } from '../../lib/useDebounce';
import Pagination from '../../components/admin/Pagination';
import type { Profile, TipoSocio, UserRole } from '../../context/AuthContext';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import { User, Settings } from '../../icons';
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
  cadete: 'Cadete',
  activo: 'Activo',
  vitalicio: 'Socio Vitalicio (Sin cuota)',
};

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [filter, setFilter] = useState<Filter>('pendiente');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  // Montos de cuota leídos desde la BD (cuotas_config)
  const [cuotasConfig, setCuotasConfig] = useState<Record<string, number>>({});

  // Estado de aprobación + rol para el modal inline
  const [editRoles, setEditRoles] = useState<Record<string, UserRole>>({});
  const [editTipos, setEditTipos] = useState<Record<string, TipoSocio>>({});
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const { toast } = useToast();
  const [confirmReject, setConfirmReject] = useState<string | null>(null);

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
    const tipo = editTipos[user.id] ?? user.tipo_socio ?? 'activo';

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

    // Si no tiene número de socio todavía, crear entrada en socios
    let socioId: string | null = null;
    const { data: existing, error: searchError } = await db
      .from('socios')
      .select('id')
      .eq('profile_id', user.id)
      .single();
    logAdminError('buscar socio existente', searchError);

    if (!existing) {
      const { data: newSocio, error: insertError } = await db
        .from('socios')
        .insert({
          profile_id: user.id,
          tipo_socio: tipo,
          estado: 'activo',
          monto_cuota: tipo === 'vitalicio' ? 0 : (cuotasConfig[tipo] ?? 0),
        })
        .select('id, numero_socio')
        .single();
      logAdminError('crear socio', insertError);
      if (newSocio) socioId = newSocio.id;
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
    const { error } = await db
      .from('profiles')
      .update({
        account_status: 'rechazado',
        rejected_at: new Date().toISOString(),
      })
      .eq('id', userId);
    logAdminError('rechazar usuario', error);
    if (error) toast('Error al rechazar el usuario.', 'error');
    else toast('Usuario rechazado.', 'success');
    await fetchUsers();
    setProcessing(null);
    setConfirmReject(null);
  };

  const handleRestore = async (userId: string) => {
    setProcessing(userId);
    const { error } = await db
      .from('profiles')
      .update({
        account_status: 'pendiente',
      })
      .eq('id', userId);
    logAdminError('restaurar usuario', error);
    await fetchUsers();
    setProcessing(null);
  };

  const handleUpdateSocio = async (user: UserRow) => {
    setProcessing(user.id);
    const role = editRoles[user.id] ?? user.role;
    const tipo = editTipos[user.id] ?? user.tipo_socio;

    const { error: profileError } = await db
      .from('profiles')
      .update({
        role,
        tipo_socio: tipo,
      })
      .eq('id', user.id);
    logAdminError('actualizar perfil', profileError);

    // Actualizar también la tabla de socios con el monto desde cuotas_config
    const { error: socioError } = await db
      .from('socios')
      .update({
        tipo_socio: tipo,
        monto_cuota: tipo === 'vitalicio' ? 0 : (cuotasConfig[tipo] ?? 0),
      })
      .eq('profile_id', user.id);
    logAdminError('actualizar socio', socioError);

    setEditingUserId(null);
    await fetchUsers();
    setProcessing(null);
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
                      <div className="admin-user-cell">
                        <div className="admin-user-avatar">
                          {user.full_name?.charAt(0).toUpperCase() || 'U'}
                        </div>
                        <div>
                          <div className="admin-user-name">{user.full_name || 'Sin nombre'}</div>
                          <div className="admin-user-email">{user.email}</div>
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
                            value={editTipos[user.id] ?? user.tipo_socio ?? 'activo'}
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
                                {TIPO_LABELS[user.tipo_socio] ?? user.tipo_socio}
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
    </div>
  );
}
