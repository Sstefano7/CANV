import { lazy, Suspense, useEffect } from 'react';
import './styles/index.css';
import './styles/layout.css';
import './styles/components.css';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AlertCircle, Search } from './icons';
import { recordPageView } from './lib/analyticsService';

// Layout público
import PublicLayout from './components/layout/PublicLayout';

// Páginas públicas
import HomePage from './pages/public/HomePage';
import NewsPage from './pages/public/NewsPage';
import NewsDetailPage from './pages/public/NewsDetailPage';
import FixturePage from './pages/public/FixturePage';
import RosterPage from './pages/public/RosterPage';
import ShopPage from './pages/public/ShopPage';
import PalmaresPage from './pages/public/PalmaresPage';
import GalleryPage from './pages/public/GalleryPage';
import HistoryPage from './pages/public/HistoryPage';
import SponsorsPage from './pages/public/SponsorsPage';
import AsociatePage from './pages/public/AsociatePage';
import VerificarCarnetPage from './pages/public/VerificarCarnetPage';

// Auth
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import DashboardPage from './pages/auth/DashboardPage';
import PendingPage from './pages/auth/PendingPage';
import RejectedPage from './pages/auth/RejectedPage';
import ProfesorDashboardPage from './pages/auth/ProfesorDashboardPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';
import SsoCallbackPage from './pages/auth/SsoCallbackPage';
import { ClerkConfigProvider } from './context/ClerkContext';

// Admin (Cargado perezosamente vía React.lazy para optimizar el bundle inicial)
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminDashboardHome = lazy(() => import('./pages/admin/AdminDashboardHome'));
const UsersPage = lazy(() => import('./pages/admin/UsersPage'));
const CuotasAdminPage = lazy(() => import('./pages/admin/CuotasAdminPage'));
const CuotasConfigPage = lazy(() => import('./pages/admin/CuotasConfigPage'));
const GrupoFamiliarAdminPage = lazy(() => import('./pages/admin/GrupoFamiliarAdminPage'));
const NoticiasAdminPage = lazy(() => import('./pages/admin/NoticiasAdminPage'));
const GaleriaAdminPage = lazy(() => import('./pages/admin/GaleriaAdminPage'));
const JugadoresAdminPage = lazy(() => import('./pages/admin/JugadoresAdminPage'));
const CuerpoTecnicoAdminPage = lazy(() => import('./pages/admin/CuerpoTecnicoAdminPage'));
const LogrosAdminPage = lazy(() => import('./pages/admin/LogrosAdminPage'));
const TiendaAdminPage = lazy(() => import('./pages/admin/TiendaAdminPage'));
const DisciplinasAdminPage = lazy(() => import('./pages/admin/DisciplinasAdminPage'));
const FixtureAdminPage = lazy(() => import('./pages/admin/FixtureAdminPage'));
const SponsorsAdminPage = lazy(() => import('./pages/admin/SponsorsAdminPage'));
const AuditoriaBackupsPage = lazy(() => import('./pages/admin/AuditoriaBackupsPage'));
const RolesAdminPage = lazy(() => import('./pages/admin/RolesAdminPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
    },
  },
});

