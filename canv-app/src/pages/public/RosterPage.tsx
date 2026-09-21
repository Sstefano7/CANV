import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { logAdminError } from '../../lib/adminUtils';
import type { Discipline } from '../../types';
import './RosterPage.css';

interface PlayerRow {
  id: string;
  full_name: string;
  position: string;
  shirt_number?: number;
  photo_url?: string;
  disciplina_id: string;
  is_archived: boolean;
  disciplinas?: { name: string; category: string; positions?: string[] };
}

interface StaffRow {
  id: string;
  full_name: string;
  role: string;
  photo_url?: string;
  disciplina_id: string;
  is_archived: boolean;
  disciplinas?: { name: string; category: string };
}

const ICONS: Record<string, string> = {
  Fútbol: '⚽',
  Básquet: '🏀',
  Vóley: '🏐',
  Handball: '🤾‍♂️',
  Patín: '⛸️',
  'Hockey sobre césped': '🏑',
};

function normalizeSlug(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function resolveFromParam(items: string[], param: string | null): string {
  if (param) {
    const match = items.find((n) => normalizeSlug(n) === param.toLowerCase());
    if (match) return match;
  }
  return items[0] || '';
}

export default function RosterPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const dParam = searchParams.get('d');
  const cParam = searchParams.get('c');

  const [disciplines, setDisciplines] = useState<Discipline[]>([]);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string>('');
  const [activeDiscName, setActiveDiscName] = useState('');
  const [activeCategory, setActiveCategory] = useState('');

  useEffect(() => {
    let cancelled = false;
    const fetchAll = async () => {
      const [{ data: discs, error: discsError }, { data: jugs, error: jugsError }, { data: staffData, error: staffError }] = await Promise.all([
        supabase.from('disciplinas').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('jugadores').select('*, disciplinas(name, category, positions)').eq('is_archived', false),
        supabase.from('cuerpo_tecnico').select('*, disciplinas(name, category)').eq('is_archived', false),
      ]);
      if (cancelled) return;
      logAdminError('cargar disciplinas', discsError);
      logAdminError('cargar jugadores', jugsError);
      logAdminError('cargar cuerpo técnico', staffError);
      if (discsError || jugsError || staffError) {
        setFetchError('Error al cargar datos. Verificá la conexión.');
      }
      if (discs) setDisciplines(discs as Discipline[]);
      if (jugs) setPlayers(jugs as PlayerRow[]);
      if (staffData) setStaff(staffData as StaffRow[]);
      setLoading(false);
    };
    fetchAll();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (disciplines.length === 0) return;
    const names = Array.from(new Set(disciplines.map((d) => d.name)));
    const resolvedName = resolveFromParam(names, dParam);
    setActiveDiscName(resolvedName);
    const cats = disciplines.filter((d) => d.name === resolvedName).map((d) => d.category);
    setActiveCategory(resolveFromParam(cats, cParam));
  }, [disciplines, dParam, cParam]);

  const mainTabs = useMemo(
    () => Array.from(new Set(disciplines.map((d) => d.name))),
    [disciplines],
  );

  const subTabs = useMemo(
    () => disciplines.filter((d) => d.name === activeDiscName).map((d) => d.category),
    [disciplines, activeDiscName],
  );

  const selectedDisc = useMemo(
    () => disciplines.find((d) => d.name === activeDiscName && d.category === activeCategory),
    [disciplines, activeDiscName, activeCategory],
  );
  const selectedDiscId = selectedDisc?.id;

  const filtered = players.filter((p) => {
    if (p.disciplina_id === selectedDiscId) return true;
    if (!selectedDiscId && p.disciplinas?.name === activeDiscName) return true;
    return false;
  });
  const staffFiltered = staff.filter((s) => {
    if (s.disciplina_id === selectedDiscId) return true;
    if (!selectedDiscId && s.disciplinas?.name === activeDiscName) return true;
    return false;
  });

  const positions = selectedDisc?.positions ?? [];

  const groupedByPosition: Record<string, PlayerRow[]> = {};
  for (const pos of positions) {
    groupedByPosition[pos] = filtered.filter((p) => p.position === pos);
  }
  const ungrouped = filtered.filter((p) => !positions.includes(p.position));

  const handleMainTab = (name: string) => {
    const cats = disciplines.filter((d) => d.name === name).map((d) => d.category);
    const firstCat = cats[0] || '';
    setActiveDiscName(name);
    setActiveCategory(firstCat);
    setSearchParams({ d: normalizeSlug(name), c: normalizeSlug(firstCat) });
  };

  const handleSubTab = (cat: string) => {
    setActiveCategory(cat);
    setSearchParams({ d: normalizeSlug(activeDiscName), c: normalizeSlug(cat) });
  };

  if (fetchError) {
    return (
      <div className="container" style={{ padding: 'var(--space-4)', marginTop: 'var(--space-4)' }}>
        <div style={{ background: '#fef2f2', color: '#dc2626', padding: 'var(--space-3)', borderRadius: 'var(--radius-md)' }}>{fetchError}</div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container" style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div>
      <div className="page-header-banner">
        <img src="https://images.unsplash.com/photo-1568602471122-7832951cc4c5?w=1400&q=80" alt="Plantel" className="page-header-bg" style={{ objectPosition: 'center 25%' }} />
        <div className="page-header-overlay" />
        <div className="container page-header-content">
          <div className="section-label" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <span style={{ background: 'rgba(255,255,255,0.4)' }} /> Club
          </div>
          <h1 className="page-header-title">Plantel</h1>
          <p className="page-header-subtitle">Los jugadores que defienden los colores del C.A.N.V.</p>
        </div>
      </div>

      <div className="section bg-white">
        <div className="container">
          {/* Main tabs */}
          <div className="tabs">
            {mainTabs.map((name) => (
              <button
                key={name}
                className={`tab ${activeDiscName === name ? 'active' : ''}`}
                onClick={() => handleMainTab(name)}
              >
                {ICONS[name] || '🏅'} {name}
              </button>
            ))}
          </div>

          {/* Sub-tabs by category */}
          {subTabs.length > 1 && (
            <div className="subtabs" style={{ marginTop: 'var(--space-4)', marginBottom: 'var(--space-8)' }}>
              {subTabs.map((cat) => (
                <button
                  key={cat}
                  className={`tab tab--sm ${activeCategory === cat ? 'active' : ''}`}
                  onClick={() => handleSubTab(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {selectedDisc && (
            <div style={{ marginBottom: 'var(--space-6)', color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>
              {selectedDisc.name}{selectedDisc.category ? ` — ${selectedDisc.category}` : ''}
            </div>
          )}

          {positions.map((pos) => {
            const posPlayers = groupedByPosition[pos] || [];
            if (posPlayers.length === 0) return null;
            return (
              <div key={pos} className="roster-position-section">
                <h3 className="roster-position-title">{pos}s</h3>
                <div className="roster-grid">
                  {posPlayers.map((player) => (
                    <PlayerCard key={player.id} player={player} />
                  ))}
                </div>
              </div>
            );
          })}

          {ungrouped.length > 0 && (
            <div className="roster-position-section">
              <h3 className="roster-position-title">Jugadores</h3>
              <div className="roster-grid">
                {ungrouped.map((player) => (
                  <PlayerCard key={player.id} player={player} />
                ))}
              </div>
            </div>
          )}

          {filtered.length === 0 && staffFiltered.length === 0 && (
            <div className="empty-state">
              <div className="empty-state-icon">👕</div>
              <p className="empty-state-title">No hay miembros registrados</p>
              <p className="empty-state-text">El plantel de esta disciplina se está conformando.</p>
            </div>
          )}

          {staffFiltered.length > 0 && (
            <div className="roster-position-section" style={{ marginTop: 'var(--space-12)' }}>
              <div className="section-label" style={{ marginBottom: 'var(--space-2)' }}>Staff</div>
              <h3 className="roster-position-title" style={{ fontSize: '1.75rem' }}>Cuerpo Técnico</h3>
              <div className="roster-grid">
                {staffFiltered.map((s) => (
                  <StaffCard key={s.id} staff={s} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PlayerCard({ player }: { player: PlayerRow }) {
  return (
    <div className="player-card">
      <div className="player-card-inner">
        <div className="player-card-img-wrap">
          {player.photo_url ? (
            <img src={player.photo_url} alt={player.full_name} className="player-card-img" />
          ) : (
            <div className="player-card-img-placeholder">{player.full_name.charAt(0)}</div>
          )}
          {player.shirt_number && <div className="player-card-number">#{player.shirt_number}</div>}
          <div className="player-card-overlay">
            <div className="player-card-overlay-content">
              <p className="player-overlay-position">{player.position}</p>
              <p className="player-overlay-discipline">
                {player.disciplinas?.name}{player.disciplinas?.category && player.disciplinas.category !== 'General' ? ` — ${player.disciplinas.category}` : ''}
              </p>
            </div>
          </div>
        </div>
        <div className="player-card-info">
          <h4 className="player-card-name">{player.full_name}</h4>
          <p className="player-card-position">{player.position}</p>
        </div>
      </div>
    </div>
  );
}

function StaffCard({ staff }: { staff: StaffRow }) {
  return (
    <div className="player-card">
      <div className="player-card-inner">
        <div className="player-card-img-wrap">
          {staff.photo_url ? (
            <img src={staff.photo_url} alt={staff.full_name} className="player-card-img" />
          ) : (
            <div className="player-card-img-placeholder">{staff.full_name.charAt(0)}</div>
          )}
          <div className="player-card-overlay">
            <div className="player-card-overlay-content">
              <p className="player-overlay-position">{staff.role}</p>
              <p className="player-overlay-discipline">
                {staff.disciplinas?.name}{staff.disciplinas?.category && staff.disciplinas.category !== 'General' ? ` — ${staff.disciplinas.category}` : ''}
              </p>
            </div>
          </div>
        </div>
        <div className="player-card-info">
          <h4 className="player-card-name" style={{ color: 'var(--color-primary)' }}>{staff.full_name}</h4>
          <p className="player-card-position" style={{ fontWeight: 600 }}>{staff.role}</p>
        </div>
      </div>
    </div>
  );
}
