import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  ChevronDown,
  LogIn,
  LogOut,
  Star,
  User,
  Settings,
  Sun,
  Moon,
  Users,
  Calendar,
  Trophy,
  Target,
  Image,
  FileText,
  Users2,
} from '../../icons';
import { db } from '../../lib/db';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { formatRibbonMatch } from '../../utils/dateUtils';
import type { Discipline, Match } from '../../types';
import './Header.css';

import { mockDisciplines, mockMatches } from '../../data/mockData';

interface NavItem {
  label: string;
  href?: string;
  children?: {
    label: string;
    href?: string;
    icon?: React.ReactNode;
    children?: { label: string; href: string; icon?: React.ReactNode }[];
  }[];
}

export default function Header() {
  return <HeaderInner />;
}

function useDisciplines() {
  const [disciplines, setDisciplines] = useState<Discipline[]>(mockDisciplines);
  useEffect(() => {
    const fetchDisciplines = async () => {
      try {
        const { data } = await db
          .from('disciplinas')
          .select('*')
          .eq('is_active', true)
          .order('sort_order');
        if (data && data.length > 0) setDisciplines(data as Discipline[]);
      } catch {
        setDisciplines(mockDisciplines);
      }
    };
    fetchDisciplines();
  }, []);
  return disciplines;
}

function useNextMatch() {
  const [match, setMatch] = useState<Match | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchNextMatch = async () => {
      try {
        const now = new Date().toISOString();
        const { data } = await db
          .from('partidos')
          .select('*')
          .eq('is_published', true)
          .gte('match_date', now)
          .order('match_date', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (data) {
          setMatch(data as Match);
        } else {
          const fallback = mockMatches.find((m) => m.result === 'Pendiente') || mockMatches[0];
          setMatch(fallback || null);
        }
      } catch {
        const fallback = mockMatches.find((m) => m.result === 'Pendiente') || mockMatches[0];
        setMatch(fallback || null);
      } finally {
        setLoading(false);
      }
    };

    fetchNextMatch();
  }, []);

  return { match, loading };
}

function buildNavItems(disciplines: Discipline[]): NavItem[] {
  const futbolCategories = disciplines.filter(
    (d) => d.name.toLowerCase().includes('fútbol') || d.name.toLowerCase().includes('futbol'),
  );
  const cats =
    futbolCategories.length > 0
      ? futbolCategories
      : disciplines.length > 0
        ? disciplines
        : mockDisciplines;

  const seenSlugs = new Set<string>();
  const futbolChildren: NavItem['children'] = [];
  for (const d of cats) {
    const catSlug = d.category
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const href = `/plantel?c=${catSlug}`;
    if (!seenSlugs.has(href)) {
      seenSlugs.add(href);
      futbolChildren.push({
        label: d.category,
        href,
        icon: <Users size={16} />,
      });
    }
  }

  futbolChildren.push({
    label: 'Fixture / Resultados',
    href: '/fixture',
    icon: <Calendar size={16} />,
  });

  futbolChildren.push({
    label: 'Tabla de Posiciones',
    href: '/fixture?view=posiciones',
    icon: <Trophy size={16} />,
  });

  futbolChildren.push({
    label: 'Goleadores del Torneo',
    href: '/fixture?view=goleadores',
    icon: <Target size={16} />,
  });

  return [
    { label: 'Noticias', href: '/noticias' },
    { label: 'Fútbol', children: futbolChildren },
    {
      label: 'Club',
      children: [
        { label: 'Historia', href: '/historia', icon: <FileText size={16} /> },
        { label: 'Logros y Títulos', href: '/logros', icon: <Trophy size={16} /> },
        { label: 'Galería', href: '/galeria', icon: <Image size={16} /> },
        { label: 'Sponsors', href: '/sponsors', icon: <Users2 size={16} /> },
      ],
    },
    { label: 'Tienda', href: '/tienda' },
    { label: 'Asociarse', href: '/asociarse' },
  ];
}

