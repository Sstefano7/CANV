import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, MapPin, ChevronRight, Trophy, Target, Shield } from '../../icons';
import { db } from '../../lib/db';
import { formatMatchDate, isPast } from '../../utils/dateUtils';
import { mockMatches, mockDisciplines } from '../../data/mockData';
import {
  parseMatchScorers,
  fetchStandings,
  fetchScorers,
  fetchTournaments,
  FORMAT_PRESETS,
  isSameCategory,
  isPublicTournamentCategory,
  type StandingRow,
  type ScorerRow,
  type Tournament,
  type TournamentFormat,
} from '../../lib/tournamentService';
import TarjetasPublicView from '../../components/fixture/TarjetasPublicView';
import './FixturePage.css';

interface FixtureMatch {
  id: string;
  match_date: string;
  opponent_name: string;
  opponent_logo_url?: string;
  venue_name?: string;
  location: string;
  result: string;
  notes?: string;
  disciplina?: { name: string; category?: string };
}

interface DisciplineItem {
  id: string;
  name: string;
  category?: string;
  schedules?: string;
  is_active?: boolean;
  sort_order?: number;
}

export default function FixturePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const viewParam = searchParams.get('view') || searchParams.get('tab');
  const catParam =
    searchParams.get('categoria') || searchParams.get('cat') || searchParams.get('c');

  const initialView =
    viewParam === 'tarjetas' || viewParam === 'sanciones'
      ? 'tarjetas'
      : viewParam === 'posiciones' || viewParam === 'tabla'
        ? 'posiciones'
        : viewParam === 'goleadores'
          ? 'goleadores'
          : 'fixture';

  const [activeView, setActiveView] = useState<
    'fixture' | 'posiciones' | 'goleadores' | 'tarjetas'
  >(initialView);

  const initialCat = catParam
    ? catParam.toLowerCase().includes('femenin')
      ? 'Primera División Femenino'
      : catParam.toLowerCase().includes('reserva') || catParam.toLowerCase().includes('sub25')
        ? 'Reserva Sub-25'
        : 'Primera División'
    : 'Todas';

  const [activeCategory, setActiveCategory] = useState(initialCat);
  const [matches, setMatches] = useState<FixtureMatch[]>(mockMatches as unknown as FixtureMatch[]);
  const [dbDisciplines, setDbDisciplines] = useState<DisciplineItem[]>(
    mockDisciplines as unknown as DisciplineItem[],
  );
  const [standings, setStandings] = useState<StandingRow[]>([]);
  const [scorers, setScorers] = useState<ScorerRow[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedZone, setSelectedZone] = useState<string>('Todas');
  const [showAllScorers, setShowAllScorers] = useState<boolean>(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const v = searchParams.get('view') || searchParams.get('tab');
    if (v === 'tarjetas' || v === 'sanciones') setActiveView('tarjetas');
    else if (v === 'posiciones' || v === 'tabla') setActiveView('posiciones');
    else if (v === 'goleadores') setActiveView('goleadores');
    else if (v === 'fixture') setActiveView('fixture');
  }, [searchParams]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [{ data: mData }, { data: dData }, stData, scData, trData] = await Promise.all([
          db
            .from('partidos')
            .select('*, disciplina:disciplinas(name, category)')
            .eq('is_published', true)
            .order('match_date', { ascending: true }),
          db.from('disciplinas').select('*').eq('is_active', true).order('sort_order'),
          fetchStandings(),
          fetchScorers(),
          fetchTournaments(),
        ]);
        if (mData && mData.length > 0) setMatches(mData);
        if (dData && dData.length > 0) setDbDisciplines(dData);
        if (stData) setStandings(stData);
        if (scData) setScorers(scData);
        if (trData) setTournaments(trData);
      } catch {
        // Mock data already initialized
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const categories = [
    'Todas',
    'Primera División',
    'Reserva Sub-25',
    'Primera División Femenino',
  ];

  const filteredMatches = matches.filter((m) => {
    if (!isPublicTournamentCategory(m.disciplina?.category)) return false;
    if (activeCategory === 'Todas') return true;
    return isSameCategory(m.disciplina?.category, activeCategory);
  });

  const currentDisciplines =
    activeCategory === 'Todas'
      ? dbDisciplines
      : dbDisciplines.filter((d) => isSameCategory(d.category, activeCategory));

  const upcoming = filteredMatches.filter((m) => !isPast(m.match_date));
  const results = filteredMatches.filter((m) => isPast(m.match_date) && m.result !== 'Pendiente');

  // Filtrado de posiciones
  const targetCategory = activeCategory === 'Todas' ? 'Primera División' : activeCategory;

  const activeTournament =
    tournaments.find((t) => isSameCategory(t.categoria, targetCategory) && t.is_active) ||
    tournaments.find((t) => isSameCategory(t.categoria, targetCategory));

  const currentStandings = standings
    .filter((s) => isSameCategory(s.categoria, targetCategory))
    .sort((a, b) => a.posicion - b.posicion);

  const formato: TournamentFormat =
    activeTournament?.formato || currentStandings[0]?.formato || 'todos_contra_todos';

  const formatPreset = FORMAT_PRESETS.find((p) => p.id === formato);

  const reglasClasificacion =
    activeTournament?.reglas_clasificacion ||
    currentStandings[0]?.reglas_clasificacion ||
    formatPreset?.defaultRule ||
    'Los 4 primeros clasifican a Play-offs / Semifinales';

  const cantidadClasificados =
    activeTournament?.cantidad_clasificados ??
    currentStandings[0]?.cantidad_clasificados ??
    formatPreset?.defaultClasificados ??
    (formato === 'fase_regular_final' ? 1 : formato === 'fase_grupos' ? 2 : 4);

  const isGroups = formato === 'fase_grupos';

  const distinctZones = isGroups
    ? Array.from(new Set(currentStandings.map((s) => s.grupo?.trim() || 'Zona A'))).sort()
    : [];

  // Filtrado de goleadores
  const currentScorers = scorers
    .filter((s) => isSameCategory(s.categoria, targetCategory))
    .sort((a, b) => a.posicion - b.posicion);

  const defaultTopLimit = activeTournament?.mostrar_goleadores_top ?? 10;
  const isLimitedScorers = defaultTopLimit > 0;
  const effectiveScorers =
    isLimitedScorers && !showAllScorers ? currentScorers.slice(0, defaultTopLimit) : currentScorers;

  return (
    <div>
      <div className="page-header-banner">
        <img
          src="/images/club/primera-2.jpg"
          alt="Fixture"
          className="page-header-bg"
          style={{ objectPosition: 'center 40%' }}
        />
        <div className="page-header-overlay" />
        <div className="container page-header-content">
          <div className="section-label" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <span style={{ background: 'rgba(255,255,255,0.4)' }} /> Fútbol C.A.N.V.
          </div>
          <h1 className="page-header-title">Torneo Oficial & Fixture</h1>
          <p className="page-header-subtitle">
            Partidos, tabla de posiciones y máximos goleadores de la temporada 2026.
          </p>
        </div>
      </div>

      <div className="section bg-white">
        <div className="container">
          {/* Selector Principal de Vistas: Fixture, Posiciones, Goleadores */}
          <div className="fixture-view-tabs-wrap">
            <div className="fixture-view-tabs">
              <button
                type="button"
                className={`fixture-view-tab ${activeView === 'fixture' ? 'active' : ''}`}
                onClick={() => {
                  setActiveView('fixture');
                  setSearchParams({ view: 'fixture' });
                }}
              >
                <Calendar size={18} />
                <span>Partidos & Fixture</span>
              </button>
              <button
                type="button"
                className={`fixture-view-tab ${activeView === 'posiciones' ? 'active' : ''}`}
                onClick={() => {
                  setActiveView('posiciones');
                  setSearchParams({ view: 'posiciones' });
                }}
              >
                <Trophy size={18} />
                <span>Tabla de Posiciones</span>
              </button>
              <button
                type="button"
                className={`fixture-view-tab ${activeView === 'goleadores' ? 'active' : ''}`}
                onClick={() => {
                  setActiveView('goleadores');
                  setSearchParams({ view: 'goleadores' });
                }}
              >
                <Target size={18} />
                <span>Goleadores</span>
              </button>
              <button
                type="button"
                className={`fixture-view-tab ${activeView === 'tarjetas' ? 'active' : ''}`}
                onClick={() => {
                  setActiveView('tarjetas');
                  setSearchParams({ view: 'tarjetas' });
                }}
              >
                <span>🟨🟥</span>
                <span>Tarjetas</span>
              </button>
            </div>
          </div>

          {/* Selector de Categorías (Pills) */}
          <div style={{ marginBottom: 'var(--space-8)' }}>
            <div className="tabs">
              {categories.map((c) => (
                <button
                  key={c}
                  className={`tab ${activeCategory === c ? 'active' : ''}`}
                  onClick={() => setActiveCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
              <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
            </div>
          ) : (
            <>
              {/* ====================================================
                  VISTA 1: FIXTURE Y RESULTADOS
                  ==================================================== */}
              {activeView === 'fixture' && (
                <div className="fixture-sections">
                  {/* Horarios de Entrenamiento */}
                  <div style={{ marginBottom: 'var(--space-4)' }}>
                    <h2
                      className="fixture-section-title"
                      style={{
                        color: 'var(--color-primary)',
                        borderBottom: '2px solid rgba(227,6,19,0.15)',
                      }}
                    >
                      <Calendar size={20} /> Horarios de Entrenamiento
                    </h2>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                        gap: 'var(--space-4)',
                      }}
                    >
                      {currentDisciplines.map((d) => (
                        <div
                          key={d.id}
                          style={{
                            background: 'var(--color-bg-section)',
                            border: '1px solid var(--color-border)',
                            borderRadius: 'var(--radius-lg)',
                            padding: 'var(--space-4)',
                          }}
                        >
                          <strong
                            style={{
                              display: 'block',
                              fontSize: '1.1rem',
                              marginBottom: '8px',
                              color: 'var(--color-text-primary)',
                            }}
                          >
                            {d.name}{' '}
                            {d.category && (
                              <span
                                style={{
                                  fontSize: '0.8rem',
                                  fontWeight: 500,
                                  color: 'var(--color-text-muted)',
                                  marginLeft: '4px',
                                }}
                              >
                                • {d.category}
                              </span>
                            )}
                          </strong>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              color: 'var(--color-text-secondary)',
                              fontSize: '0.9rem',
                              fontWeight: 600,
                            }}
                          >
                            <Calendar size={15} style={{ color: 'var(--color-primary)' }} />
                            {d.schedules || 'Por consultar en secretaría'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Próximos Partidos */}
                  <div>
                    <h2 className="fixture-section-title">
                      <Calendar size={20} /> Próximos Partidos
                    </h2>
                    {upcoming.length > 0 ? (
                      <div className="fixture-table">
                        {upcoming.map((match) => (
                          <div key={match.id} className="fixture-row">
                            <div className="fixture-row-discipline">
                              <span className="badge badge-outline">
                                {match.disciplina?.category || match.disciplina?.name || 'Fútbol'}
                              </span>
                            </div>
                            <div className="fixture-row-teams">
                              <div className="fixture-team home">
                                <img src="/escudo.png" alt="CANV" className="fixture-team-logo" />
                                <strong>C.A.N.V.</strong>
                              </div>
                              <div className="fixture-row-score upcoming">VS</div>
                              <div className="fixture-team away">
                                {match.opponent_logo_url ? (
                                  <img
                                    src={match.opponent_logo_url}
                                    alt={match.opponent_name}
                                    className="fixture-team-logo"
                                  />
                                ) : (
                                  <div className="fixture-team-placeholder">
                                    {match.opponent_name.charAt(0)}
                                  </div>
                                )}
                                <strong>{match.opponent_name}</strong>
                              </div>
                            </div>
                            <div className="fixture-row-info">
                              <div className="fixture-row-date">
                                <Calendar size={13} />
                                {formatMatchDate(match.match_date)}
                              </div>
                              <div className="fixture-row-venue">
                                <MapPin size={13} />
                                {match.venue_name || 'Por confirmar'}
                              </div>
                              <span className={`match-location-tag ${match.location}`}>
                                {match.location === 'local' ? 'Local' : 'Visitante'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="empty-state">
                        <div
                          className="empty-state-icon"
                          style={{ display: 'flex', justifyContent: 'center' }}
                        >
                          <Calendar size={36} />
                        </div>
                        <p className="empty-state-title">Fixture a confirmar</p>
                        <p className="empty-state-text">
                          Los próximos partidos se publicarán próximamente.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Resultados Anteriores y Goleadores */}
                  <div>
                    <h2 className="fixture-section-title">
                      <ChevronRight size={20} /> Resultados & Goles
                    </h2>
                    {results.length > 0 ? (
                      <div className="fixture-table">
                        {results.map((match) => {
                          const [gh, ga] = match.result.split('-').map(Number);
                          const res = gh > ga ? 'win' : gh < ga ? 'loss' : 'draw';
                          const scorersData = parseMatchScorers(match.notes);
                          const hasCanvGoals = scorersData.canv_goals.length > 0;
                          const hasOppGoals = scorersData.opponent_goals.length > 0;

                          return (
                            <div key={match.id} className="fixture-card-result">
                              <div
                                className="fixture-row"
                                style={{ border: 'none', background: 'transparent', padding: 0 }}
                              >
                                <div className="fixture-row-discipline">
                                  <span className="badge badge-outline">
                                    {match.disciplina?.category ||
                                      match.disciplina?.name ||
                                      'Fútbol'}
                                  </span>
                                </div>
                                <div className="fixture-row-teams">
                                  <div className="fixture-team home">
                                    <img
                                      src="/escudo.png"
                                      alt="CANV"
                                      className="fixture-team-logo"
                                    />
                                    <strong>C.A.N.V.</strong>
                                  </div>
                                  <div className={`fixture-row-score result-score result-${res}`}>
                                    {match.result}
                                  </div>
                                  <div className="fixture-team away">
                                    {match.opponent_logo_url ? (
                                      <img
                                        src={match.opponent_logo_url}
                                        alt={match.opponent_name}
                                        className="fixture-team-logo"
                                      />
                                    ) : (
                                      <div className="fixture-team-placeholder">
                                        {match.opponent_name.charAt(0)}
                                      </div>
                                    )}
                                    <strong>{match.opponent_name}</strong>
                                  </div>
                                </div>
                                <div className="fixture-row-info">
                                  <div className="fixture-row-date">
                                    <Calendar size={13} />
                                    {formatMatchDate(match.match_date)}
                                  </div>
                                  {match.venue_name && (
                                    <div className="fixture-row-venue">
                                      <MapPin size={13} />
                                      {match.venue_name}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Goles del Partido si están registrados */}
                              {(hasCanvGoals || hasOppGoals) && (
                                <div className="fixture-match-goals-bar">
                                  {hasCanvGoals && (
                                    <div className="fixture-goals-col canv">
                                      <span className="fixture-goals-tag">⚽ C.A.N.V.:</span>
                                      <span className="fixture-goals-names">
                                        {scorersData.canv_goals
                                          .map((g) => `${g.player} ${g.minute || ''}`)
                                          .join(' • ')}
                                      </span>
                                    </div>
                                  )}
                                  {hasOppGoals && (
                                    <div className="fixture-goals-col rival">
                                      <span className="fixture-goals-tag">
                                        ⚽ {match.opponent_name}:
                                      </span>
                                      <span className="fixture-goals-names">
                                        {scorersData.opponent_goals
                                          .map((g) => `${g.player} ${g.minute || ''}`)
                                          .join(' • ')}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="empty-state">
                        <div
                          className="empty-state-icon"
                          style={{ display: 'flex', justifyContent: 'center' }}
                        >
                          <Trophy size={36} />
                        </div>
                        <p className="empty-state-title">Aún no hay resultados disponibles</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ====================================================
                  VISTA 2: TABLA DE POSICIONES DEL TORNEO
                  ==================================================== */}
              {activeView === 'posiciones' && (
                <div className="standings-container">
                  <div className="standings-header">
                    <div>
                      <span className="standings-league-tag">
                        Temporada Oficial {activeTournament?.temporada || '2026'}
                      </span>
                      <h2 className="standings-title">
                        Tabla de Posiciones —{' '}
                        <span style={{ color: 'var(--color-primary)' }}>{targetCategory}</span>
                      </h2>
                      <p className="standings-subtitle">
                        {activeTournament?.nombre || 'Liga Federalense de Fútbol'} —{' '}
                        {formatPreset?.label || 'Liga General'}
                      </p>
                    </div>
                  </div>

                  {/* Banner Oficial de Reglas de Clasificación */}
                  <div className="standings-rule-card">
                    <span className="standings-rule-icon">⭐</span>
                    <div className="standings-rule-body">
                      <div className="standings-rule-title">Regla Oficial de Clasificación:</div>
                      <div className="standings-rule-text">{reglasClasificacion}</div>
                    </div>
                  </div>

                  {/* Pestañas de Zona si el torneo es en Fase de Grupos */}
                  {isGroups && distinctZones.length > 1 && (
                    <div className="standings-zone-tabs">
                      <button
                        type="button"
                        className={`standings-zone-tab ${selectedZone === 'Todas' ? 'active' : ''}`}
                        onClick={() => setSelectedZone('Todas')}
                      >
                        🏆 Todas las Zonas
                      </button>
                      {distinctZones.map((z) => (
                        <button
                          key={z}
                          type="button"
                          className={`standings-zone-tab ${selectedZone === z ? 'active' : ''}`}
                          onClick={() => setSelectedZone(z)}
                        >
                          🛡️ {z}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Renderizado de tablas por Grupo / Zona */}
                  {isGroups ? (
                    <div
                      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}
                    >
                      {(selectedZone === 'Todas' ? distinctZones : [selectedZone]).map((grp) => {
                        const grpTeams = currentStandings
                          .filter((t) => (t.grupo?.trim() || 'Zona A') === grp)
                          .sort((a, b) => a.posicion - b.posicion);

                        return (
                          <div key={grp} className="standings-table-card">
                            <div className="standings-group-header">
                              <h3 className="standings-group-title">
                                <Trophy size={18} style={{ color: '#0284c7' }} /> {grp}
                              </h3>
                              <span
                                style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}
                              >
                                Clasifican el 1° y 2° a Semifinales
                              </span>
                            </div>

                            <div className="standings-table-scroll">
                              <table className="standings-table">
                                <thead>
                                  <tr>
                                    <th style={{ width: 45, textAlign: 'center' }}>Pos</th>
                                    <th>Club / Equipo</th>
                                    <th style={{ width: 60, textAlign: 'center' }}>PJ</th>
                                    <th style={{ width: 60, textAlign: 'center' }}>PG</th>
                                    <th style={{ width: 60, textAlign: 'center' }}>PE</th>
                                    <th style={{ width: 60, textAlign: 'center' }}>PP</th>
                                    <th style={{ width: 60, textAlign: 'center' }}>GF</th>
                                    <th style={{ width: 60, textAlign: 'center' }}>GC</th>
                                    <th style={{ width: 60, textAlign: 'center' }}>DG</th>
                                    <th style={{ width: 75, textAlign: 'center' }}>PTS</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {grpTeams.map((team) => {
                                    const isPlayoff = team.posicion <= cantidadClasificados;
                                    const isLeader = team.posicion === 1;

                                    return (
                                      <tr
                                        key={team.id}
                                        className={`standings-tr ${team.es_canv ? 'standings-tr-canv' : ''} ${
                                          isPlayoff ? 'standings-tr-playoff' : ''
                                        }`}
                                      >
                                        <td style={{ textAlign: 'center' }}>
                                          <span
                                            className={`pos-number ${isLeader ? 'pos-1' : ''}`}
                                            title={
                                              isPlayoff
                                                ? 'Puesto de clasificación a semifinales'
                                                : undefined
                                            }
                                          >
                                            {team.posicion}
                                          </span>
                                        </td>
                                        <td>
                                          <div className="standings-team-name-cell">
                                            {team.logo_url ? (
                                              <img
                                                src={team.logo_url}
                                                alt=""
                                                className="standings-team-shield"
                                              />
                                            ) : (
                                              <div className="standings-team-shield-placeholder">
                                                <Shield size={14} />
                                              </div>
                                            )}
                                            <strong>{team.equipo}</strong>
                                            {team.es_canv && (
                                              <span
                                                className="badge badge-primary"
                                                style={{ fontSize: '0.68rem', padding: '1px 6px' }}
                                              >
                                                CANV
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                        <td style={{ textAlign: 'center' }}>{team.pj}</td>
                                        <td
                                          style={{
                                            textAlign: 'center',
                                            color: '#16a34a',
                                            fontWeight: 600,
                                          }}
                                        >
                                          {team.pg}
                                        </td>
                                        <td style={{ textAlign: 'center', color: '#64748b' }}>
                                          {team.pe}
                                        </td>
                                        <td style={{ textAlign: 'center', color: '#dc2626' }}>
                                          {team.pp}
                                        </td>
                                        <td style={{ textAlign: 'center' }}>{team.gf}</td>
                                        <td style={{ textAlign: 'center' }}>{team.gc}</td>
                                        <td
                                          style={{
                                            textAlign: 'center',
                                            fontWeight: 700,
                                            color:
                                              team.dg > 0
                                                ? '#16a34a'
                                                : team.dg < 0
                                                  ? '#dc2626'
                                                  : 'inherit',
                                          }}
                                        >
                                          {team.dg > 0 ? `+${team.dg}` : team.dg}
                                        </td>
                                        <td style={{ textAlign: 'center' }}>
                                          <span className="standings-pts-badge">{team.pts}</span>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>

                            <div className="standings-legend">
                              <div className="legend-item">
                                <span className="legend-indicator playoff" />
                                <span>
                                  Clasifican a Semifinales (Puestos 1° al {cantidadClasificados}°)
                                </span>
                              </div>
                              <div className="legend-item">
                                <span className="legend-indicator canv" />
                                <span>Club Atlético Nueva Vizcaya</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* Tabla Única General */
                    <div className="standings-table-card">
                      <div className="standings-table-scroll">
                        <table className="standings-table">
                          <thead>
                            <tr>
                              <th style={{ width: 45, textAlign: 'center' }}>Pos</th>
                              <th>Club / Equipo</th>
                              <th style={{ width: 60, textAlign: 'center' }}>PJ</th>
                              <th style={{ width: 60, textAlign: 'center' }}>PG</th>
                              <th style={{ width: 60, textAlign: 'center' }}>PE</th>
                              <th style={{ width: 60, textAlign: 'center' }}>PP</th>
                              <th style={{ width: 60, textAlign: 'center' }}>GF</th>
                              <th style={{ width: 60, textAlign: 'center' }}>GC</th>
                              <th style={{ width: 60, textAlign: 'center' }}>DG</th>
                              <th style={{ width: 75, textAlign: 'center' }}>PTS</th>
                            </tr>
                          </thead>
                          <tbody>
                            {currentStandings.map((team, idx) => {
                              const isFinalDirecta = formato === 'fase_regular_final';
                              const isFirst = idx === 0;
                              const isPlayoff = isFinalDirecta
                                ? idx > 0 && idx <= 3
                                : idx < cantidadClasificados;

                              return (
                                <tr
                                  key={team.id}
                                  className={`standings-tr ${team.es_canv ? 'standings-tr-canv' : ''} ${
                                    isFirst && isFinalDirecta
                                      ? 'standings-tr-finalist'
                                      : isPlayoff
                                        ? 'standings-tr-playoff'
                                        : ''
                                  }`}
                                >
                                  <td style={{ textAlign: 'center' }}>
                                    <span
                                      className={`pos-number ${
                                        isFirst && isFinalDirecta
                                          ? 'pos-finalist'
                                          : isFirst
                                            ? 'pos-1'
                                            : ''
                                      }`}
                                      title={
                                        isFirst && isFinalDirecta
                                          ? '1° Clasificado directo a la Gran Final'
                                          : isPlayoff
                                            ? 'Puesto de clasificación a Play-offs / Reducido'
                                            : undefined
                                      }
                                    >
                                      {isFirst && isFinalDirecta ? '👑 1' : idx + 1}
                                    </span>
                                  </td>
                                  <td>
                                    <div className="standings-team-name-cell">
                                      {team.logo_url ? (
                                        <img
                                          src={team.logo_url}
                                          alt=""
                                          className="standings-team-shield"
                                        />
                                      ) : (
                                        <div className="standings-team-shield-placeholder">
                                          <Shield size={14} />
                                        </div>
                                      )}
                                      <strong>{team.equipo}</strong>
                                      {team.es_canv && (
                                        <span
                                          className="badge badge-primary"
                                          style={{ fontSize: '0.68rem', padding: '1px 6px' }}
                                        >
                                          CANV
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td style={{ textAlign: 'center' }}>{team.pj}</td>
                                  <td
                                    style={{
                                      textAlign: 'center',
                                      color: '#16a34a',
                                      fontWeight: 600,
                                    }}
                                  >
                                    {team.pg}
                                  </td>
                                  <td style={{ textAlign: 'center', color: '#64748b' }}>
                                    {team.pe}
                                  </td>
                                  <td style={{ textAlign: 'center', color: '#dc2626' }}>
                                    {team.pp}
                                  </td>
                                  <td style={{ textAlign: 'center' }}>{team.gf}</td>
                                  <td style={{ textAlign: 'center' }}>{team.gc}</td>
                                  <td
                                    style={{
                                      textAlign: 'center',
                                      fontWeight: 700,
                                      color:
                                        team.dg > 0
                                          ? '#16a34a'
                                          : team.dg < 0
                                            ? '#dc2626'
                                            : 'inherit',
                                    }}
                                  >
                                    {team.dg > 0 ? `+${team.dg}` : team.dg}
                                  </td>
                                  <td style={{ textAlign: 'center' }}>
                                    <span className="standings-pts-badge">{team.pts}</span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Referencias y Leyenda */}
                      <div className="standings-legend">
                        {formato === 'fase_regular_final' ? (
                          <>
                            <div className="legend-item">
                              <span
                                className="legend-indicator"
                                style={{ background: '#eab308' }}
                              />
                              <span>
                                <strong>1° Puesto:</strong> Clasifica directamente a la Gran Final
                              </span>
                            </div>
                            <div className="legend-item">
                              <span className="legend-indicator playoff" />
                              <span>
                                <strong>2° al 4° Puesto:</strong> Disputan el Torneo Reducido
                                Semifinal
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="legend-item">
                            <span className="legend-indicator playoff" />
                            <span>
                              Clasifican a Semifinales / Play-offs (Puestos 1° al{' '}
                              {cantidadClasificados}°)
                            </span>
                          </div>
                        )}
                        <div className="legend-item">
                          <span className="legend-indicator canv" />
                          <span>Club Atlético Nueva Vizcaya</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ====================================================
                  VISTA 3: TABLA DE GOLEADORES
                  ==================================================== */}
              {activeView === 'goleadores' && (
                <div className="scorers-container">
                  <div
                    className="standings-header"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 'var(--space-3)',
                    }}
                  >
                    <div>
                      <span className="standings-league-tag">
                        Temporada Oficial {activeTournament?.temporada || '2026'}
                      </span>
                      <h2 className="standings-title">
                        Tabla de Goleadores —{' '}
                        <span style={{ color: 'var(--color-primary)' }}>{targetCategory}</span>
                      </h2>
                      <p className="standings-subtitle">
                        {isLimitedScorers && !showAllScorers
                          ? `Mostrando el Top ${defaultTopLimit} oficial de artilleros del torneo.`
                          : `Listado completo de todos los artilleros (${currentScorers.length} goleadores).`}
                      </p>
                    </div>

                    {/* Selector interactivo Top N vs Ver Todos */}
                    {isLimitedScorers && currentScorers.length > defaultTopLimit && (
                      <div className="scorers-filter-toggle">
                        <button
                          type="button"
                          className={`btn btn-xs ${!showAllScorers ? 'btn-primary' : 'btn-ghost'}`}
                          style={{ borderRadius: 'var(--radius-full)', padding: '5px 12px' }}
                          onClick={() => setShowAllScorers(false)}
                        >
                          🎯 Top {defaultTopLimit} Oficial
                        </button>
                        <button
                          type="button"
                          className={`btn btn-xs ${showAllScorers ? 'btn-primary' : 'btn-ghost'}`}
                          style={{ borderRadius: 'var(--radius-full)', padding: '5px 12px' }}
                          onClick={() => setShowAllScorers(true)}
                        >
                          📋 Ver Todos ({currentScorers.length})
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="scorers-grid">
                    {/* Podio Top 3 */}
                    {currentScorers.length >= 3 && (
                      <div className="scorers-podium">
                        {currentScorers.slice(0, 3).map((sc, idx) => (
                          <div
                            key={sc.id}
                            className={`podium-card podium-rank-${idx + 1} ${sc.es_canv ? 'podium-canv' : ''}`}
                          >
                            <div className="podium-badge">#{idx + 1}</div>
                            <div className="podium-avatar">
                              {sc.foto_url ? (
                                <img src={sc.foto_url} alt={sc.jugador_nombre} />
                              ) : (
                                <div className="podium-avatar-placeholder">
                                  {sc.jugador_nombre.charAt(0)}
                                </div>
                              )}
                              {sc.es_canv && (
                                <img src="/escudo.png" alt="CANV" className="podium-club-logo" />
                              )}
                            </div>
                            <h4 className="podium-name">{sc.jugador_nombre}</h4>
                            <div className="podium-team">{sc.equipo}</div>
                            <div className="podium-goals">
                              <span className="goals-val">{sc.goles}</span>
                              <span className="goals-lbl">Goles</span>
                            </div>
                            <div className="podium-matches">
                              {sc.partidos} partidos jugados (
                              {(sc.goles / Math.max(sc.partidos, 1)).toFixed(2)} gol/p)
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Tabla de goleadores */}
                    <div className="scorers-table-card">
                      <table className="standings-table">
                        <thead>
                          <tr>
                            <th style={{ width: 45, textAlign: 'center' }}>Pos</th>
                            <th>Jugador / Artillero</th>
                            <th>Club</th>
                            <th style={{ width: 90, textAlign: 'center' }}>Partidos</th>
                            <th style={{ width: 90, textAlign: 'center' }}>Promedio</th>
                            <th style={{ width: 90, textAlign: 'center' }}>Goles</th>
                          </tr>
                        </thead>
                        <tbody>
                          {effectiveScorers.map((sc, idx) => (
                            <tr
                              key={sc.id}
                              className={`standings-tr ${sc.es_canv ? 'standings-tr-canv' : ''}`}
                            >
                              <td style={{ textAlign: 'center' }}>
                                <span className={`pos-number pos-${idx + 1}`}>{idx + 1}</span>
                              </td>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <div className="scorer-mini-avatar">
                                    {sc.jugador_nombre.charAt(0)}
                                  </div>
                                  <div>
                                    <strong style={{ display: 'block', fontSize: '0.95rem' }}>
                                      {sc.jugador_nombre}
                                    </strong>
                                    {sc.es_canv && (
                                      <span
                                        className="status-badge"
                                        style={{
                                          background: 'var(--color-primary)',
                                          color: '#fff',
                                          fontSize: '0.65rem',
                                          padding: '1px 6px',
                                        }}
                                      >
                                        Jugador C.A.N.V.
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td>
                                <span
                                  style={{ color: 'var(--color-text-secondary)', fontWeight: 600 }}
                                >
                                  {sc.equipo}
                                </span>
                              </td>
                              <td style={{ textAlign: 'center' }}>{sc.partidos}</td>
                              <td style={{ textAlign: 'center', color: 'var(--color-text-muted)' }}>
                                {(sc.goles / Math.max(sc.partidos, 1)).toFixed(2)}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className="scorer-goals-pill">⚽ {sc.goles}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      {/* Footer para alternar listado completo si está limitado */}
                      {isLimitedScorers && currentScorers.length > defaultTopLimit && (
                        <div
                          style={{
                            padding: '14px 18px',
                            background: '#f8fafc',
                            borderTop: '1px solid var(--color-border)',
                            display: 'flex',
                            justifyContent: 'center',
                          }}
                        >
                          {!showAllScorers ? (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => setShowAllScorers(true)}
                              style={{ fontSize: '0.85rem' }}
                            >
                              📋 Ver listado completo con todos los artilleros (
                              {currentScorers.length} goleadores) ↓
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setShowAllScorers(false)}
                              style={{
                                fontSize: '0.85rem',
                                color: 'var(--color-primary)',
                                fontWeight: 700,
                              }}
                            >
                              🎯 Volver al Top {defaultTopLimit} Oficial ↑
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ====================================================
                  VISTA 4: TARJETAS Y SANCIONES
                  ==================================================== */}
              {activeView === 'tarjetas' && <TarjetasPublicView activeCategory={activeCategory} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
