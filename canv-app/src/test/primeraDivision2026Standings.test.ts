import { describe, expect, it } from 'vitest';
import {
  calculateLeagueStandings,
  primeraDivision2026Results,
  primeraDivision2026Standings,
} from '../data/primeraDivision2026Standings';

describe('primeraDivision2026Standings', () => {
  it('calcula la tabla general completa con los 55 partidos de las primeras once fechas', () => {
    expect(primeraDivision2026Results).toHaveLength(55);
    expect(primeraDivision2026Standings).toHaveLength(11);
    expect(primeraDivision2026Standings[0]).toMatchObject({
      nombre: 'C.A. Nueva Vizcaya',
      pj: 10,
      pg: 5,
      pe: 5,
      pp: 0,
      gf: 16,
      gc: 10,
      dg: 6,
      pts: 20,
    });
  });

  it('mantiene consistencia entre partidos jugados, resultados y goles', () => {
    const standings = calculateLeagueStandings(primeraDivision2026Results);
    const totals = standings.reduce(
      (sum, team) => ({
        pj: sum.pj + team.pj,
        pg: sum.pg + team.pg,
        pe: sum.pe + team.pe,
        pp: sum.pp + team.pp,
        gf: sum.gf + team.gf,
        gc: sum.gc + team.gc,
      }),
      { pj: 0, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0 },
    );

    expect(totals.pj).toBe(110);
    expect(totals.pg).toBe(totals.pp);
    expect(totals.gf).toBe(totals.gc);
    expect(totals.pe % 2).toBe(0);
  });
});
