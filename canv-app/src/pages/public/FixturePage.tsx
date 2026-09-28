import { useState, useEffect } from 'react';
import { Calendar, MapPin, ChevronRight, Trophy } from '../../icons';
import { supabase } from '../../lib/supabaseClient';
import { formatMatchDate, isPast } from '../../utils/dateUtils';
import { mockMatches, mockDisciplines } from '../../data/mockData';
import './FixturePage.css';

interface FixtureMatch {
  id: string;
  match_date: string;
  opponent_name: string;
  venue_name?: string;
  location: string;
  result: string;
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
  const [activeCategory, setActiveCategory] = useState('Todas');
  const [matches, setMatches] = useState<FixtureMatch[]>(mockMatches as unknown as FixtureMatch[]);
  const [dbDisciplines, setDbDisciplines] = useState<DisciplineItem[]>(
    mockDisciplines as unknown as DisciplineItem[],
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [{ data: mData }, { data: dData }] = await Promise.all([
          supabase
            .from('partidos')
            .select('*, disciplina:disciplinas(name, category)')
            .order('match_date', { ascending: true }),
          supabase.from('disciplinas').select('*').eq('is_active', true).order('sort_order'),
        ]);
        if (mData && mData.length > 0) setMatches(mData);
        if (dData && dData.length > 0) setDbDisciplines(dData);
      } catch {
        // Mock data already initialized
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const categories = ['Todas', 'Primera División', 'Reserva (Sub 25)', 'Primera División Femenino'];

  const filtered = matches.filter((m) => {
    if (activeCategory === 'Todas') return true;
    return m.disciplina?.category === activeCategory;
  });

  const currentDisciplines =
    activeCategory === 'Todas'
      ? dbDisciplines
      : dbDisciplines.filter((d) => d.category === activeCategory);

  const upcoming = filtered.filter((m) => !isPast(m.match_date));
  const results = filtered.filter((m) => isPast(m.match_date) && m.result !== 'Pendiente');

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
          <h1 className="page-header-title">Fixture & Resultados</h1>
          <p className="page-header-subtitle">
            Cronograma oficial de partidos, resultados y horarios de entrenamiento.
          </p>
        </div>
      </div>

      <div className="section bg-white">
        <div className="container">
          {/* Filter Tabs */}
          <div style={{ marginBottom: 'var(--space-10)' }}>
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
            <div className="fixture-sections">
              {/* Training Schedules */}
              <div style={{ marginBottom: 'var(--space-12)' }}>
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

              {/* Upcoming Matches */}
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
                            <div className="fixture-team-placeholder">
                              {match.opponent_name.charAt(0)}
                            </div>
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

              {/* Results */}
              <div>
                <h2 className="fixture-section-title">
                  <ChevronRight size={20} /> Resultados
                </h2>
                {results.length > 0 ? (
                  <div className="fixture-table">
                    {results.map((match) => {
                      const [gh, ga] = match.result.split('-').map(Number);
                      const res = gh > ga ? 'win' : gh < ga ? 'loss' : 'draw';
                      return (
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
                            <div className={`fixture-row-score result-score result-${res}`}>
                              {match.result}
                            </div>
                            <div className="fixture-team away">
                              <div className="fixture-team-placeholder">
                                {match.opponent_name.charAt(0)}
                              </div>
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
        </div>
      </div>
    </div>
  );
}
