import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../lib/db';
import {
  ArrowRight,
  Calendar,
  MapPin,
  Trophy,
  Star,
  Users,
  Newspaper,
  Check,
  ShoppingBag,
  ChevronRight,
  X,
} from '../../icons';
import { formatMatchDate, formatRelativeDate } from '../../utils/dateUtils';
import type { NewsArticle, Sponsor, PalmaresEntry, Discipline } from '../../types';
import {
  mockDisciplines,
  mockMatches,
  mockNews,
  mockSponsors,
  mockPalmares,
} from '../../data/mockData';
import './HomePage.css';

interface KitItem {
  id: string;
  category: string;
  label: string;
  tag: string;
  shortName: string;
  image: string;
  imageHighRes: string;
  badge: string;
  accentColor: string;
  description: string;
}

const CANV_KITS: KitItem[] = [
  {
    id: 'primera',
    category: 'Primera División',
    label: 'Primera División',
    tag: 'Plantel Superior • Oficial 2026',
    shortName: 'Primera',
    image: '/images/indumentaria/primera-web.jpg',
    imageHighRes: '/images/indumentaria/primera.jpg',
    badge: '🔴🔵 Primera División',
    accentColor: '#e52521',
    description:
      'Conjunto oficial de juego de la Primera División del C.A.N.V. Colores tradicionales rojinegros y azul con tecnología de alto rendimiento.',
  },
  {
    id: 'reserva',
    category: 'Reserva Sub-25',
    label: 'Reserva Sub-25',
    tag: 'Categoría Sub-25 • Oficial 2026',
    shortName: 'Reserva',
    image: '/images/indumentaria/reserva-web.jpg',
    imageHighRes: '/images/indumentaria/reserva.jpg',
    badge: '⭐ Reserva Sub-25',
    accentColor: '#2563eb',
    description:
      'Indumentaria oficial de la Reserva Sub-25. El semillero que defiende la camiseta con orgullo y pasión.',
  },
  {
    id: 'femenino',
    category: 'Fútbol Femenino',
    label: 'Fútbol Femenino',
    tag: 'Plantel Femenino • Oficial 2026',
    shortName: 'Femenino',
    image: '/images/indumentaria/femenino-web.jpg',
    imageHighRes: '/images/indumentaria/femenino.jpg',
    badge: '⚡ Fútbol Femenino',
    accentColor: '#ec4899',
    description:
      'Indumentaria oficial del Fútbol Femenino del C.A.N.V. Fuerza, talento y pertenencia en la liga regional.',
  },
  {
    id: 'sub17',
    category: 'Juveniles Sub-17',
    label: 'Juveniles Sub-17',
    tag: 'Divisiones Formativas • Oficial 2026',
    shortName: 'Sub-17',
    image: '/images/indumentaria/sub17-web.jpg',
    imageHighRes: '/images/indumentaria/sub17.jpg',
    badge: '🔥 Juveniles Sub-17',
    accentColor: '#f59e0b',
    description:
      'La indumentaria de las formativas Sub-17. Formando deportistas y personas con los valores del club.',
  },
];

const CATEGORY_BG: Record<string, string> = {
  'Primera División': '/images/club/primera.jpg',
  'Reserva (Sub 25)': '/images/club/reserva-3.jpg',
  'Reserva Sub-25': '/images/club/reserva-3.jpg',
  'Primera División Femenino': '/images/club/femenino.jpg',
};

const CATEGORY_POSITION: Record<string, string> = {
  'Primera División': 'center 35%',
  'Reserva (Sub 25)': 'center 45%',
  'Reserva Sub-25': 'center 45%',
  'Primera División Femenino': 'center 30%',
};

interface MatchData {
  id: string;
  match_date: string;
  opponent_name: string;
  opponent_logo_url?: string;
  location: string;
  venue_name?: string;
  result: string;
  notes?: string;
  disciplina?: { name: string; category?: string };
}

