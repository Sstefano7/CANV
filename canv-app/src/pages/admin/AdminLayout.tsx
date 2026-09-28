import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ToastProvider } from '../../components/admin/AdminToast';
import { AdminErrorBoundary } from '../../components/admin/AdminErrorBoundary';
import {
  Home,
  Users,
  Users2,
  DollarSign,
  Settings,
  Newspaper,
  Image,
  Dumbbell,
  Trophy,
  ShoppingBag,
  Target,
  ExternalLink,
  LogOut,
  Sun,
  Moon,
  Calendar,
  Menu,
  Handshake,
  Shield,
} from '../../icons';
import { useTheme } from '../../context/ThemeContext';
import './Admin.css';

interface SidebarItem {
  label: string;
  href: string;
  icon: ReactNode;
  badge?: number;
  superAdminOnly?: boolean;
}

const iconSize = 20;

const sidebarItems: SidebarItem[] = [
  { label: 'Inicio', href: '/admin', icon: <Home size={iconSize} /> },
  {
    label: 'Auditoría y Backups',
    href: '/admin/auditoria',
    icon: <Shield size={iconSize} />,
  },
  { label: 'Usuarios', href: '/admin/usuarios', icon: <Users size={iconSize} /> },
  {
    label: 'Grupos Familiares',
    href: '/admin/grupos-familiares',
    icon: <Users2 size={iconSize} />,
  },
  { label: 'Cuotas', href: '/admin/cuotas', icon: <DollarSign size={iconSize} /> },
  { label: 'Config. Cuotas', href: '/admin/cuotas-config', icon: <Settings size={iconSize} /> },
  { label: 'Noticias', href: '/admin/noticias', icon: <Newspaper size={iconSize} /> },
  { label: 'Galería', href: '/admin/galeria', icon: <Image size={iconSize} /> },
  { label: 'Disciplinas', href: '/admin/disciplinas', icon: <Target size={iconSize} /> },
  { label: 'Fixture / Partidos', href: '/admin/partidos', icon: <Calendar size={iconSize} /> },
  { label: 'Torneos y Posiciones', href: '/admin/partidos?tab=posiciones', icon: <Trophy size={iconSize} /> },
  { label: 'Jugadores', href: '/admin/jugadores', icon: <Dumbbell size={iconSize} /> },
  { label: 'Cuerpo Técnico / DT', href: '/admin/cuerpo-tecnico', icon: <Users2 size={iconSize} /> },
  { label: 'Logros y Títulos', href: '/admin/logros', icon: <Trophy size={iconSize} /> },
  { label: 'Tienda', href: '/admin/tienda', icon: <ShoppingBag size={iconSize} /> },
  { label: 'Sponsors', href: '/admin/sponsors', icon: <Handshake size={iconSize} /> },
];

export default function AdminLayout() {
  const { profile, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="admin-layout">
      {/* Sidebar overlay for mobile */}
      {sidebarOpen && <div className="admin-overlay" onClick={() => setSidebarOpen(false)} />}

      {/* Sidebar */}
      <aside className={`admin-sidebar ${sidebarOpen ? 'admin-sidebar--open' : ''}`}>
        <div className="admin-sidebar-header">
          <img src="/escudo.png" alt="CANV" className="admin-sidebar-logo" />
          <div>
            <div className="admin-sidebar-club">C.A.N.V.</div>
            <div className="admin-sidebar-sub">Panel Admin</div>
          </div>
        </div>

        <nav className="admin-nav">
          {sidebarItems.map((item) => {
            const currentFull = location.pathname + location.search;
            const isCustomActive = item.href.includes('?tab=')
              ? currentFull === item.href
              : item.href === '/admin/partidos'
                ? location.pathname === '/admin/partidos' && !location.search.includes('tab=posiciones')
                : undefined;

            return (
              <NavLink
                key={item.href}
                to={item.href}
                end={item.href === '/admin'}
                className={({ isActive }) =>
                  `admin-nav-item ${(isCustomActive !== undefined ? isCustomActive : isActive) ? 'admin-nav-item--active' : ''}`
                }
                onClick={() => setSidebarOpen(false)}
              >
                <span className="admin-nav-icon" style={{ display: 'flex', alignItems: 'center' }}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
                {item.badge != null && <span className="admin-nav-badge">{item.badge}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-user">
            <div className="admin-user-avatar">{profile?.full_name?.[0]?.toUpperCase() ?? 'A'}</div>
            <div>
              <div className="admin-user-name">{profile?.full_name}</div>
              <div className="admin-user-role">
                {profile?.role === 'superadmin' ? 'Super Admin' : 'Administrador'}
              </div>
            </div>
          </div>
          <div className="admin-sidebar-footer-buttons">
            <Link to="/" className="btn btn-sm btn-sidebar-footer" title="Ir al sitio público">
              <ExternalLink size={14} /> Sitio
            </Link>
            <button
              onClick={handleSignOut}
              className="btn btn-sm btn-sidebar-footer btn-sidebar-logout"
              title="Cerrar sesión"
            >
              <LogOut size={14} /> Salir
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="admin-main">
        {/* Top bar */}
        <header className="admin-topbar">
          <button
            className="admin-menu-btn"
            onClick={() => setSidebarOpen(true)}
            aria-label="Abrir menú"
          >
            <Menu size={20} />
          </button>
          <span className="admin-topbar-title">Panel de Administración — C.A.N.V.</span>
          <div className="admin-topbar-actions">
            <button
              onClick={toggleTheme}
              className="nav-theme-toggle"
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            >
              {theme === 'dark' ? (
                <Sun size={16} className="theme-sun-icon" />
              ) : (
                <Moon size={16} className="theme-moon-icon" />
              )}
            </button>
            <Link
              to="/admin/auditoria"
              className="btn btn-ghost btn-sm"
              style={{ gap: 'var(--space-1)', color: '#ef4444' }}
              title="Auditoría y Backups"
            >
              <Shield size={14} /> Auditoría
            </Link>
            <Link
              to="/"
              className="btn btn-ghost btn-sm"
              style={{ gap: 'var(--space-1)' }}
              title="Ver sitio público"
            >
              <ExternalLink size={14} /> Ver sitio
            </Link>
            <button onClick={handleSignOut} className="admin-topbar-logout" title="Cerrar sesión">
              <LogOut size={14} />
              <span>Salir</span>
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="admin-content">
          <AdminErrorBoundary>
            <ToastProvider>
              <Outlet />
            </ToastProvider>
          </AdminErrorBoundary>
        </main>
      </div>
    </div>
  );
}
