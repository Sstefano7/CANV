import { useState, useEffect, useMemo } from 'react';
import {
  fetchMatchCards,
  computePlayerCardSummaries,
  type MatchCardEvent,
} from '../../lib/cardsService';
import { isPublicTournamentCategory, isSameCategory } from '../../lib/tournamentService';
import { AlertCircle, CheckCircle, Filter, Search } from '../../icons';

interface TarjetasPublicViewProps {
  activeCategory: string;
}

const FECHAS_PRESET = Array.from({ length: 18 }, (_, i) => `Fecha ${i + 1}`);

export default function TarjetasPublicView({ activeCategory }: TarjetasPublicViewProps) {
  const [cards, setCards] = useState<MatchCardEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [subView, setSubView] = useState<'acumuladas' | 'fechas'>('acumuladas');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFecha, setSelectedFecha] = useState('Todas');
  const [filterTipo, setFilterTipo] = useState<'todas' | 'amarilla' | 'roja'>('todas');

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      try {
        const data = await fetchMatchCards();
        if (mounted) setCards(data);
      } catch {
        // ignore
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  // Filtrado por categoría
  const categoryCards = useMemo(() => {
    const publicCards = cards.filter((c) => isPublicTournamentCategory(c.categoria));
    return activeCategory === 'Todas'
      ? publicCards
      : publicCards.filter((c) => isSameCategory(c.categoria, activeCategory));
  }, [cards, activeCategory]);

  // Resumen acumulado por jugador
  const playerSummaries = useMemo(() => {
    const publicCards = cards.filter((c) => isPublicTournamentCategory(c.categoria));
    return computePlayerCardSummaries(publicCards, activeCategory);
  }, [cards, activeCategory]);

  // Filtrar resúmenes por búsqueda
  const filteredSummaries = useMemo(() => {
    if (!searchQuery.trim()) return playerSummaries;
    const q = searchQuery.toLowerCase();
    return playerSummaries.filter(
      (p) =>
        p.jugador_nombre.toLowerCase().includes(q) ||
        (p.dorsal && String(p.dorsal).includes(q)) ||
        p.motivo_estado.toLowerCase().includes(q),
    );
  }, [playerSummaries, searchQuery]);

  // Filtrar historial por fecha y tipo
  const filteredTimeline = useMemo(() => {
    return categoryCards.filter((c) => {
      if (selectedFecha !== 'Todas' && c.fecha_numero !== selectedFecha) return false;
      if (filterTipo !== 'todas' && c.tipo_tarjeta !== filterTipo) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !c.jugador_nombre.toLowerCase().includes(q) &&
          !c.partido.toLowerCase().includes(q) &&
          !(c.motivo && c.motivo.toLowerCase().includes(q))
        ) {
          return false;
        }
      }
      return true;
    });
  }, [categoryCards, selectedFecha, filterTipo, searchQuery]);

  // Métricas
  const stats = useMemo(() => {
    const totalAmarillas = categoryCards.filter((c) => c.tipo_tarjeta === 'amarilla').length;
    const totalRojas = categoryCards.filter((c) => c.tipo_tarjeta === 'roja').length;
    const enCapilla = playerSummaries.filter((p) => p.estado === 'en_capilla').length;
    const suspendidos = playerSummaries.filter((p) => p.estado === 'suspendido').length;
    return { totalAmarillas, totalRojas, enCapilla, suspendidos };
  }, [categoryCards, playerSummaries]);

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
        <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
      </div>
    );
  }

  return (
    <div className="fixture-sections animate-fade-in-up">
      {/* ── Encabezado y Métricas ── */}
      <div style={{ marginBottom: 'var(--space-6)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: 4 }}>
          <h2
            className="fixture-section-title"
            style={{ margin: 0, color: 'var(--color-primary)' }}
          >
            🟨🟥 Tarjetas y Situación Disciplinaria
          </h2>
        </div>
        <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
          Control oficial de amonestaciones y suspensiones para{' '}
          <strong>{activeCategory === 'Todas' ? 'todas las categorías' : activeCategory}</strong>
        </p>
      </div>

      {/* Tarjetas de Métricas */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 'var(--space-4)',
          marginBottom: 'var(--space-6)',
        }}
      >
        <div
          style={{
            background: 'var(--color-bg-card, #ffffff)',
            border: '1px solid var(--color-border)',
            borderLeft: '4px solid #eab308',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-4)',
          }}
        >
          <div
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--color-text-muted)',
              fontWeight: 700,
              textTransform: 'uppercase',
            }}
          >
            Tarjetas Amarillas
          </div>
          <div
            style={{ fontSize: 'var(--text-3xl)', fontWeight: 900, color: '#ca8a04', marginTop: 4 }}
          >
            {stats.totalAmarillas}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: 2 }}>
            Amonestaciones en el torneo
          </div>
        </div>

        <div
          style={{
            background: 'var(--color-bg-card, #ffffff)',
            border: '1px solid var(--color-border)',
            borderLeft: '4px solid #ef4444',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-4)',
          }}
        >
          <div
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--color-text-muted)',
              fontWeight: 700,
              textTransform: 'uppercase',
            }}
          >
            Tarjetas Rojas
          </div>
          <div
            style={{ fontSize: 'var(--text-3xl)', fontWeight: 900, color: '#dc2626', marginTop: 4 }}
          >
            {stats.totalRojas}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: 2 }}>
            Expulsiones registradas
          </div>
        </div>

        <div
          style={{
            background: 'var(--color-bg-card, #ffffff)',
            border: '1px solid var(--color-border)',
            borderLeft: '4px solid #f97316',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-4)',
          }}
        >
          <div
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--color-text-muted)',
              fontWeight: 700,
              textTransform: 'uppercase',
            }}
          >
            En riesgo (4 amarillas)
          </div>
          <div
            style={{ fontSize: 'var(--text-3xl)', fontWeight: 900, color: '#ea580c', marginTop: 4 }}
          >
            {stats.enCapilla}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: 2 }}>
            A 1 amonestación de suspensión
          </div>
        </div>

        <div
          style={{
            background: 'var(--color-bg-card, #ffffff)',
            border: '1px solid var(--color-border)',
            borderLeft: '4px solid #b91c1c',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-4)',
          }}
        >
          <div
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--color-text-muted)',
              fontWeight: 700,
              textTransform: 'uppercase',
            }}
          >
            Suspendidos
          </div>
          <div
            style={{ fontSize: 'var(--text-3xl)', fontWeight: 900, color: '#991b1b', marginTop: 4 }}
          >
            {stats.suspendidos}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: 2 }}>
            Inhabilitados para la próxima fecha
          </div>
        </div>
      </div>

      {/* ── Selector de Sub-vista y Buscador ── */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 'var(--space-3)',
          marginBottom: 'var(--space-4)',
        }}
      >
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button
            type="button"
            className={`btn btn-sm ${subView === 'acumuladas' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubView('acumuladas')}
            style={{ fontWeight: 700 }}
          >
            Tabla Acumulada por Jugador ({playerSummaries.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${subView === 'fechas' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubView('fechas')}
            style={{ fontWeight: 700 }}
          >
            Historial por Fecha ({categoryCards.length})
          </button>
        </div>

        {/* Buscador de Jugador */}
        <div style={{ position: 'relative', width: 220 }}>
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--color-text-muted)',
            }}
          />
          <input
            type="text"
            className="form-input"
            style={{ paddingLeft: 30, fontSize: 'var(--text-xs)', height: 34 }}
            placeholder="Buscar jugador..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* ── VISTA 1: TABLA ACUMULADA POR JUGADOR ── */}
      {subView === 'acumuladas' && (
        <div
          style={{
            background: 'var(--color-bg-card, #ffffff)',
            borderRadius: 'var(--radius-xl)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-sm)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: 'var(--space-3) var(--space-4)',
              borderBottom: '1px solid var(--color-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--color-surface-2, #f8fafc)',
            }}
          >
            <span
              style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--color-text)' }}
            >
              Acumulación Individual de Tarjetas
            </span>
            <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
              * 5 tarjetas amarillas implican 1 fecha de suspensión automática
            </span>
          </div>

          {filteredSummaries.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: 'var(--space-8)',
                color: 'var(--color-text-muted)',
              }}
            >
              No se registran tarjetas para la categoría seleccionada.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="standings-table">
                <thead>
                  <tr>
                    <th>Jugador</th>
                    <th style={{ textAlign: 'center', width: 70 }}>Dorsal</th>
                    <th style={{ textAlign: 'center', width: 100 }}>🟨 Amarillas</th>
                    <th style={{ textAlign: 'center', width: 90 }}>🟥 Rojas</th>
                    <th>Situación Disciplinaria</th>
                    <th style={{ textAlign: 'center', width: 80 }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSummaries.map((p) => {
                    const isSuspendido = p.estado === 'suspendido';
                    const isEnCapilla = p.estado === 'en_capilla';

                    return (
                      <tr
                        key={p.jugador_nombre}
                        className={`standings-tr ${isSuspendido ? 'standings-tr-canv' : ''}`}
                        style={{
                          background: isSuspendido
                            ? 'rgba(239, 68, 68, 0.05)'
                            : isEnCapilla
                              ? 'rgba(249, 115, 22, 0.05)'
                              : undefined,
                        }}
                      >
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: '50%',
                                background: isSuspendido
                                  ? '#ef4444'
                                  : isEnCapilla
                                    ? '#f97316'
                                    : 'var(--color-primary)',
                                color: '#fff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 800,
                                fontSize: '11px',
                                flexShrink: 0,
                              }}
                            >
                              {p.jugador_nombre.charAt(0)}
                            </div>
                            <div>
                              <strong style={{ display: 'block', fontSize: '0.92rem' }}>
                                {p.jugador_nombre}
                              </strong>
                              <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                                {p.equipo} {p.categoria ? `• ${p.categoria}` : ''}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td
                          style={{
                            textAlign: 'center',
                            fontWeight: 700,
                            color: 'var(--color-text-muted)',
                          }}
                        >
                          {p.dorsal ? `#${p.dorsal}` : '—'}
                        </td>

                        <td style={{ textAlign: 'center' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minWidth: 26,
                              height: 24,
                              padding: '0 6px',
                              borderRadius: 4,
                              background: '#fef08a',
                              color: '#854d0e',
                              fontWeight: 900,
                              fontSize: '12px',
                              border: '1px solid #eab308',
                            }}
                          >
                            {p.amarillas}
                          </span>
                        </td>

                        <td style={{ textAlign: 'center' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minWidth: 26,
                              height: 24,
                              padding: '0 6px',
                              borderRadius: 4,
                              background: p.rojas > 0 ? '#fee2e2' : '#f1f5f9',
                              color: p.rojas > 0 ? '#b91c1c' : '#94a3b8',
                              fontWeight: 900,
                              fontSize: '12px',
                              border: p.rojas > 0 ? '1px solid #ef4444' : '1px solid #e2e8f0',
                            }}
                          >
                            {p.rojas}
                          </span>
                        </td>

                        <td>
                          {isSuspendido ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '3px 8px',
                                borderRadius: 12,
                                background: '#fee2e2',
                                color: '#b91c1c',
                                fontWeight: 700,
                                fontSize: '11px',
                              }}
                            >
                              <AlertCircle size={13} /> {p.motivo_estado}
                            </span>
                          ) : isEnCapilla ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '3px 8px',
                                borderRadius: 12,
                                background: '#ffedd5',
                                color: '#c2410c',
                                fontWeight: 700,
                                fontSize: '11px',
                              }}
                            >
                              <AlertCircle size={13} /> En riesgo (4 amonestaciones)
                            </span>
                          ) : (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '3px 8px',
                                borderRadius: 12,
                                background: '#dcfce7',
                                color: '#15803d',
                                fontWeight: 600,
                                fontSize: '11px',
                              }}
                            >
                              <CheckCircle size={13} /> Habilitado
                            </span>
                          )}
                        </td>

                        <td style={{ textAlign: 'center', fontWeight: 800 }}>{p.total_tarjetas}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── VISTA 2: HISTORIAL CRONOLÓGICO POR FECHA ── */}
      {subView === 'fechas' && (
        <div>
          {/* Barra de Filtros */}
          <div
            style={{
              background: 'var(--color-bg-card, #ffffff)',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--color-border)',
              padding: 'var(--space-3) var(--space-4)',
              marginBottom: 'var(--space-4)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 'var(--space-3)',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <Filter size={14} color="var(--color-text-muted)" />
              <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700 }}>Fecha del Torneo:</span>
              <select
                className="admin-select"
                style={{ fontSize: 'var(--text-xs)', height: 32 }}
                value={selectedFecha}
                onChange={(e) => setSelectedFecha(e.target.value)}
              >
                <option value="Todas">Todas las fechas</option>
                {FECHAS_PRESET.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700 }}>Tipo:</span>
              <select
                className="admin-select"
                style={{ fontSize: 'var(--text-xs)', height: 32 }}
                value={filterTipo}
                onChange={(e) => setFilterTipo(e.target.value as 'todas' | 'amarilla' | 'roja')}
              >
                <option value="todas">Amarillas y Rojas</option>
                <option value="amarilla">Solo Amarillas</option>
                <option value="roja">Solo Rojas</option>
              </select>
            </div>
          </div>

          <div
            style={{
              background: 'var(--color-bg-card, #ffffff)',
              borderRadius: 'var(--radius-xl)',
              border: '1px solid var(--color-border)',
              boxShadow: 'var(--shadow-sm)',
              overflow: 'hidden',
            }}
          >
            {filteredTimeline.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: 'var(--space-8)',
                  color: 'var(--color-text-muted)',
                }}
              >
                No hay tarjetas registradas para los filtros aplicados.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="standings-table">
                  <thead>
                    <tr>
                      <th>Fecha / Partido</th>
                      <th>Jugador</th>
                      <th style={{ textAlign: 'center', width: 90 }}>Tarjeta</th>
                      <th style={{ textAlign: 'center', width: 70 }}>Minuto</th>
                      <th>Motivo / Informe</th>
                      <th>Situación</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTimeline.map((c) => {
                      const isRoja = c.tipo_tarjeta === 'roja';
                      return (
                        <tr key={c.id}>
                          <td>
                            <strong style={{ display: 'block', fontSize: 'var(--text-sm)' }}>
                              {c.fecha_numero}
                            </strong>
                            <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                              {c.partido} {c.fecha_partido ? `(${c.fecha_partido})` : ''}
                            </span>
                          </td>

                          <td>
                            <strong style={{ fontSize: 'var(--text-sm)' }}>
                              {c.jugador_nombre}
                            </strong>
                            {c.dorsal && (
                              <span
                                style={{
                                  fontSize: '11px',
                                  color: 'var(--color-text-muted)',
                                  display: 'block',
                                }}
                              >
                                Camiseta #{c.dorsal}
                              </span>
                            )}
                          </td>

                          <td style={{ textAlign: 'center' }}>
                            {isRoja ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  background: '#fee2e2',
                                  color: '#b91c1c',
                                  padding: '2px 8px',
                                  borderRadius: 4,
                                  fontWeight: 800,
                                  fontSize: '11px',
                                  border: '1px solid #ef4444',
                                }}
                              >
                                🟥 ROJA
                              </span>
                            ) : (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  background: '#fef08a',
                                  color: '#854d0e',
                                  padding: '2px 8px',
                                  borderRadius: 4,
                                  fontWeight: 800,
                                  fontSize: '11px',
                                  border: '1px solid #eab308',
                                }}
                              >
                                🟨 AMARILLA
                              </span>
                            )}
                          </td>

                          <td
                            style={{
                              textAlign: 'center',
                              fontWeight: 600,
                              color: 'var(--color-text-muted)',
                            }}
                          >
                            {c.minuto || '—'}
                          </td>

                          <td style={{ fontSize: '12px' }}>
                            {c.motivo || 'Infracción durante el partido'}
                          </td>

                          <td>
                            {isRoja ? (
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  background:
                                    c.estado_sancion === 'cumplida' ? '#dcfce7' : '#fee2e2',
                                  color: c.estado_sancion === 'cumplida' ? '#15803d' : '#b91c1c',
                                }}
                              >
                                {c.estado_sancion === 'cumplida'
                                  ? 'Sanción Cumplida'
                                  : `${c.sancion_fechas || 1} fecha(s) de suspensión`}
                              </span>
                            ) : (
                              <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                                Acumulativa
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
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
