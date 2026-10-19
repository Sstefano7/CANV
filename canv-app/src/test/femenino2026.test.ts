import { describe, expect, it } from 'vitest';
import {
  convertTournamentsToStandings,
  DEFAULT_SCORERS,
  INITIAL_TOURNAMENTS,
} from '../lib/tournamentService';
import { formatMatchDate, TBD_MATCH_DATE } from '../utils/dateUtils';

describe('actualización fútbol femenino 2026', () => {
  it('refleja la tabla única oficial de nueve partidos', () => {
    const tournament = INITIAL_TOURNAMENTS.find(
      (item) => item.categoria === 'Primera División Femenino',
    );

    expect(tournament).toMatchObject({
      nombre: 'Liga Federalense Femenina',
      formato: 'todos_contra_todos',
    });

    const standings = convertTournamentsToStandings([tournament!]);
    expect(standings.map((team) => [team.equipo, team.pts])).toEqual([
      ['Las Flores', 21],
      ['Defensores del Sur', 19],
      ['C.A. Nueva Vizcaya', 19],
      ['Las Delicias', 15],
      ['Itatí', 14],
      ['Las Malvinas', 10],
      ['Ateneo', 10],
      ['4 Hachazos', 7],
      ['Esc. Dieguito', 5],
      ['Talleres', 2],
    ]);
  });

  it('muestra las diez goleadoras y conserva los empates de posición', () => {
    const scorers = DEFAULT_SCORERS.filter(
      (item) => item.categoria === 'Primera División Femenino',
    );

    expect(scorers).toHaveLength(10);
    expect(scorers.slice(0, 3).map((item) => [item.jugador_nombre, item.goles])).toEqual([
      ['Romero Anabella Miriam', 11],
      ['Vidor Maira', 9],
      ['Larrosa Maria de los Angeles', 7],
    ]);
    expect(scorers.filter((item) => item.posicion === 4)).toHaveLength(3);
  });

  it('presenta los partidos sin fecha como pendientes de definición', () => {
    expect(formatMatchDate(TBD_MATCH_DATE)).toBe('Fecha y horario a definir');
  });
});
