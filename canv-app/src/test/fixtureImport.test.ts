import { describe, expect, it } from 'vitest';
import { parseFixtureImport, toHomeAwayScore, toMatchGoals } from '../lib/fixtureImport';
import { primeraDivision2026CanvImport } from '../data/primeraDivision2026CanvImport';

describe('parseFixtureImport', () => {
  it('acepta las tres categorías con datos explícitos', () => {
    const result = parseFixtureImport(
      JSON.stringify({
        partidos: [
          {
            categoria: 'Primera División',
            fecha: '2026-04-12',
            rival: 'Ateneo',
            resultado: '2-1',
            goles: [{ jugador: 'Juan Pérez', equipo: 'canv' }],
          },
          {
            categoria: 'Reserva Sub-25',
            fecha: '2026-04-12',
            rival: 'Defensores',
            resultado: '0-0',
          },
          {
            categoria: 'Primera Femenino',
            fecha: '2026-04-13',
            rival: 'Talleres',
            resultado: '1-2',
          },
        ],
      }),
    );

    expect(result.errors).toEqual([]);
    expect(result.rows.map((row) => row.categoria)).toEqual([
      'Primera División',
      'Reserva Sub-25',
      'Primera División Femenino',
    ]);
    expect(toMatchGoals(result.rows[0].goles, 'canv')).toEqual([
      { player: 'Juan Pérez', minute: undefined, is_canv: true },
    ]);
  });

  it('bloquea Pre-Veteranos para no asignar resultados inexistentes', () => {
    const result = parseFixtureImport(
      JSON.stringify([
        {
          categoria: 'Pre-Veteranos',
          fecha: '2026-04-12',
          rival: 'Ateneo',
          resultado: '2-1',
        },
      ]),
    );

    expect(result.rows).toEqual([]);
    expect(result.errors.join(' ')).toMatch(/Pre-Veteranos no se importa/);
  });

  it('rechaza partidos sin categoría o resultado verificable', () => {
    const result = parseFixtureImport(
      JSON.stringify([
        {
          categoria: 'Primera División',
          fecha: '12/04/2026',
          rival: 'Ateneo',
          resultado: 'Ganó CANV',
        },
      ]),
    );

    expect(result.errors).toHaveLength(2);
  });

  it('deja listo el lote inicial de los diez partidos de Nueva Vizcaya', () => {
    const result = parseFixtureImport(JSON.stringify({ partidos: primeraDivision2026CanvImport }));

    expect(result.errors).toEqual([]);
    expect(result.rows).toHaveLength(10);
    expect(result.rows[5]).toMatchObject({ fecha: '2026-06-07', hora: '13:30' });
    expect(result.rows[9].tarjetas).toEqual([
      {
        jugador: 'Rodrigo Schneider',
        tipo: 'roja',
        equipo: 'canv',
        minuto: undefined,
        motivo: undefined,
        sancion_fechas: undefined,
      },
    ]);
  });

  it('persiste el marcador en orientación local-visitante', () => {
    expect(toHomeAwayScore({ resultado: '3-1', localia: 'visitante' })).toEqual({
      homeScore: 1,
      awayScore: 3,
    });
    expect(toHomeAwayScore({ resultado: '2-1', localia: 'local' })).toEqual({
      homeScore: 2,
      awayScore: 1,
    });
  });
});
