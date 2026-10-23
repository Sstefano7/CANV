import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { db } from '../../lib/db';
import { Calendar, Users } from '../../icons';
import {
  fifaAttributesForPosition,
  fifaOverall,
  hasCompleteFifaStats,
  type PlayerFifaStats,
} from '../../lib/playerFifaCard';
import type { Discipline } from '../../types';
import './RosterPage.css';

interface PlayerRow {
  id: string;
  full_name: string;
  position: string;
  shirt_number?: number;
  photo_url?: string;
  celebration_photo_url?: string;
  fifa_stats?: PlayerFifaStats | null;
  is_captain?: boolean;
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

const CATEGORY_PHOTO: Record<string, string> = {
  'Primera División': '/images/club/primera.jpg',
  'Reserva (Sub 25)': '/images/club/reserva-3.jpg',
  'Reserva Sub-25': '/images/club/reserva-3.jpg',
  'Primera División Femenino': '/images/club/femenino.jpg',
  'Pre-Veteranos': '/images/club/primera-2.jpg',
};

function normalizeSlug(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function resolveCategoryFromParam(categories: string[], param: string | null): string {
  if (param) {
    const cleanParam = normalizeSlug(param);
    const match = categories.find((c) => normalizeSlug(c) === cleanParam);
    if (match) return match;
  }
  return categories[0] || 'Primera División';
}

export default function RosterPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const cParam = searchParams.get('c');

  const [disciplines, setDisciplines] = useState<Discipline[]>([]);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [categoryPhotos, setCategoryPhotos] = useState<Record<string, string>>(CATEGORY_PHOTO);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const fetchAll = async () => {
      try {
        const [{ data: discs }, { data: jugs }, { data: staffData }, { data: photosData }] =
          await Promise.all([
            db.from('disciplinas').select('*').eq('is_active', true).order('sort_order'),
            db
              .from('jugadores')
              .select('*, disciplinas(name, category, positions)')
              .eq('is_archived', false),
            db
              .from('cuerpo_tecnico')
              .select('*, disciplinas(name, category)')
              .eq('is_archived', false),
            db
              .from('system_settings')
              .select('value')
              .eq('key', 'plantel_category_photos')
              .maybeSingle(),
          ]);
        if (cancelled) return;
        setDisciplines((discs ?? []) as Discipline[]);
        setPlayers((jugs ?? []) as PlayerRow[]);
        setStaff((staffData ?? []) as StaffRow[]);
        if (photosData?.value && typeof photosData.value === 'object') {
          setCategoryPhotos((prev) => ({
            ...prev,
            ...(photosData.value as Record<string, string>),
          }));
        }
      } catch {
        // Se muestran los estados vacíos de la página, nunca datos de ejemplo.
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchAll();
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(disciplines.map((d) => d.category))),
    [disciplines],
  );
  const activeCategory = resolveCategoryFromParam(categories, cParam);

  const selectedDisc = useMemo(
    () => disciplines.find((d) => d.category === activeCategory) || disciplines[0],
    [disciplines, activeCategory],
  );
  const selectedDiscId = selectedDisc?.id;

  const filtered = players.filter((p) => {
    if (
      selectedDiscId &&
      (p.disciplina_id === selectedDiscId ||
        (p as unknown as { discipline_id?: string }).discipline_id === selectedDiscId)
    ) {
      return true;
    }
    const cat =
      p.disciplinas?.category ||
      (p as unknown as { discipline?: { category: string } }).discipline?.category;
    if (cat && (cat === activeCategory || normalizeSlug(cat) === normalizeSlug(activeCategory))) {
      return true;
    }
    return false;
  });

  const staffFiltered = staff.filter((s) => {
    if (
      selectedDiscId &&
      (s.disciplina_id === selectedDiscId ||
        (s as unknown as { discipline_id?: string }).discipline_id === selectedDiscId)
    ) {
      return true;
    }
    const cat =
      s.disciplinas?.category ||
      (s as unknown as { discipline?: { category: string } }).discipline?.category;
    if (cat && (cat === activeCategory || normalizeSlug(cat) === normalizeSlug(activeCategory))) {
      return true;
    }
    return false;
  });

  const positions = selectedDisc?.positions ?? [
    'Arquero',
    'Arquera',
    'Defensor',
    'Defensora',
    'Mediocampista',
    'Delantero',
    'Delantera',
  ];

  const groupedByPosition: Record<string, PlayerRow[]> = {};
  for (const pos of positions) {
    const list = filtered.filter((p) => p.position === pos);
    if (list.length > 0) groupedByPosition[pos] = list;
  }
  const ungrouped = filtered.filter((p) => !positions.includes(p.position));

  const handleSelectCategory = (cat: string) => {
    setSearchParams({ c: normalizeSlug(cat) });
  };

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
        <img
          src={
            categoryPhotos[activeCategory] ||
            CATEGORY_PHOTO[activeCategory] ||
            '/images/club/primera.jpg'
          }
          alt="Plantel C.A.N.V."
          className="page-header-bg"
          style={{ objectPosition: 'center 35%' }}
        />
        <div className="page-header-overlay" />
        <div className="container page-header-content">
          <div className="section-label" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <span style={{ background: 'rgba(255,255,255,0.4)' }} /> Fútbol C.A.N.V.
          </div>
          <h1 className="page-header-title">Planteles Oficiales</h1>
          <p className="page-header-subtitle">
            Los jugadores y cuerpo técnico que defienden la camiseta rojinegra.
          </p>
        </div>
      </div>

      <div className="section bg-white">
        <div className="container">
          {/* Category Tabs */}
          <div className="tabs" style={{ marginBottom: 'var(--space-8)' }}>
            {categories.map((cat) => (
              <button
                key={cat}
                className={`tab ${activeCategory === cat ? 'active' : ''}`}
                onClick={() => handleSelectCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {selectedDisc && (
            <div
              style={{
                marginBottom: 'var(--space-6)',
                padding: 'var(--space-3) var(--space-4)',
                background: 'var(--color-bg-section)',
                borderRadius: 'var(--radius-md)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '12px',
                fontSize: 'var(--text-sm)',
                color: 'var(--color-text-secondary)',
                border: '1px solid var(--color-border)',
              }}
            >
              <strong style={{ color: 'var(--color-primary)' }}>{selectedDisc.category}</strong>
              {selectedDisc.schedules && <span>• Horarios: {selectedDisc.schedules}</span>}
            </div>
          )}

          {/* Squad Official Photo Showcase */}
          <div
            className="roster-squad-banner"
            style={{
              marginBottom: 'var(--space-10)',
              borderRadius: 'var(--radius-xl)',
              overflow: 'hidden',
              background: '#09090b',
              border: '1px solid var(--color-border)',
              boxShadow: 'var(--shadow-lg)',
              position: 'relative',
            }}
          >
            <div style={{ position: 'relative', maxHeight: '520px', overflow: 'hidden' }}>
              <img
                src={
                  categoryPhotos[activeCategory] ||
                  CATEGORY_PHOTO[activeCategory] ||
                  '/images/club/primera.jpg'
                }
                alt={`Plantel Oficial ${activeCategory}`}
                style={{
                  width: '100%',
                  maxHeight: '520px',
                  objectFit: 'contain',
                  display: 'block',
                  margin: '0 auto',
                  background: '#09090b',
                }}
              />
            </div>
            <div
              style={{
                padding: 'var(--space-4) var(--space-6)',
                background:
                  'linear-gradient(90deg, rgba(18,18,22,0.98) 0%, rgba(227,6,19,0.15) 100%)',
                borderTop: '1px solid rgba(255,255,255,0.08)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '4px',
                    height: '32px',
                    background: 'var(--color-primary)',
                    borderRadius: '2px',
                  }}
                />
                <div>
                  <div
                    style={{
                      fontSize: '0.75rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.1em',
                      color: 'var(--color-primary-light)',
                      fontWeight: 800,
                    }}
                  >
                    Fotografía Oficial
                  </div>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: '1.25rem',
                      color: '#ffffff',
                      fontFamily: 'var(--font-heading)',
                    }}
                  >
                    Plantel {activeCategory}
                  </h3>
                </div>
              </div>
              {selectedDisc?.schedules && (
                <div
                  style={{
                    fontSize: '0.85rem',
                    color: 'rgba(255,255,255,0.85)',
                    background: 'rgba(255,255,255,0.06)',
                    padding: '6px 14px',
                    borderRadius: 'var(--radius-full)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Calendar size={14} /> Entrenamientos: <strong>{selectedDisc.schedules}</strong>
                </div>
              )}
            </div>
          </div>

          {Object.entries(groupedByPosition).map(([pos, posPlayers]) => (
            <div key={pos} className="roster-position-section">
              <h3 className="roster-position-title">{pos}s</h3>
              <div className="roster-grid">
                {posPlayers.map((player) => (
                  <PlayerCard key={player.id} player={player} />
                ))}
              </div>
            </div>
          ))}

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
              <div
                className="empty-state-icon"
                style={{ display: 'flex', justifyContent: 'center' }}
              >
                <Users size={36} />
              </div>
              <p className="empty-state-title">No hay miembros registrados</p>
              <p className="empty-state-text">El plantel de esta categoría se está conformando.</p>
            </div>
          )}

          {staffFiltered.length > 0 && (
            <div className="roster-position-section" style={{ marginTop: 'var(--space-12)' }}>
              <div className="section-label" style={{ marginBottom: 'var(--space-2)' }}>
                Staff
              </div>
              <h3 className="roster-position-title" style={{ fontSize: '1.75rem' }}>
                Cuerpo Técnico
              </h3>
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

export function PlayerCard({ player }: { player: PlayerRow }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const celebrationPhotoUrl = player.celebration_photo_url?.trim();
  const fifaStats =
    celebrationPhotoUrl && hasCompleteFifaStats(player.fifa_stats, player.position)
      ? player.fifa_stats
      : null;

  if (fifaStats) {
    const attributes = fifaAttributesForPosition(player.position);
    const overall = fifaOverall(fifaStats, player.position);

    return (
      <button
        type="button"
        className={`player-card player-card--fifa ${isExpanded ? 'is-expanded' : ''}`}
        onClick={() => setIsExpanded((expanded) => !expanded)}
        aria-expanded={isExpanded}
        aria-label={`${isExpanded ? 'Ocultar' : 'Ver'} atributos FIFA de ${player.full_name}`}
      >
        <div className="player-card-inner">
          <div className="player-card-img-wrap player-card-fifa-image">
            {player.photo_url ? (
              <img src={player.photo_url} alt="" className="player-card-img" />
            ) : (
              <div className="player-card-img-placeholder">{player.full_name.charAt(0)}</div>
            )}
            <div className="player-card-fifa-shade" />
            <img src={celebrationPhotoUrl} alt="" className="player-card-celebration-img" />
            <div className="player-card-fifa-topline">
              <span>{player.position}</span>
              <strong>{player.shirt_number ?? '—'}</strong>
            </div>
            <div className="player-card-fifa-panel" aria-hidden={!isExpanded}>
              <div className="player-card-fifa-heading">
                <span>GRL</span>
                <strong>{overall}</strong>
                <span>{player.is_captain ? 'CAP' : 'CANV'}</span>
              </div>
              <h4>{player.full_name}</h4>
              <div className="player-card-fifa-stats">
                {attributes.map((attribute) => (
                  <div key={attribute.key}>
                    <strong>{fifaStats[attribute.key]}</strong>
                    <span>{attribute.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <span className="player-card-fifa-hint">Tocá para ver atributos</span>
          </div>
          <div className="player-card-info">
            <h4 className="player-card-name">{player.full_name}</h4>
            <p className="player-card-position">{player.position}</p>
          </div>
        </div>
      </button>
    );
  }

  return (
    <article className="player-card">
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
                {player.disciplinas?.name}
                {player.disciplinas?.category && player.disciplinas.category !== 'General'
                  ? ` — ${player.disciplinas.category}`
                  : ''}
              </p>
            </div>
          </div>
        </div>
        <div className="player-card-info">
          <h4 className="player-card-name">{player.full_name}</h4>
          <p className="player-card-position">{player.position}</p>
        </div>
      </div>
    </article>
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
                {staff.disciplinas?.name}
                {staff.disciplinas?.category && staff.disciplinas.category !== 'General'
                  ? ` — ${staff.disciplinas.category}`
                  : ''}
              </p>
            </div>
          </div>
        </div>
        <div className="player-card-info">
          <h4 className="player-card-name" style={{ color: 'var(--color-primary)' }}>
            {staff.full_name}
          </h4>
          <p className="player-card-position" style={{ fontWeight: 600 }}>
            {staff.role}
          </p>
        </div>
      </div>
    </div>
  );
}
