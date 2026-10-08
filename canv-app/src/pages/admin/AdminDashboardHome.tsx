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
  Eye,
  MapPin,
  Globe,
} from '../../icons';
import {
  getSiteAnalytics,
  resetSiteAnalytics,
  type SiteAnalyticsData,
} from '../../lib/analyticsService';
import { useAuth } from '../../context/AuthContext';
import { Calendar, Trophy, Target, Dumbbell } from '../../icons';
import { isSameCategory } from '../../lib/tournamentService';
import { formatMatchDate } from '../../utils/dateUtils';
import './Admin.css';

interface Stats {
  totalUsuarios: number;
  pendientes: number;
  socios: number;
  morosos: number;
}

interface DelegateRecentMatch {
  id: string;
  opponent_name: string;
  match_date: string;
  location: string;
  result: string;
  home_score?: number | null;
  away_score?: number | null;
  competition?: string | null;
}

interface DisciplinaRow {
  id: string;
  name?: string | null;
  category?: string | null;
}

interface NoticiaRow {
  category?: string | null;
}

interface GaleriaRow {
  category?: string | null;
  event_name?: string | null;
}

interface DelegateStats {
  matchesCount: number;
  playersCount: number;
  newsCount: number;
  photosCount: number;
  recentMatches: DelegateRecentMatch[];
}

