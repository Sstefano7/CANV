import { describe, expect, it } from 'vitest';
import {
  convertTournamentsToStandings,
  INITIAL_TOURNAMENTS,
  isPublicTournamentCategory,
} from '../lib/tournamentService';

describe('actualización Reserva 2026', () => {
  it('refleja la tabla oficial y sus desempates', () => {
    const tournament = INITIAL_TOURNAMENTS.find(
      (item) => item.categoria === 'Reserva Sub-25',
    );
    const standings = convertTournamentsToStandings([tournament!]);

    expect(standings.map((team) => [team.equipo, team.pts, team.dg])).toEqual([
      ['El Silbido', 17, 7],
      ['Defensores del Sur', 17, 3],
      ['Itatí', 15, 5],
      ['Ateneo', 13, 1],
      ['Las Delicias', 12, 3],
      ['Las Flores', 12, -2],
      ['Talleres', 11, 2],
      ['Esc. Dieguito', 9, -3],
      ['Las Malvinas', 7, -2],
      ['C.A. Nueva Vizcaya', 7, -3],
      ['4 Hachazos', 3, -11],
    ]);
  });

  it('mantiene Pre-Veteranos fuera de la información pública hasta el inicio', () => {
    expect(isPublicTournamentCategory('Pre-Veteranos')).toBe(false);
    expect(isPublicTournamentCategory('Reserva (Sub 25)')).toBe(true);
  });
});
