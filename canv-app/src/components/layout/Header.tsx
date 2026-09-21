import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X, ChevronDown, LogIn, Star, User, Settings, Sun, Moon } from '../../icons';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { formatRibbonMatch } from '../../utils/dateUtils';
import type { Discipline, Match } from '../../types';
import './Header.css';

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

const HEADER_ICONS: Record<string, string> = {
  Fútbol: '⚽',
  Vóley: '🏐',
  Handball: '🤾‍♂️',
  Básquet: '🏀',
  Patín: '⛸️',
  'Hockey sobre césped': '🏑',
};

export default function Header() {
  const location = useLocation();

  return <HeaderInner key={location.pathname} />;
}

function useDisciplines() {
  const [disciplines, setDisciplines] = useState<Discipline[]>([]);
  useEffect(() => {
    supabase
      .from('disciplinas')
      .select('*')
      .eq('is_active', true)
      .order('sort_order')
      .then(({ data }) => {
        if (data) setDisciplines(data as Discipline[]);
      });
  }, []);
  return disciplines;
}

function useNextMatch() {
  const [match, setMatch] = useState<Match | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    supabase
      .from('partidos')
      .select('*, disciplina:disciplinas(name, category)')
      .eq('is_published', true)
      .gte('match_date', new Date().toISOString())
      .order('match_date', { ascending: true })
      .limit(1)
      .then(({ data }) => {
        if (!active) return;
        setMatch((data?.[0] as Match) ?? null);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return { match, loading };
}

function buildNavItems(disciplines: Discipline[]): NavItem[] {
  const grouped = new Map<string, { label: string; href: string }[]>();
  for (const d of disciplines) {
    const slug = d.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const catSlug = d.category.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const key = d.name;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push({ label: d.category, href: `/plantel?d=${slug}&c=${catSlug}` });
  }

  const deportesChildren: NavItem['children'] = [];
  for (const [name, cats] of grouped) {
    const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const icon = <span style={{ fontSize: '1.2em' }}>{HEADER_ICONS[name] || '🏅'}</span>;
    if (cats.length === 1) {
      deportesChildren.push({
        label: `Plantel ${name}`,
        href: `/plantel?d=${slug}`,
        icon,
      });
    } else {
      deportesChildren.push({
        label: name,
        icon,
        children: cats.map((c) => ({
          label: c.label,
          href: c.href,
        })),
      });
    }
  }
  deportesChildren.push({
    label: 'Fixture / Resultados',
    href: '/fixture',
    icon: <span style={{ fontSize: '1.2em' }}>📅</span>,
  });

  return [
    { label: 'Noticias', href: '/noticias' },
    { label: 'Deportes', children: deportesChildren },
    {
      label: 'Club',
      children: [
        { label: 'Historia', href: '/historia', icon: <span>📜</span> },
        { label: 'Logros y Títulos', href: '/logros', icon: <span>🏆</span> },
        { label: 'Galería', href: '/galeria', icon: <span>📸</span> },
        { label: 'Sponsors', href: '/sponsors', icon: <span>🤝</span> },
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
                🟢⚪ <strong>PRÓXIMOS PARTIDOS</strong> — {nextMatchLabel}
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
              <img src="/escudo.jpg" alt="Escudo C.A.N.V." className="nav-logo-img" />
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
                                <span style={{ float: 'right', marginLeft: 'var(--space-2)' }}>▶</span>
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
                                        {sub.icon && <span className="dropdown-icon">{sub.icon}</span>}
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
                            )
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
              className="btn btn-ghost btn-sm"
              aria-label={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
              title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
              style={{ padding: '0 var(--space-2)' }}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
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
                    className="btn btn-outline btn-sm"
                    style={{ padding: '0 var(--space-3)' }}
                  >
                    <LogIn size={14} /> Salir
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

            {/* Mobile Hamburger */}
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
                    onClick={signOut}
                    className="btn btn-outline btn-lg"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <LogIn size={16} /> Cerrar Sesión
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
                            <ChevronDown size={14} className={subOpen === child.label ? 'rotated' : ''} />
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
                        <Link to={child.href ?? '#'} className="mobile-nav-link" style={{ paddingLeft: 'var(--space-4)' }}>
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