function ComingSoonPage({ title }: { title: string }) {
  return (
    <div
      style={{
        minHeight: '100vh',
        paddingTop: 'var(--header-total)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div className="empty-state">
        <div className="empty-state-icon" style={{ display: 'flex', justifyContent: 'center' }}>
          <AlertCircle size={40} />
        </div>
        <h1 className="empty-state-title">{title}</h1>
        <p className="empty-state-text">
          Esta sección estará disponible próximamente. Estamos trabajando para vos.
        </p>
        <a href="/" className="btn btn-primary" style={{ marginTop: 'var(--space-6)' }}>
          Volver al Inicio
        </a>
      </div>
    </div>
  );
}

function StaticPage({ title }: { title: string }) {
  const linkStyle = { color: 'var(--color-primary)', textDecoration: 'underline' };
  return (
    <div
      style={{
        minHeight: '100vh',
        paddingTop: 'var(--header-total)',
        paddingBottom: 'var(--space-12)',
      }}
    >
      <div
        className="container"
        style={{ maxWidth: 800, margin: '0 auto', padding: 'var(--space-8) var(--space-4)' }}
      >
        <h1
          style={{ fontSize: 'var(--text-3xl)', fontWeight: 800, marginBottom: 'var(--space-6)' }}
        >
          {title}
        </h1>
        <div style={{ lineHeight: 1.8, color: 'var(--color-text-light)' }}>
          <p style={{ marginBottom: 'var(--space-4)' }}>
            Este documento establece los términos y condiciones bajo los cuales se brinda el acceso
            y uso de la plataforma web del <strong>Club Atlético Nueva Vizcaya (C.A.N.V.)</strong>.
          </p>
          <h2
            style={{
              fontSize: 'var(--text-xl)',
              fontWeight: 700,
              marginTop: 'var(--space-8)',
              marginBottom: 'var(--space-3)',
            }}
          >
            1. Aceptación de los Términos
          </h2>
          <p style={{ marginBottom: 'var(--space-4)' }}>
            Al registrarse y utilizar la plataforma, el usuario acepta cumplir con estos términos y
            condiciones. Si no está de acuerdo, no debe utilizar el servicio.
          </p>
          <h2
            style={{
              fontSize: 'var(--text-xl)',
              fontWeight: 700,
              marginTop: 'var(--space-8)',
              marginBottom: 'var(--space-3)',
            }}
          >
            2. Uso de la Plataforma
          </h2>
          <p style={{ marginBottom: 'var(--space-4)' }}>
            El usuario se compromete a proporcionar información veraz y actualizada durante el
            proceso de registro. El C.A.N.V. se reserva el derecho de suspender cuentas que
            proporcionen información falsa.
          </p>
          <h2
            style={{
              fontSize: 'var(--text-xl)',
              fontWeight: 700,
              marginTop: 'var(--space-8)',
              marginBottom: 'var(--space-3)',
            }}
          >
            3. Protección de Datos
          </h2>
          <p style={{ marginBottom: 'var(--space-4)' }}>
            Los datos personales proporcionados serán tratados conforme a la Ley de Protección de
            Datos Personales (Ley 25.326). El usuario puede solicitar la modificación o eliminación
            de sus datos contactando a la administración del club.
          </p>
          <h2
            style={{
              fontSize: 'var(--text-xl)',
              fontWeight: 700,
              marginTop: 'var(--space-8)',
              marginBottom: 'var(--space-3)',
            }}
          >
            4. Modificaciones
          </h2>
          <p style={{ marginBottom: 'var(--space-4)' }}>
            El C.A.N.V. se reserva el derecho de modificar estos términos en cualquier momento. Los
            cambios serán notificados a través de la plataforma.
          </p>
          <p
            style={{
              marginTop: 'var(--space-8)',
              color: 'var(--color-text-muted)',
              fontSize: 'var(--text-sm)',
            }}
          >
            Última actualización: Julio 2026. Ante cualquier consulta, contactanos en{' '}
            <a href="mailto:club@canv.com.ar" style={linkStyle}>
              club@canv.com.ar
            </a>
            .
          </p>
        </div>
        <a href="/" className="btn btn-primary" style={{ marginTop: 'var(--space-6)' }}>
          Volver al Inicio
        </a>
      </div>
    </div>
  );
}

function RouteChangeTracker() {
  const location = useLocation();

  useEffect(() => {
    // Solo registrar visitas del sitio público; excluir completamente el panel de administración
    if (!location.pathname.startsWith('/admin')) {
      recordPageView(location.pathname);
    }
  }, [location.pathname]);

  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <BrowserRouter>
          <AuthProvider>
            <ClerkConfigProvider>
              <RouteChangeTracker />
              <Routes>
                {/* ─── Rutas públicas ─── */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/noticias" element={<NewsPage />} />
                  <Route path="/noticias/:slug" element={<NewsDetailPage />} />
                  <Route path="/fixture" element={<FixturePage />} />
                  <Route path="/plantel" element={<RosterPage />} />
                  <Route path="/futbol/fixture" element={<Navigate to="/fixture" replace />} />
                  <Route path="/futbol/plantel" element={<Navigate to="/plantel" replace />} />
                  <Route path="/tienda" element={<ShopPage />} />

                  {/* Logros y Títulos (antes Palmarés) */}
                  <Route path="/logros" element={<PalmaresPage />} />
                  {/* Redirect de la ruta vieja */}
                  <Route path="/palmares" element={<Navigate to="/logros" replace />} />

                  <Route path="/galeria" element={<GalleryPage />} />
                  <Route path="/sponsors" element={<SponsorsPage />} />
                  <Route path="/historia" element={<HistoryPage />} />
                  <Route path="/asociarse" element={<AsociatePage />} />
                  <Route path="/verificar/:numeroSocio" element={<VerificarCarnetPage />} />
                  <Route path="/terminos" element={<StaticPage title="Términos y Condiciones" />} />
                  <Route
                    path="/privacidad"
                    element={<StaticPage title="Política de Privacidad" />}
                  />

                  {/* Auth routes */}
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/registro" element={<RegisterPage />} />
                  <Route path="/sso-callback" element={<SsoCallbackPage />} />
                  <Route path="/olvide-contrasena" element={<ForgotPasswordPage />} />
                  <Route path="/recuperar-contrasena" element={<ForgotPasswordPage />} />
                  <Route path="/restablecer-contrasena" element={<ResetPasswordPage />} />

                  {/* Páginas de estado de cuenta (accesibles sin aprobación) */}
                  <Route
                    path="/cuenta-pendiente"
                    element={
                      <ProtectedRoute>
                        <PendingPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/cuenta-rechazada" element={<RejectedPage />} />

                  {/* Panel del socio/jugador */}
                  <Route
                    path="/mi-cuenta"
                    element={
                      <ProtectedRoute requireApproved>
                        <DashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/mi-cuenta/cuotas" element={<Navigate to="/mi-cuenta" replace />} />
                  <Route path="/mi-cuenta/carnet" element={<Navigate to="/mi-cuenta" replace />} />

                  {/* Panel del profesor */}
                  <Route
                    path="/mi-cuenta/profesor"
                    element={
                      <ProtectedRoute requireApproved requireRole="profesor">
                        <ProfesorDashboardPage />
                      </ProtectedRoute>
                    }
                  />

                  {/* 404 */}
                  <Route path="*" element={<ComingSoonPage title="Página no encontrada (404)" />} />
                </Route>

                {/* ─── Panel de Administración (Lazy Loaded) ─── */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute requireAdmin>
                      <Suspense
                        fallback={
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              height: '100vh',
                              background: '#0a0a0c',
                              color: '#fff',
                            }}
                          >
                            <span
                              className="spinner"
                              style={{ width: 40, height: 40, borderWidth: 3 }}
                            />
                          </div>
                        }
                      >
                        <AdminLayout />
                      </Suspense>
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<AdminDashboardHome />} />
                  <Route path="usuarios" element={<UsersPage />} />
                  <Route path="grupos-familiares" element={<GrupoFamiliarAdminPage />} />
                  <Route path="cuotas" element={<CuotasAdminPage />} />
                  <Route path="cuotas-config" element={<CuotasConfigPage />} />
                  <Route path="noticias" element={<NoticiasAdminPage />} />
                  <Route path="galeria" element={<GaleriaAdminPage />} />
                  <Route path="disciplinas" element={<DisciplinasAdminPage />} />
                  <Route path="partidos" element={<FixtureAdminPage />} />
                  <Route path="fixture" element={<Navigate to="/admin/partidos" replace />} />
                  <Route
                    path="posiciones"
                    element={<Navigate to="/admin/partidos?tab=posiciones" replace />}
                  />
                  <Route
                    path="torneos"
                    element={<Navigate to="/admin/partidos?tab=posiciones" replace />}
                  />
                  <Route path="jugadores" element={<JugadoresAdminPage />} />
                  <Route path="cuerpo-tecnico" element={<CuerpoTecnicoAdminPage />} />
                  <Route path="logros" element={<LogrosAdminPage />} />
                  <Route path="tienda" element={<TiendaAdminPage />} />
                  <Route path="sponsors" element={<SponsorsAdminPage />} />
                  <Route path="auditoria" element={<AuditoriaBackupsPage />} />
                  <Route path="roles" element={<RolesAdminPage />} />
                  <Route
                    path="*"
                    element={
                      <div className="empty-state" style={{ paddingTop: 'var(--space-12)' }}>
                        <div
                          className="empty-state-icon"
                          style={{ display: 'flex', justifyContent: 'center' }}
                        >
                          <Search size={40} />
                        </div>
                        <h2 className="empty-state-title">Página no encontrada</h2>
                        <p className="empty-state-text">
                          La sección de administración que buscás no existe.
                        </p>
                        <a
                          href="/admin"
                          className="btn btn-primary"
                          style={{ marginTop: 'var(--space-4)' }}
                        >
                          Volver al Dashboard
                        </a>
                      </div>
                    }
                  />
                </Route>
              </Routes>
            </ClerkConfigProvider>
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
