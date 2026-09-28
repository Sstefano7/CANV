import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../lib/db';
import { logAdminError } from '../../lib/adminUtils';
import {
  Users,
  DollarSign,
  Newspaper,
  Image,
  User,
  Clock,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  Shield,
} from '../../icons';
import './Admin.css';

interface Stats {
  totalUsuarios: number;
  pendientes: number;
  socios: number;
  morosos: number;
}

export default function AdminDashboardHome() {
  const [stats, setStats] = useState<Stats>({
    totalUsuarios: 0,
    pendientes: 0,
    socios: 0,
    morosos: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      const [resTotal, resPendientes, resSocios, resMorosos] = await Promise.all([
        db.from('profiles').select('id', { count: 'exact', head: true }),
        db
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('account_status', 'pendiente'),
        db
          .from('socios')
          .select('id', { count: 'exact', head: true })
          .neq('estado', 'inactivo')
          .neq('estado', 'moroso'),
        db.from('socios').select('id', { count: 'exact', head: true }).eq('estado', 'moroso'),
      ]);

      logAdminError('cargar total usuarios', resTotal.error);
      logAdminError('cargar pendientes', resPendientes.error);
      logAdminError('cargar aprobados', resSocios.error);
      logAdminError('cargar morosos', resMorosos.error);

      setStats({
        totalUsuarios: resTotal.count ?? 0,
        pendientes: resPendientes.count ?? 0,
        socios: resSocios.count ?? 0,
        morosos: resMorosos.count ?? 0,
      });
      setLoading(false);
    };
    fetchStats();
  }, []);

  const quickActions = [
    {
      label: 'Auditoría y Backups',
      href: '/admin/auditoria',
      icon: <Shield size={22} />,
      color: '#dc2626',
      desc: 'Logs de seguridad, eventos y copias SQL/JSON',
    },
    {
      label: 'Aprobar usuarios',
      href: '/admin/usuarios',
      icon: <Users size={22} />,
      color: '#16a34a',
      desc: 'Gestionar solicitudes pendientes',
    },
    {
      label: 'Gestionar cuotas',
      href: '/admin/cuotas',
      icon: <DollarSign size={22} />,
      color: '#2563eb',
      desc: 'Registrar y revisar pagos',
    },
    {
      label: 'Publicar noticia',
      href: '/admin/noticias',
      icon: <Newspaper size={22} />,
      color: '#9333ea',
      desc: 'Crear y editar noticias',
    },
    {
      label: 'Subir fotos',
      href: '/admin/galeria',
      icon: <Image size={22} />,
      color: '#ea580c',
      desc: 'Administrar galería del club',
    },
  ];

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Panel de Control</h1>
          <p className="admin-page-subtitle">Bienvenido al panel de administración del C.A.N.V.</p>
        </div>
      </div>

      {/* Stats */}
      <div className="admin-stats">
        <div className="admin-stat">
          <div
            className="admin-stat-icon"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <User size={22} />
          </div>
          <div className="admin-stat-value">{loading ? '—' : stats.totalUsuarios}</div>
          <div className="admin-stat-label">Usuarios totales</div>
        </div>
        <div className="admin-stat" style={{ borderLeft: '4px solid #f59e0b' }}>
          <div
            className="admin-stat-icon"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#92400e',
            }}
          >
            <Clock size={22} />
          </div>
          <div className="admin-stat-value" style={{ color: '#92400e' }}>
            {loading ? '—' : stats.pendientes}
          </div>
          <div className="admin-stat-label">Solicitudes pendientes</div>
        </div>
        <div className="admin-stat" style={{ borderLeft: '4px solid #16a34a' }}>
          <div
            className="admin-stat-icon"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#16a34a',
            }}
          >
            <CheckCircle size={22} />
          </div>
          <div className="admin-stat-value" style={{ color: '#14532d' }}>
            {loading ? '—' : stats.socios}
          </div>
          <div className="admin-stat-label">Socios activos</div>
        </div>
        <div className="admin-stat" style={{ borderLeft: '4px solid #dc2626' }}>
          <div
            className="admin-stat-icon"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#dc2626',
            }}
          >
            <AlertCircle size={22} />
          </div>
          <div className="admin-stat-value" style={{ color: '#7f1d1d' }}>
            {loading ? '—' : stats.morosos}
          </div>
          <div className="admin-stat-label">Socios morosos</div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="admin-card" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="admin-card-header">
          <h2 className="admin-card-title">Acciones rápidas</h2>
        </div>
        <div className="admin-card-body">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 'var(--space-4)',
            }}
          >
            {quickActions.map((action) => (
              <Link
                key={action.href}
                to={action.href}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-3)',
                  padding: 'var(--space-4)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-border)',
                  textDecoration: 'none',
                  color: 'inherit',
                  transition: 'border-color 0.15s, transform 0.15s',
                }}
                className="admin-quick-action"
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 44,
                    height: 44,
                    borderRadius: 'var(--radius-md)',
                    background: `${action.color}15`,
                    color: action.color,
                    flexShrink: 0,
                  }}
                >
                  {action.icon}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{action.label}</div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                    {action.desc}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Alert banner if pending */}
      {stats.pendientes > 0 && (
        <div
          style={{
            background: '#fef3c7',
            border: '1px solid #f59e0b',
            borderRadius: 'var(--radius-md)',
            padding: 'var(--space-4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-4)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertCircle size={20} color="#92400e" />
            <div>
              <strong style={{ color: '#92400e' }}>
                Hay {stats.pendientes} solicitud{stats.pendientes > 1 ? 'es' : ''} de socio
                pendiente{stats.pendientes > 1 ? 's' : ''}
              </strong>
              <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: '#92400e' }}>
                Revisalas para aprobar o rechazar el acceso.
              </p>
            </div>
          </div>
          <Link
            to="/admin/usuarios"
            className="btn btn-sm"
            style={{
              background: '#92400e',
              color: 'white',
              whiteSpace: 'nowrap',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            Ver solicitudes <ArrowRight size={14} />
          </Link>
        </div>
      )}
    </div>
  );
}