export default function HomePage() {
  const [selectedKitIndex, setSelectedKitIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [showKitModal, setShowKitModal] = useState(false);

  const [upcomingMatches, setUpcomingMatches] = useState<MatchData[]>(() =>
    (mockMatches as unknown as MatchData[])
      .filter((m) => new Date(m.match_date) >= new Date())
      .slice(0, 3),
  );
  const [recentResults, setRecentResults] = useState<MatchData[]>(() =>
    (mockMatches as unknown as MatchData[]).filter((m) => m.result !== 'Pendiente').slice(0, 3),
  );
  const [latestNews, setLatestNews] = useState<NewsArticle[]>(mockNews);
  const [activeSponsors, setActiveSponsors] = useState<Sponsor[]>(mockSponsors);
  const [palmares, setPalmares] = useState<PalmaresEntry[]>(mockPalmares);
  const [disciplines, setDisciplines] = useState<Discipline[]>(mockDisciplines);
  const [, setLoading] = useState(true);

  // Rotación automática suave de la indumentaria si el usuario no interactúa
  useEffect(() => {
    if (isHovered || showKitModal) return;
    const interval = setInterval(() => {
      setSelectedKitIndex((prev) => (prev + 1) % CANV_KITS.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [isHovered, showKitModal]);

  useEffect(() => {
    const fetchAll = async () => {
      const nowIso = new Date().toISOString();
      try {
        const [
          { data: upcomingData },
          { data: recentData },
          { data: newsData },
          { data: sponsorsData },
          { data: palmaresData },
          { data: disciplinesData },
        ] = await Promise.all([
          db
            .from('partidos')
            .select('*, disciplina:disciplinas(name, category)')
            .gte('match_date', nowIso)
            .order('match_date', { ascending: true })
            .limit(3),
          db
            .from('partidos')
            .select('*, disciplina:disciplinas(name, category)')
            .lt('match_date', nowIso)
            .neq('result', 'Pendiente')
            .order('match_date', { ascending: false })
            .limit(3),
          db
            .from('noticias')
            .select('*')
            .eq('is_published', true)
            .order('published_at', { ascending: false })
            .limit(4),
          db
            .from('sponsors')
            .select('*')
            .eq('is_active', true)
            .order('sort_order', { ascending: true }),
          db
            .from('logros')
            .select('*, disciplina:disciplinas(name)')
            .order('year', { ascending: false })
            .limit(4),
          db.from('disciplinas').select('*').eq('is_active', true).order('sort_order'),
        ]);

        if (upcomingData && upcomingData.length > 0)
          setUpcomingMatches(upcomingData as MatchData[]);
        if (recentData && recentData.length > 0) setRecentResults(recentData as MatchData[]);
        if (newsData && newsData.length > 0) setLatestNews(newsData);
        if (sponsorsData && sponsorsData.length > 0) setActiveSponsors(sponsorsData);
        if (palmaresData && palmaresData.length > 0) setPalmares(palmaresData);
        if (disciplinesData && disciplinesData.length > 0)
          setDisciplines(disciplinesData as Discipline[]);
      } catch {
        // Fallbacks already initialized from mockData
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, []);

  const featuredMatch = upcomingMatches[0];
  const activeKit = CANV_KITS[selectedKitIndex] || CANV_KITS[0];

  return (
    <div className="home-page">
      {/* ======= HERO SECTION ======= */}
      <section className="hero" id="inicio">
        <div className="hero-bg">
          <img src="/images/club/primera.jpg" alt="Estadio C.A.N.V." className="hero-bg-img" />
          <div className="hero-overlay" />
        </div>

        <div className="container hero-content">
          <div className="hero-badge animate-fade-in-up">
            <span className="hero-badge-dot" /> Temporada Oficial 2026
          </div>

          <h1 className="hero-title animate-fade-in-up" style={{ animationDelay: '100ms' }}>
            Club Atlético
            <br />
            <span className="hero-title-accent">Nueva Vizcaya</span>
          </h1>

          <p className="hero-subtitle animate-fade-in-up" style={{ animationDelay: '200ms' }}>
            Pasión, esfuerzo y compromiso. Nuestra cancha, nuestra gente, nuestro orgullo.
          </p>

          <div className="hero-actions animate-fade-in-up" style={{ animationDelay: '300ms' }}>
            <Link to="/asociarse" className="btn btn-white btn-lg">
              <Star size={18} />
              Hacete Socio
            </Link>
            <a href="#indumentaria" className="btn btn-outline-white btn-lg">
              <ShoppingBag size={18} />
              Indumentaria Oficial
            </a>
          </div>
        </div>

        {/* Match Ticker */}
        {featuredMatch && (
          <div className="hero-ticker">
            <div className="container">
              <div className="ticker-inner">
                <div className="ticker-label">
                  <Calendar size={14} />
                  Próximo Partido
                </div>
                <div className="ticker-match">
                  <span className="ticker-team" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <img src="/escudo.png" alt="CANV" style={{ width: 18, height: 18, objectFit: 'contain' }} />
                    C.A.N.V.
                  </span>
                  <div className="ticker-vs">
                    <span className="vs-text">vs</span>
                    <div className="ticker-date">{formatMatchDate(featuredMatch.match_date)}</div>
                  </div>
                  <span className="ticker-team" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    {featuredMatch.opponent_logo_url && (
                      <img
                        src={featuredMatch.opponent_logo_url}
                        alt={featuredMatch.opponent_name}
                        style={{ width: 18, height: 18, objectFit: 'contain', borderRadius: '50%', background: '#fff' }}
                      />
                    )}
                    {featuredMatch.opponent_name}
                  </span>
                </div>
                <div className="ticker-meta">
                  <span className={`ticker-location ${featuredMatch.location}`}>
                    {featuredMatch.location === 'local' ? 'Local' : 'Visitante'}
                  </span>
                  {featuredMatch.venue_name && (
                    <span className="ticker-venue">
                      <MapPin size={12} /> {featuredMatch.venue_name}
                    </span>
                  )}
                </div>
                <Link to="/fixture" className="btn btn-primary btn-sm">
                  Ver Fixture <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ======= STATS BAR ======= */}
      <section className="stats-bar">
        <div className="container">
          <div className="stats-grid">
            {[
              { value: '65+', label: 'Años de Historia', icon: <Trophy size={22} /> },
              { value: '320+', label: 'Socios Activos', icon: <Users size={22} /> },
              { value: '3', label: 'Planteles de Fútbol', icon: <Star size={22} /> },
              { value: '12', label: 'Títulos Regionales', icon: <Trophy size={22} /> },
            ].map((stat) => (
              <div key={stat.label} className="stat-item">
                <div className="stat-icon">{stat.icon}</div>
                <div className="stat-value">{stat.value}</div>
                <div className="stat-label">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ======= SECCIÓN DEDICADA: INDUMENTARIA OFICIAL 2026 ======= */}
      <section className="kits-section" id="indumentaria">
        <div className="container">
          <div className="section-header" style={{ marginBottom: 'var(--space-10)' }}>
            <div>
              <div className="section-label" style={{ color: 'var(--color-primary-light)' }}>
                Temporada Oficial 2026
              </div>
              <h2 className="section-title" style={{ color: '#ffffff' }}>
                La Piel del <span style={{ color: 'var(--color-primary-light)' }}>C.A.N.V.</span>
              </h2>
              <p
                style={{
                  color: 'rgba(255, 255, 255, 0.75)',
                  fontSize: 'var(--text-base)',
                  maxWidth: 640,
                  marginTop: 'var(--space-2)',
                }}
              >
                Diseñada para la alta competencia y el sentido de pertenencia. Conocé los conjuntos oficiales que visten a cada una de nuestras divisiones con orgullo rojinegro y azul.
              </p>
            </div>
            <Link
              to="/tienda"
              className="btn btn-secondary btn-sm"
              style={{ alignSelf: 'flex-start' }}
            >
              <ShoppingBag size={16} /> Tienda Oficial <ArrowRight size={14} />
            </Link>
          </div>

          <div className="kits-grid">
            {/* Columna Izquierda: Selector de Categorías y Detalles */}
            <div className="kits-info-col animate-fade-in-up">
              <div className="hero-kit-pills-label">
                <span>Elegí una categoría para explorar</span>
              </div>
              <div className="hero-kit-pills">
                {CANV_KITS.map((kit, idx) => (
                  <button
                    key={kit.id}
                    type="button"
                    className={`hero-kit-pill ${idx === selectedKitIndex ? 'hero-kit-pill--active' : ''}`}
                    onClick={() => setSelectedKitIndex(idx)}
                  >
                    <span>{kit.badge.split(' ')[0]}</span>
                    <span>{kit.label}</span>
                  </button>
                ))}
              </div>

              {/* Ficha técnica del conjunto */}
              <div
                className="hero-kit-info-box"
                style={{ maxWidth: '100%', marginBottom: 'var(--space-6)' }}
              >
                <div className="hero-kit-info-tag">{activeKit.tag}</div>
                <h3
                  style={{
                    fontSize: '1.4rem',
                    fontWeight: 800,
                    color: '#ffffff',
                    margin: '4px 0 8px',
                  }}
                >
                  Conjunto Oficial {activeKit.label}
                </h3>
                <div
                  className="hero-kit-info-desc"
                  style={{ fontSize: '0.95rem', lineHeight: 1.6 }}
                >
                  {activeKit.description}
                </div>
              </div>

              {/* Atributos oficiales */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                  gap: 'var(--space-3)',
                  marginBottom: 'var(--space-8)',
                }}
              >
                <div
                  style={{
                    background: 'rgba(255, 255, 255, 0.05)',
                    padding: '12px 16px',
                    borderRadius: '12px',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: 'rgba(255, 255, 255, 0.6)',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                    }}
                  >
                    Escudo
                  </div>
                  <div
                    style={{
                      fontSize: '0.9rem',
                      color: '#ffffff',
                      fontWeight: 600,
                      marginTop: '2px',
                    }}
                  >
                    Bordado Oficial HD
                  </div>
                </div>
                <div
                  style={{
                    background: 'rgba(255, 255, 255, 0.05)',
                    padding: '12px 16px',
                    borderRadius: '12px',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: 'rgba(255, 255, 255, 0.6)',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                    }}
                  >
                    Tecnología
                  </div>
                  <div
                    style={{
                      fontSize: '0.9rem',
                      color: '#ffffff',
                      fontWeight: 600,
                      marginTop: '2px',
                    }}
                  >
                    Tejido Pro-Match Dry
                  </div>
                </div>
                <div
                  style={{
                    background: 'rgba(255, 255, 255, 0.05)',
                    padding: '12px 16px',
                    borderRadius: '12px',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: 'rgba(255, 255, 255, 0.6)',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                    }}
                  >
                    Edición
                  </div>
                  <div
                    style={{
                      fontSize: '0.9rem',
                      color: '#ffffff',
                      fontWeight: 600,
                      marginTop: '2px',
                    }}
                  >
                    Temporada Oficial 2026
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                <Link to="/tienda" className="btn btn-primary btn-lg">
                  <ShoppingBag size={18} /> Comprar en Tienda
                </Link>
                <button
                  type="button"
                  className="btn btn-outline-white btn-lg"
                  onClick={() => setShowKitModal(true)}
                >
                  <ChevronRight size={18} /> Ver en Pantalla Completa
                </button>
              </div>
            </div>

            {/* Columna Derecha: Tarjeta Federal FC (animate-fade-in-left) */}
            <div className="kits-visual-col animate-fade-in-left">
              <div
                className="hero-kit-showcase"
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
              >
                {/* Glow backdrop con colores CANV */}
                <div
                  className="hero-kit-glow"
                  style={{
                    background: `radial-gradient(circle at 50% 50%, ${activeKit.accentColor}55 0%, rgba(30, 58, 138, 0.45) 50%, rgba(229, 37, 33, 0.2) 100%)`,
                  }}
                />

                {/* Tarjeta de vidrio con la imagen de la indumentaria */}
                <div className="hero-kit-card">
                  <div
                    className="hero-kit-img-frame"
                    onClick={() => setShowKitModal(true)}
                    title="Hacé clic para ampliar y ver en alta resolución"
                  >
                    <img
                      key={activeKit.id}
                      src={activeKit.image}
                      alt={`Indumentaria ${activeKit.label} C.A.N.V.`}
                      className="hero-kit-img animate-fade-in"
                    />
                    <div className="hero-kit-zoom-hint">
                      <span>Ver en detalle</span>
                      <ChevronRight size={14} />
                    </div>
                  </div>

                  {/* Badge flotante superior izquierdo: Escudo CANV */}
                  <div
                    className="hero-kit-badge-shield animate-float"
                    style={{ animationDelay: '0.5s' }}
                    title="Club Atlético Nueva Vizcaya"
                  >
                    <img src="/escudo.png" alt="Escudo C.A.N.V." />
                  </div>

                  {/* Badge flotante inferior derecho: Categoría activa */}
                  <div className="hero-kit-badge-bottom animate-float">
                    <span>{activeKit.badge}</span>
                  </div>
                </div>

                {/* Miniaturas selectoras rápidas debajo de la tarjeta */}
                <div className="hero-kit-thumbs">
                  {CANV_KITS.map((kit, idx) => (
                    <button
                      key={kit.id}
                      type="button"
                      className={`hero-kit-thumb ${idx === selectedKitIndex ? 'hero-kit-thumb--active' : ''}`}
                      onClick={() => setSelectedKitIndex(idx)}
                      title={`Ver indumentaria de ${kit.label}`}
                    >
                      <img
                        src={kit.image}
                        alt={kit.label}
                        className="hero-kit-thumb-img"
                        loading="lazy"
                      />
                      <span className="hero-kit-thumb-name">{kit.shortName}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Lightbox para ampliar la indumentaria */}
        {showKitModal && (
          <div className="kit-lightbox-overlay" onClick={() => setShowKitModal(false)}>
            <div className="kit-lightbox-dialog" onClick={(e) => e.stopPropagation()}>
              <div className="kit-lightbox-header">
                <div className="kit-lightbox-title">
                  <img
                    src="/escudo.png"
                    alt="CANV"
                    style={{ width: 24, height: 24, objectFit: 'contain' }}
                  />
                  <span>Indumentaria Oficial — {activeKit.label}</span>
                </div>
                <button
                  type="button"
                  className="kit-lightbox-close"
                  onClick={() => setShowKitModal(false)}
                  aria-label="Cerrar vista"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="kit-lightbox-body">
                <img
                  src={activeKit.imageHighRes}
                  alt={`Indumentaria ${activeKit.label}`}
                  className="kit-lightbox-img"
                />
              </div>

              <div className="kit-lightbox-footer">
                <div>
                  <div style={{ fontWeight: 800, color: '#fff', fontSize: '1rem' }}>
                    {activeKit.tag}
                  </div>
                  <div
                    style={{
                      fontSize: '0.85rem',
                      color: 'rgba(255,255,255,0.7)',
                      marginTop: '2px',
                    }}
                  >
                    {activeKit.description}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <Link
                    to="/tienda"
                    className="btn btn-primary btn-sm"
                    onClick={() => setShowKitModal(false)}
                  >
                    <ShoppingBag size={14} /> Ver Tienda
                  </Link>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowKitModal(false)}
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ======= LATEST NEWS ======= */}
      <section className="section bg-white" id="noticias">
        <div className="container">
          <div className="section-header">
            <div>
              <div className="section-label">Información</div>
              <h2 className="section-title">Últimas Noticias</h2>
            </div>
            <Link to="/noticias" className="btn btn-secondary btn-sm">
              Ver todas <ArrowRight size={14} />
            </Link>
          </div>

          <div className="news-grid stagger">
            {/* Featured news - large card */}
            <Link
              to={`/noticias/${latestNews[0]?.slug}`}
              className="news-card-featured animate-fade-in-up"
            >
              <div className="news-card-featured-img">
                <img src={latestNews[0]?.image_url} alt={latestNews[0]?.title} />
                <div className="news-card-featured-overlay" />
              </div>
              <div className="news-card-featured-body">
                <span className="badge badge-primary">{latestNews[0]?.category}</span>
                <h3 className="news-card-featured-title">{latestNews[0]?.title}</h3>
                <p className="news-card-featured-excerpt">{latestNews[0]?.excerpt}</p>
                <div className="news-card-date">
                  {formatRelativeDate(latestNews[0]?.published_at || '')}
                </div>
              </div>
            </Link>

            {/* Side news - smaller cards */}
            <div className="news-side-list">
              {latestNews.slice(1).map((article) => (
                <Link
                  key={article.id}
                  to={`/noticias/${article.slug}`}
                  className="news-card-side animate-fade-in-up"
                >
                  <div className="news-card-side-img">
                    <img src={article.image_url} alt={article.title} />
                  </div>
                  <div className="news-card-side-body">
                    <span className="badge badge-outline">{article.category}</span>
                    <h4 className="news-card-side-title">{article.title}</h4>
                    <div className="news-card-date">
                      {formatRelativeDate(article.published_at || '')}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ======= PLANTELES (FÚTBOL) ======= */}
      <section className="section disciplines-section">
        <div className="container">
          <div className="section-header">
            <div>
              <div className="section-label" style={{ color: 'rgba(255,255,255,0.6)' }}>
                <span
                  style={{
                    background: 'rgba(255,255,255,0.4)',
                    marginRight: '8px',
                    display: 'inline-block',
                    width: '24px',
                    height: '2px',
                    verticalAlign: 'middle',
                  }}
                />
                Fútbol C.A.N.V.
              </div>
              <h2 className="section-title section-title-on-dark">Nuestros Planteles</h2>
            </div>
            <Link to="/plantel" className="btn btn-outline-white btn-sm">
              Ver Todos <ArrowRight size={14} />
            </Link>
          </div>

          <div className="disciplines-grid">
            {disciplines.map((d) => {
              const catSlug = d.category
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '');
              return (
                <Link key={d.id} to={`/plantel?c=${catSlug}`} className="discipline-card">
                  <img
                    src={CATEGORY_BG[d.category] || CATEGORY_BG['Primera División']}
                    alt={d.category}
                    className="discipline-bg"
                    style={{ objectPosition: CATEGORY_POSITION[d.category] || 'center 35%' }}
                    loading="lazy"
                  />
                  <div className="discipline-overlay" />
                  <div className="discipline-content">
                    <span className="discipline-badge">C.A.N.V. FÚTBOL</span>
                    <h3 className="discipline-name">{d.category}</h3>
                    <p
                      style={{
                        color: 'rgba(255,255,255,0.85)',
                        fontSize: '0.9rem',
                        marginBottom: '6px',
                      }}
                    >
                      {d.name.includes('Femenino') || d.category.includes('Femenino')
                        ? 'Fútbol Femenino'
                        : 'Fútbol Masculino'}
                    </p>
                    {d.schedules && (
                      <p
                        style={{
                          fontSize: '0.85rem',
                          color: '#fca5a5',
                          marginTop: '4px',
                          fontWeight: 600,
                          display: 'flex',
                          gap: '6px',
                          alignItems: 'center',
                        }}
                      >
                        <Calendar size={14} /> {d.schedules}
                      </p>
                    )}
                    <span className="discipline-cta" style={{ marginTop: 'var(--space-4)' }}>
                      Ver Plantel <ArrowRight size={14} />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ======= FIXTURE / RESULTS ======= */}
      <section className="section bg-white" id="fixture">
        <div className="container">
          <div className="section-header">
            <div>
              <div className="section-label">Actividad Deportiva</div>
              <h2 className="section-title">Partidos & Resultados</h2>
            </div>
            <Link to="/fixture" className="btn btn-secondary btn-sm">
              Fixture completo <ArrowRight size={14} />
            </Link>
          </div>

          <div className="fixture-two-col">
            {/* Upcoming */}
            <div>
              <h3 className="fixture-col-title">
                <Calendar size={16} /> Próximos Partidos
              </h3>
              <div className="match-list">
                {upcomingMatches.length > 0 ? (
                  upcomingMatches.map((match) => (
                    <div key={match.id} className="match-item">
                      <div className="match-discipline-badge">
                        {match.disciplina?.category || match.disciplina?.name || 'Fútbol'}
                      </div>
                      <div className="match-teams">
                        <div className="match-team-home">
                          <img
                            src="/escudo.png"
                            alt="CANV"
                            className="match-team-logo"
                            loading="lazy"
                          />
                          <span>C.A.N.V.</span>
                        </div>
                        <div className="match-center">
                          <div className="match-vs-box">
                            <div className="match-score-pending">VS</div>
                            <div className="match-date-small">
                              {formatMatchDate(match.match_date)}
                            </div>
                          </div>
                        </div>
                        <div className="match-team-away">
                          <span>{match.opponent_name}</span>
                          {match.opponent_logo_url ? (
                            <img
                              src={match.opponent_logo_url}
                              alt={match.opponent_name}
                              className="match-team-logo"
                              style={{ width: 32, height: 32, objectFit: 'contain', borderRadius: '50%', background: '#fff' }}
                            />
                          ) : (
                            <div className="match-team-placeholder-logo">
                              {match.opponent_name.charAt(0)}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="match-meta">
                        <span className={`match-location-tag ${match.location}`}>
                          {match.location === 'local' ? 'Local' : 'Visitante'}
                        </span>
                        {match.venue_name && (
                          <span className="match-venue">{match.venue_name}</span>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div
                    className="empty-state"
                    style={{ padding: 'var(--space-12) var(--space-4)' }}
                  >
                    <div
                      className="empty-state-icon"
                      style={{ display: 'flex', justifyContent: 'center' }}
                    >
                      <Calendar size={36} />
                    </div>
                    <p className="empty-state-title" style={{ fontSize: 'var(--text-base)' }}>
                      Fixture a confirmar
                    </p>
                    <p className="empty-state-text" style={{ fontSize: 'var(--text-sm)' }}>
                      Los próximos encuentros se publicarán a la brevedad.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Recent Results */}
            <div>
              <h3 className="fixture-col-title">
                <Trophy size={16} /> Últimos Resultados
              </h3>
              <div className="match-list">
                {recentResults.length > 0 ? (
                  recentResults.map((match) => {
                    const [goalsHome, goalsAway] = match.result.split('-').map(Number);
                    const resultClass =
                      goalsHome > goalsAway ? 'win' : goalsHome < goalsAway ? 'loss' : 'draw';
                    return (
                      <div key={match.id} className="match-item">
                        <div className="match-discipline-badge">
                          {match.disciplina?.category || match.disciplina?.name || 'Fútbol'}
                        </div>
                        <div className="match-teams">
                          <div className="match-team-home">
                            <img src="/escudo.png" alt="CANV" className="match-team-logo" />
                            <span>C.A.N.V.</span>
                          </div>
                          <div className="match-center">
                            <div className={`match-result-box result-${resultClass}`}>
                              {match.result}
                            </div>
                            <div className="match-date-small">
                              {formatMatchDate(match.match_date)}
                            </div>
                          </div>
                          <div className="match-team-away">
                            <span>{match.opponent_name}</span>
                            {match.opponent_logo_url ? (
                              <img
                                src={match.opponent_logo_url}
                                alt={match.opponent_name}
                                className="match-team-logo"
                                style={{ width: 32, height: 32, objectFit: 'contain', borderRadius: '50%', background: '#fff' }}
                              />
                            ) : (
                              <div className="match-team-placeholder-logo">
                                {match.opponent_name.charAt(0)}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div
                    className="empty-state"
                    style={{ padding: 'var(--space-12) var(--space-4)' }}
                  >
                    <div
                      className="empty-state-icon"
                      style={{ display: 'flex', justifyContent: 'center' }}
                    >
                      <Trophy size={36} />
                    </div>
                    <p className="empty-state-title" style={{ fontSize: 'var(--text-base)' }}>
                      Aún no hay resultados
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ======= MEMBERSHIP CTA ======= */}
      <section className="membership-cta-section">
        <div className="membership-cta-bg">
          <img
            src="/images/club/primera-2.jpg"
            alt="Plantel C.A.N.V."
            style={{ objectPosition: 'center 28%' }}
          />
          <div className="membership-cta-overlay" />
        </div>
        <div className="container membership-cta-content">
          <div className="membership-cta-card">
            <div className="section-label" style={{ fontSize: '0.7rem' }}>
              Familia Rojinegra
            </div>
            <h2 className="membership-cta-title">Hacete Socio del C.A.N.V.</h2>
            <p className="membership-cta-text">
              Formá parte de la historia. Accedé a beneficios exclusivos, carnet digital, descuentos
              en la tienda y mucho más.
            </p>
            <div className="membership-benefits">
              {[
                'Carnet digital oficial',
                'Descuentos en tienda oficial',
                'Acceso a eventos del club',
                'Apoyo directo a la institución',
              ].map((b) => (
                <span
                  key={b}
                  className="membership-benefit"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Check size={15} /> {b}
                </span>
              ))}
            </div>
            <div className="hero-actions" style={{ justifyContent: 'flex-start' }}>
              <Link to="/asociarse" className="btn btn-white btn-lg">
                <Star size={18} /> Asociarme Ahora
              </Link>
              <Link to="/mi-cuenta" className="btn btn-outline-white btn-lg">
                <Users size={18} /> Ya soy socio
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ======= PALMARES TROPHY SHOWCASE ======= */}
      <section className="section bg-white">
        <div className="container">
          <div className="section-header">
            <div>
              <div className="section-label">Historia</div>
              <h2 className="section-title">Nuestros Títulos</h2>
            </div>
            <Link to="/palmares" className="btn btn-secondary btn-sm">
              Ver todo <ArrowRight size={14} />
            </Link>
          </div>

          <div className="palmares-showcase">
            {palmares.map((trophy) => (
              <div key={trophy.id} className="trophy-card animate-fade-in-up">
                <div
                  className="trophy-icon"
                  style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}
                >
                  <Trophy size={28} />
                </div>
                <div className="trophy-year">{trophy.year}</div>
                <h4 className="trophy-title">{trophy.title}</h4>
                <p className="trophy-competition">{trophy.competition}</p>
                {trophy.discipline && (
                  <span className="badge badge-outline">{trophy.discipline.name}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ======= SPONSORS ======= */}
      {activeSponsors.length > 0 && (
        <section className="sponsors-section">
          <div className="container">
            <div className="sponsors-header">
              <div
                className="section-label"
                style={{ color: 'var(--color-text-muted)', justifyContent: 'center' }}
              >
                <span style={{ background: 'var(--color-text-muted)' }} />
                Nuestros Sponsors
              </div>
            </div>
            <div className="sponsors-track-wrapper">
              <div className="sponsors-track">
                {(activeSponsors.length < 5
                  ? [...activeSponsors, ...activeSponsors, ...activeSponsors, ...activeSponsors]
                  : [...activeSponsors, ...activeSponsors]
                ).map((sponsor, i) => (
                  <a
                    key={`${sponsor.id}-${i}`}
                    href={sponsor.website_url || '#'}
                    target={sponsor.website_url ? '_blank' : undefined}
                    rel={sponsor.website_url ? 'noopener noreferrer' : undefined}
                    className="sponsor-item"
                    title={sponsor.name}
                  >
                    <img src={sponsor.logo_url} alt={sponsor.name} loading="lazy" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