export default function AdminDashboardHome() {
  const { profile, isDelegado, delegatedRole, delegatedCategory } = useAuth();

  const [stats, setStats] = useState<Stats>({
    totalUsuarios: 0,
    pendientes: 0,
    socios: 0,
    morosos: 0,
  });
  const [delegateStats, setDelegateStats] = useState<DelegateStats>({
    matchesCount: 0,
    playersCount: 0,
    newsCount: 0,
    photosCount: 0,
    recentMatches: [],
  });
  const [analytics, setAnalytics] = useState<SiteAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      setLoading(true);
      if (isDelegado && delegatedCategory) {
        try {
          // Cargar datos exclusivos para la categoría del delegado
          const [discsRes, newsRes, photosRes] = await Promise.all([
            db.from('disciplinas').select('id, name, category'),
            db.from('noticias').select('id, category'),
            db.from('galeria').select('id, category, event_name'),
          ]);

          const matchingDiscs = ((discsRes.data ?? []) as DisciplinaRow[]).filter((d) =>
            isSameCategory(d.category || d.name, delegatedCategory),
          );
          const discIds = matchingDiscs.map((d) => d.id);

          let matchesCount = 0;
          let playersCount = 0;
          let recentMatches: DelegateRecentMatch[] = [];

          if (discIds.length > 0) {
            const [matchesRes, playersRes] = await Promise.all([
              db
                .from('partidos')
                .select(
                  'id, opponent_name, match_date, location, result, home_score, away_score, competition',
                )
                .in('disciplina_id', discIds)
                .order('match_date', { ascending: false })
                .limit(5),
              db
                .from('jugadores')
                .select('id', { count: 'exact', head: true })
                .in('disciplina_id', discIds)
                .eq('is_archived', false),
            ]);

            recentMatches = (matchesRes.data ?? []) as DelegateRecentMatch[];
            matchesCount = recentMatches.length;
            playersCount = playersRes.count ?? 0;
          }

          const filteredNews = ((newsRes.data ?? []) as NoticiaRow[]).filter((n) => {
            const cat = n.category?.toLowerCase() || '';
            const delCat = delegatedCategory.toLowerCase();
            return (
              cat.includes(delCat) ||
              delCat.includes(cat) ||
              (delCat.includes('femenino') && cat.includes('femenino'))
            );
          });

          const filteredPhotos = ((photosRes.data ?? []) as GaleriaRow[]).filter((f) => {
            const cat = (f.category || f.event_name || '').toLowerCase();
            const delCat = delegatedCategory.toLowerCase();
            return (
              cat.includes(delCat) ||
              delCat.includes(cat) ||
              (delCat.includes('femenino') && cat.includes('femenino'))
            );
          });

          setDelegateStats({
            matchesCount,
            playersCount,
            newsCount: filteredNews.length,
            photosCount: filteredPhotos.length,
            recentMatches,
          });
        } catch (err) {
          console.error('Error fetching delegate stats:', err);
        } finally {
          setLoading(false);
        }
        return;
      }

      // Flujo normal para Admin / Superadmin
      const [resTotal, resPendientes, resSocios, resMorosos, siteAnalytics] = await Promise.all([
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
        getSiteAnalytics(),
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
      setAnalytics(siteAnalytics);
      setLoading(false);
    };
    fetchStats();
  }, [isDelegado, delegatedCategory]);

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

  if (isDelegado && delegatedCategory) {
    const p = delegatedRole?.permissions;
    const delegateActions = [
      p?.matches && {
        label: 'Fixture y Resultados',
        href: '/admin/partidos',
        icon: <Calendar size={22} />,
        color: '#2563eb',
        desc: 'Cargar partidos, resultados y goles en vivo',
      },
      p?.standings && {
        label: 'Tabla de Posiciones',
        href: '/admin/partidos?tab=posiciones',
        icon: <Trophy size={22} />,
        color: '#16a34a',
        desc: 'Actualizar puntos, goles y clasificados',
      },
      p?.scorers && {
        label: 'Tabla de Goleadores',
        href: '/admin/partidos?tab=goleadores',
        icon: <Target size={22} />,
        color: '#d97706',
        desc: 'Goleadores y máximos artilleros',
      },
      p?.roster && {
        label: 'Plantel y Jugadores',
        href: '/admin/jugadores',
        icon: <Dumbbell size={22} />,
        color: '#9333ea',
        desc: 'Dorsales, fotos de plantel y lista de buena fe',
      },
      p?.news && {
        label: 'Noticias de la Categoría',
        href: '/admin/noticias',
        icon: <Newspaper size={22} />,
        color: '#ea580c',
        desc: 'Publicar novedades y crónicas de partidos',
      },
      p?.gallery && {
        label: 'Galería de Fotos',
        href: '/admin/galeria',
        icon: <Image size={22} />,
        color: '#0284c7',
        desc: 'Subir fotografías oficiales de los encuentros',
      },
    ].filter(Boolean) as {
      label: string;
      href: string;
      icon: React.ReactNode;
      color: string;
      desc: string;
    }[];

    return (
      <div>
        <div className="admin-page-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'rgba(37, 99, 235, 0.15)',
                  color: 'var(--color-primary)',
                }}
              >
                {delegatedRole?.roleTitle || `Delegado ${delegatedCategory}`}
              </span>
            </div>
            <h1 className="admin-page-title">Panel de Delegado — {delegatedCategory}</h1>
            <p className="admin-page-subtitle">
              Bienvenido, {profile?.full_name || 'Delegado'}. Tu acceso está configurado
              exclusivamente para gestionar los módulos de {delegatedCategory}.
            </p>
          </div>
        </div>

        {/* Stats de la categoría */}
        <div className="admin-stats">
          <div className="admin-stat" style={{ borderLeft: '4px solid #2563eb' }}>
            <div
              className="admin-stat-icon"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#2563eb',
              }}
            >
              <Calendar size={22} />
            </div>
            <div className="admin-stat-value" style={{ color: '#2563eb' }}>
              {loading ? '—' : delegateStats.matchesCount}
            </div>
            <div className="admin-stat-label">Partidos Registrados</div>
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
              <Dumbbell size={22} />
            </div>
            <div className="admin-stat-value" style={{ color: '#16a34a' }}>
              {loading ? '—' : delegateStats.playersCount}
            </div>
            <div className="admin-stat-label">Jugadores en Plantel</div>
          </div>
          <div className="admin-stat" style={{ borderLeft: '4px solid #ea580c' }}>
            <div
              className="admin-stat-icon"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ea580c',
              }}
            >
              <Newspaper size={22} />
            </div>
            <div className="admin-stat-value" style={{ color: '#ea580c' }}>
              {loading ? '—' : delegateStats.newsCount}
            </div>
            <div className="admin-stat-label">Noticias de la Categoría</div>
          </div>
          <div className="admin-stat" style={{ borderLeft: '4px solid #0284c7' }}>
            <div
              className="admin-stat-icon"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0284c7',
              }}
            >
              <Image size={22} />
            </div>
            <div className="admin-stat-value" style={{ color: '#0284c7' }}>
              {loading ? '—' : delegateStats.photosCount}
            </div>
            <div className="admin-stat-label">Fotos en Galería</div>
          </div>
        </div>

        {/* Acciones Rápidas */}
        <div className="admin-card" style={{ marginBottom: 'var(--space-6)' }}>
          <div className="admin-card-header">
            <h2 className="admin-card-title">Módulos Asignados a tu Función</h2>
          </div>
          <div className="admin-card-body">
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 'var(--space-4)',
              }}
            >
              {delegateActions.map((action) => (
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
                    <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                      {action.label}
                    </div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                      {action.desc}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Últimos partidos registrados de la categoría */}
        {p?.matches && (
          <div className="admin-card">
            <div
              className="admin-card-header"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <h2 className="admin-card-title">Últimos Partidos de {delegatedCategory}</h2>
              <Link to="/admin/partidos" className="btn btn-sm btn-primary">
                Ver todos / Cargar resultado
              </Link>
            </div>
            <div className="admin-card-body" style={{ padding: 0 }}>
              {delegateStats.recentMatches.length === 0 ? (
                <div
                  style={{
                    padding: 'var(--space-6)',
                    textAlign: 'center',
                    color: 'var(--color-text-muted)',
                  }}
                >
                  Aún no hay partidos cargados para {delegatedCategory}.
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Rival</th>
                        <th>Condición</th>
                        <th>Torneo</th>
                        <th>Resultado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {delegateStats.recentMatches.map((m) => (
                        <tr key={m.id}>
                          <td>{formatMatchDate(m.match_date)}</td>
                          <td>
                            <strong>{m.opponent_name}</strong>
                          </td>
                          <td>{m.location === 'local' ? '🏠 Local' : '✈️ Visitante'}</td>
                          <td>{m.competition || 'Liga Federalense'}</td>
                          <td>
                            <span
                              className={`status-badge status-badge--${m.result === 'Pendiente' ? 'pendiente' : 'aprobado'}`}
                            >
                              {m.result}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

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
        <div className="admin-stat" style={{ borderLeft: '4px solid #2563eb' }}>
          <div
            className="admin-stat-icon"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#2563eb',
            }}
          >
            <Eye size={22} />
          </div>
          <div className="admin-stat-value" style={{ color: '#2563eb' }}>
            {loading ? '—' : (analytics?.totalVisits ?? 0).toLocaleString('es-AR')}
          </div>
          <div className="admin-stat-label">Visitas de la página</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
            {loading
              ? ''
              : `${(analytics?.uniqueVisitors ?? 0).toLocaleString('es-AR')} personas únicas • ${analytics?.todayVisits ?? 0} hoy`}
          </div>
        </div>
      </div>

      {/* Visitas y Audiencia del Sitio Web */}
      <div className="admin-card" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="admin-card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Eye size={18} color="var(--color-primary)" />
            <h2 className="admin-card-title">Audiencia y Personas que visitaron la página</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="button"
              onClick={async () => {
                if (
                  window.confirm('¿Deseas reiniciar las estadísticas de visitas y personas a 0?')
                ) {
                  const fresh = await resetSiteAnalytics();
                  setAnalytics(fresh);
                }
              }}
              style={{
                fontSize: '0.72rem',
                padding: '3px 9px',
                background: 'transparent',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--color-text-muted)',
                cursor: 'pointer',
                fontWeight: 600,
              }}
              title="Reiniciar contador de visitas a 0"
            >
              Reiniciar a 0
            </button>
            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
              Actualizado en tiempo real
            </span>
          </div>
        </div>
        <div className="admin-card-body">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 'var(--space-4)',
              marginBottom: 'var(--space-5)',
            }}
          >
            <div
              style={{
                background: 'var(--color-surface-2)',
                padding: 'var(--space-4)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--color-border)',
              }}
            >
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--color-text-muted)',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                }}
              >
                Total de Visitas
              </div>
              <div
                style={{
                  fontSize: '1.8rem',
                  fontWeight: 900,
                  color: 'var(--color-text-primary)',
                  marginTop: '4px',
                }}
              >
                {(analytics?.totalVisits ?? 0).toLocaleString('es-AR')}
              </div>
              <div
                style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '2px' }}
              >
                Visualizaciones acumuladas
              </div>
            </div>

            <div
              style={{
                background: 'var(--color-surface-2)',
                padding: 'var(--space-4)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--color-border)',
              }}
            >
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--color-text-muted)',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                }}
              >
                Personas / Visitantes Únicos
              </div>
              <div
                style={{ fontSize: '1.8rem', fontWeight: 900, color: '#16a34a', marginTop: '4px' }}
              >
                {(analytics?.uniqueVisitors ?? 0).toLocaleString('es-AR')}
              </div>
              <div
                style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '2px' }}
              >
                {analytics?.locations && Object.keys(analytics.locations).length > 0
                  ? `Dispositivos únicos • ${Object.keys(analytics.locations).length} ${Object.keys(analytics.locations).length === 1 ? 'localidad' : 'localidades'}`
                  : 'Dispositivos únicos detectados'}
              </div>
            </div>

            <div
              style={{
                background: 'var(--color-surface-2)',
                padding: 'var(--space-4)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--color-border)',
              }}
            >
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--color-text-muted)',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                }}
              >
                Visitas Hoy
              </div>
              <div
                style={{ fontSize: '1.8rem', fontWeight: 900, color: '#2563eb', marginTop: '4px' }}
              >
                {(analytics?.todayVisits ?? 0).toLocaleString('es-AR')}
              </div>
              <div
                style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '2px' }}
              >
                Sesiones en las últimas 24 hs
              </div>
            </div>
          </div>

          {/* Grilla: Secciones más vistas & Procedencia de visitantes */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 'var(--space-4)',
            }}
          >
            {/* Columna 1: Páginas más visitadas */}
            <div
              style={{
                background: 'var(--color-surface-2)',
                padding: 'var(--space-4)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--color-border)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: 'var(--space-3)',
                }}
              >
                <Eye size={16} color="var(--color-primary)" />
                <span
                  style={{
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: 'var(--color-text-secondary)',
                  }}
                >
                  Secciones más vistas por los usuarios:
                </span>
              </div>
              {analytics?.pageViews && Object.keys(analytics.pageViews).length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {Object.entries(analytics.pageViews)
                    .sort(([, a], [, b]) => b - a)
                    .slice(0, 5)
                    .map(([path, count]) => {
                      const percent = Math.min(
                        100,
                        Math.round((count / (analytics.totalVisits || 1)) * 100),
                      );
                      const label =
                        path === '/'
                          ? 'Inicio (Home)'
                          : path === '/fixture'
                            ? 'Fixture & Resultados'
                            : path === '/tienda'
                              ? 'Tienda Oficial'
                              : path === '/noticias'
                                ? 'Noticias del Club'
                                : path === '/asociarse'
                                  ? 'Hacete Socio'
                                  : path;

                      return (
                        <div
                          key={path}
                          style={{ display: 'flex', alignItems: 'center', gap: '12px' }}
                        >
                          <span
                            style={{
                              width: '140px',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              color: 'var(--color-text-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                            title={label}
                          >
                            {label}
                          </span>
                          <div
                            style={{
                              flex: 1,
                              height: '8px',
                              background: 'var(--color-border)',
                              borderRadius: '999px',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${percent}%`,
                                height: '100%',
                                background: 'var(--color-primary)',
                                borderRadius: '999px',
                              }}
                            />
                          </div>
                          <span
                            style={{
                              fontSize: '0.78rem',
                              color: 'var(--color-text-muted)',
                              minWidth: '65px',
                              textAlign: 'right',
                            }}
                          >
                            {count} visitas
                          </span>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--color-text-muted)',
                    padding: 'var(--space-3) 0',
                  }}
                >
                  Aún no hay navegación registrada.
                </div>
              )}
            </div>

            {/* Columna 2: Ubicación geográfica de los visitantes */}
            <div
              style={{
                background: 'var(--color-surface-2)',
                padding: 'var(--space-4)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--color-border)',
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
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <MapPin size={16} color="#16a34a" />
                  <span
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    Procedencia de los Visitantes:
                  </span>
                </div>
                {analytics?.countries && Object.keys(analytics.countries).length > 0 && (
                  <span
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--color-text-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <Globe size={13} />
                    {Object.keys(analytics.countries).slice(0, 2).join(', ')}
                  </span>
                )}
              </div>

              {analytics?.locations && Object.keys(analytics.locations).length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {Object.entries(analytics.locations)
                    .sort(([, a], [, b]) => b - a)
                    .slice(0, 5)
                    .map(([loc, count]) => {
                      const totalLocCount =
                        Object.values(analytics.locations || {}).reduce((s, c) => s + c, 0) || 1;
                      const percent = Math.min(100, Math.round((count / totalLocCount) * 100));

                      return (
                        <div
                          key={loc}
                          style={{ display: 'flex', alignItems: 'center', gap: '12px' }}
                        >
                          <span
                            style={{
                              width: '140px',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              color: 'var(--color-text-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                            title={loc}
                          >
                            📍 {loc}
                          </span>
                          <div
                            style={{
                              flex: 1,
                              height: '8px',
                              background: 'var(--color-border)',
                              borderRadius: '999px',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${percent}%`,
                                height: '100%',
                                background: '#16a34a',
                                borderRadius: '999px',
                              }}
                            />
                          </div>
                          <span
                            style={{
                              fontSize: '0.78rem',
                              color: 'var(--color-text-muted)',
                              minWidth: '65px',
                              textAlign: 'right',
                            }}
                          >
                            {count} {count === 1 ? 'persona' : 'personas'}
                          </span>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--color-text-muted)',
                    padding: 'var(--space-3) 0',
                    lineHeight: 1.4,
                  }}
                >
                  Detectando ubicaciones automáticamente vía GeoIP (Campana, Zárate, CABA, etc.) de
                  forma no invasiva para cada visitante único.
                </div>
              )}
            </div>
          </div>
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