function HeaderInner() {
  const disciplines = useDisciplines();
  const navItems = buildNavItems(disciplines);
  const { user, isAdmin, profile, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { match: nextMatch, loading: loadingNextMatch } = useNextMatch();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [hoveredSub, setHoveredSub] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
    setOpenDropdown(null);
    setHoveredSub(null);
  }, [location.pathname]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (loadingNextMatch) return;
    document.body.classList.toggle('no-ribbon', !nextMatch);
    return () => document.body.classList.remove('no-ribbon');
  }, [nextMatch, loadingNextMatch]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const nextMatchLabel =
    !loadingNextMatch && nextMatch
      ? (() => {
          const f = formatRibbonMatch(nextMatch.match_date);
          const discipline = nextMatch.disciplina?.name ?? '';
          const where = nextMatch.location === 'local' ? 'LOCAL' : 'VISITANTE';
          return `${f.weekday} ${f.dayMonth} · ${discipline} vs ${nextMatch.opponent_name} · ${f.time}hs (${where})`;
        })()
      : null;

  return (
    <header className={`site-header ${scrolled ? 'site-header--scrolled' : ''}`}>
      {/* Top Ribbon */}
      {nextMatchLabel && (
        <div className="header-ribbon">
          <div className="container">
            <div className="ribbon-inner">
              <span className="ribbon-text">
                <span className="ribbon-badge">PRÓXIMO PARTIDO</span>
                {nextMatchLabel}
              </span>
              <div className="ribbon-actions">
                <Link to="/fixture" className="ribbon-link">
                  Ver fixture completo →
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Navbar */}
      <nav className="header-nav" ref={dropdownRef}>
        <div className="container">
          <div className="nav-inner">
            {/* Logo */}
            <Link to="/" className="nav-logo" aria-label="Club Atlético Nueva Vizcaya - Inicio">
              <img src="/escudo.png" alt="Escudo C.A.N.V." className="nav-logo-img" />
              <div className="nav-logo-text">
                <span className="nav-logo-name">C.A.N.V.</span>
                <span className="nav-logo-sub">Club Atlético Nueva Vizcaya</span>
              </div>
            </Link>

            {/* Desktop Nav */}
            <ul className="nav-menu">
              {navItems.map((item) => (
                <li key={item.label} className="nav-item">
                  {item.children ? (
                    <>
                      <button
                        className={`nav-link nav-link--dropdown ${openDropdown === item.label ? 'active' : ''}`}
                        onClick={() =>
                          setOpenDropdown(openDropdown === item.label ? null : item.label)
                        }
                        aria-expanded={openDropdown === item.label}
                      >
                        {item.label}
                        <ChevronDown
                          size={14}
                          className={`nav-chevron ${openDropdown === item.label ? 'rotated' : ''}`}
                        />
                      </button>
                      {openDropdown === item.label && (
                        <div className="nav-dropdown">
                          {item.children.map((child) =>
                            child.children ? (
                              <div
                                key={child.label}
                                className="dropdown-item dropdown-item--has-sub"
                                style={{ position: 'relative' }}
                                onMouseEnter={() => setHoveredSub(child.label)}
                                onMouseLeave={() => setHoveredSub(null)}
                              >
                                {child.icon && <span className="dropdown-icon">{child.icon}</span>}
                                {child.label}
                                <span style={{ float: 'right', marginLeft: 'var(--space-2)' }}>
                                  ▶
                                </span>
                                {hoveredSub === child.label && (
                                  <div
                                    className="nav-subdropdown"
                                    style={{
                                      position: 'absolute',
                                      left: '100%',
                                      top: 0,
                                      background: 'var(--color-white)',
                                      borderRadius: 'var(--radius-lg)',
                                      boxShadow: 'var(--shadow-lg)',
                                      minWidth: '180px',
                                      padding: 'var(--space-1)',
                                      zIndex: 100,
                                    }}
                                  >
                                    {child.children.map((sub) => (
                                      <Link key={sub.href} to={sub.href} className="dropdown-item">
                                        {sub.icon && (
                                          <span className="dropdown-icon">{sub.icon}</span>
                                        )}
                                        {sub.label}
                                      </Link>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <Link key={child.href!} to={child.href!} className="dropdown-item">
                                {child.icon && <span className="dropdown-icon">{child.icon}</span>}
                                {child.label}
                              </Link>
                            ),
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    <NavLink
                      to={item.href!}
                      className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`}
                    >
                      {item.label}
                    </NavLink>
                  )}
                </li>
              ))}
            </ul>

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="nav-theme-toggle"
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            >
              {theme === 'dark' ? (
                <Sun size={18} className="theme-sun-icon" />
              ) : (
                <Moon size={18} className="theme-moon-icon" />
              )}
            </button>

            {/* CTA Buttons — dinámico según estado de sesión */}
            <div className="nav-actions">
              {user ? (
                <>
                  {isAdmin && (
                    <Link to="/admin" className="btn btn-primary btn-sm">
                      <Settings size={14} /> Panel Admin
                    </Link>
                  )}
                  <Link to="/mi-cuenta" className="btn btn-ghost btn-sm nav-btn-login">
                    <User size={15} />
                    {profile?.full_name?.split(' ')[0] ?? 'Mi Cuenta'}
                  </Link>
                  <button
                    onClick={signOut}
                    className="btn btn-outline-white btn-sm nav-btn-logout"
                    style={{ padding: '0 var(--space-3)' }}
                    title="Cerrar sesión"
                  >
                    <LogOut size={14} /> Salir
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn btn-ghost btn-sm nav-btn-login">
                    <LogIn size={15} /> Ingresar
                  </Link>
                  <Link to="/asociarse" className="btn btn-primary btn-sm">
                    <Star size={14} /> Hacete Socio
                  </Link>
                </>
              )}
            </div>

            {/* Mobile Triggers */}
            <div className="nav-mobile-triggers">
              <button
                onClick={toggleTheme}
                className="nav-theme-toggle nav-theme-toggle--mobile"
                aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
              >
                {theme === 'dark' ? (
                  <Sun size={18} className="theme-sun-icon" />
                ) : (
                  <Moon size={18} className="theme-moon-icon" />
                )}
              </button>
              <button
                className="nav-hamburger"
                onClick={() => setMobileOpen(!mobileOpen)}
                aria-label="Menú"
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X size={24} /> : <Menu size={24} />}
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="mobile-menu">
          <div className="mobile-menu-inner">
            <MobileNav items={navItems} />
            <div className="mobile-cta">
              {user ? (
                <>
                  {isAdmin && (
                    <Link
                      to="/admin"
                      className="btn btn-primary btn-lg"
                      style={{ width: '100%', justifyContent: 'center' }}
                    >
                      <Settings size={16} /> Panel Admin
                    </Link>
                  )}
                  <Link
                    to="/mi-cuenta"
                    className="btn btn-secondary btn-lg"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <User size={16} /> Mi Cuenta
                  </Link>
                  <button
                    onClick={() => {
                      setMobileOpen(false);
                      signOut();
                    }}
                    className="btn btn-outline-white btn-lg"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <LogOut size={16} /> Cerrar Sesión
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="btn btn-secondary btn-lg"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <LogIn size={16} /> Ingresar
                  </Link>
                  <Link
                    to="/asociarse"
                    className="btn btn-primary btn-lg"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <Star size={16} /> Hacete Socio
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

function MobileNav({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [subOpen, setSubOpen] = useState<string | null>(null);
  return (
    <ul className="mobile-nav">
      {items.map((item) => (
        <li key={item.label} className="mobile-nav-item">
          {item.children ? (
            <>
              <button
                className="mobile-nav-link mobile-nav-link--parent"
                onClick={() => setOpen(open === item.label ? null : item.label)}
              >
                {item.label}
                <ChevronDown size={16} className={open === item.label ? 'rotated' : ''} />
              </button>
              {open === item.label && (
                <ul className="mobile-nav-sub">
                  {item.children.map((child) => (
                    <li key={child.label}>
                      {child.children ? (
                        <>
                          <button
                            className="mobile-nav-link"
                            style={{ paddingLeft: 'var(--space-4)' }}
                            onClick={() => setSubOpen(subOpen === child.label ? null : child.label)}
                          >
                            {child.icon} {child.label}
                            <ChevronDown
                              size={14}
                              className={subOpen === child.label ? 'rotated' : ''}
                            />
                          </button>
                          {subOpen === child.label && (
                            <ul style={{ paddingLeft: 'var(--space-6)' }}>
                              {child.children.map((sub) => (
                                <li key={sub.href}>
                                  <Link to={sub.href} className="mobile-nav-link">
                                    {sub.label}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          )}
                        </>
                      ) : (
                        <Link
                          to={child.href ?? '#'}
                          className="mobile-nav-link"
                          style={{ paddingLeft: 'var(--space-4)' }}
                        >
                          {child.icon} {child.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <Link to={item.href!} className="mobile-nav-link">
              {item.label}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
