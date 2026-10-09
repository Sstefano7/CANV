export interface LeagueResult {
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
}

export interface LeagueStanding {
  nombre: string;
  es_canv: boolean;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
  dg: number;
  pts: number;
}

/** Resultados oficiales de Primera División, fechas 1 a 11. */
export const primeraDivision2026Results: LeagueResult[] = [
  { home: 'Dieguito', away: 'C.A. Nueva Vizcaya', homeScore: 3, awayScore: 3 },
  { home: 'Las Delicias', away: 'El Silbido', homeScore: 0, awayScore: 2 },
  { home: 'Malvinas', away: '4 Hachazos', homeScore: 1, awayScore: 1 },
  { home: 'Defensores', away: 'Las Flores', homeScore: 3, awayScore: 0 },
  { home: 'Itatí', away: 'Talleres', homeScore: 1, awayScore: 0 },
  { home: 'C.A. Nueva Vizcaya', away: 'Itatí', homeScore: 1, awayScore: 0 },
  { home: 'Talleres', away: 'Las Delicias', homeScore: 3, awayScore: 1 },
  { home: 'El Silbido', away: '4 Hachazos', homeScore: 5, awayScore: 1 },
  { home: 'Las Flores', away: 'Dieguito', homeScore: 0, awayScore: 1 },
  { home: 'Ateneo', away: 'Defensores', homeScore: 2, awayScore: 1 },
  { home: 'Itatí', away: 'Las Flores', homeScore: 0, awayScore: 2 },
  { home: '4 Hachazos', away: 'Talleres', homeScore: 0, awayScore: 2 },
  { home: 'Las Delicias', away: 'C.A. Nueva Vizcaya', homeScore: 2, awayScore: 3 },
  { home: 'Dieguito', away: 'Ateneo', homeScore: 1, awayScore: 0 },
  { home: 'Malvinas', away: 'El Silbido', homeScore: 0, awayScore: 0 },
  { home: 'Ateneo', away: 'Itatí', homeScore: 0, awayScore: 2 },
  { home: 'Talleres', away: 'Malvinas', homeScore: 1, awayScore: 0 },
  { home: 'Las Flores', away: 'Las Delicias', homeScore: 0, awayScore: 1 },
  { home: 'C.A. Nueva Vizcaya', away: '4 Hachazos', homeScore: 2, awayScore: 2 },
  { home: 'Defensores', away: 'Dieguito', homeScore: 0, awayScore: 0 },
  { home: 'Ateneo', away: 'Las Delicias', homeScore: 1, awayScore: 0 },
  { home: 'Malvinas', away: 'C.A. Nueva Vizcaya', homeScore: 0, awayScore: 1 },
  { home: '4 Hachazos', away: 'Las Flores', homeScore: 1, awayScore: 2 },
  { home: 'Itatí', away: 'Defensores', homeScore: 0, awayScore: 0 },
  { home: 'Talleres', away: 'El Silbido', homeScore: 3, awayScore: 3 },
  { home: 'Las Flores', away: 'Malvinas', homeScore: 2, awayScore: 2 },
  { home: 'Ateneo', away: '4 Hachazos', homeScore: 3, awayScore: 0 },
  { home: 'Defensores', away: 'Las Delicias', homeScore: 2, awayScore: 0 },
  { home: 'C.A. Nueva Vizcaya', away: 'El Silbido', homeScore: 1, awayScore: 0 },
  { home: 'Dieguito', away: 'Itatí', homeScore: 0, awayScore: 0 },
  { home: 'Las Delicias', away: 'Dieguito', homeScore: 1, awayScore: 2 },
  { home: '4 Hachazos', away: 'Defensores', homeScore: 0, awayScore: 2 },
  { home: 'Malvinas', away: 'Ateneo', homeScore: 2, awayScore: 1 },
  { home: 'Talleres', away: 'C.A. Nueva Vizcaya', homeScore: 1, awayScore: 3 },
  { home: 'El Silbido', away: 'Las Flores', homeScore: 2, awayScore: 1 },
  { home: 'Dieguito', away: '4 Hachazos', homeScore: 2, awayScore: 1 },
  { home: 'Defensores', away: 'Malvinas', homeScore: 2, awayScore: 1 },
  { home: 'Itatí', away: 'Las Delicias', homeScore: 0, awayScore: 0 },
  { home: 'Las Flores', away: 'Talleres', homeScore: 3, awayScore: 3 },
  { home: 'Ateneo', away: 'El Silbido', homeScore: 1, awayScore: 1 },
  { home: 'Talleres', away: 'Ateneo', homeScore: 0, awayScore: 2 },
  { home: 'Malvinas', away: 'Dieguito', homeScore: 1, awayScore: 1 },
  { home: '4 Hachazos', away: 'Itatí', homeScore: 0, awayScore: 0 },
  { home: 'C.A. Nueva Vizcaya', away: 'Las Flores', homeScore: 1, awayScore: 1 },
  { home: 'El Silbido', away: 'Defensores', homeScore: 2, awayScore: 3 },
  { home: 'Itatí', away: 'Malvinas', homeScore: 2, awayScore: 2 },
  { home: 'El Silbido', away: 'Dieguito', homeScore: 2, awayScore: 2 },
  { home: '4 Hachazos', away: 'Las Delicias', homeScore: 0, awayScore: 4 },
  { home: 'Defensores', away: 'Talleres', homeScore: 1, awayScore: 2 },
  { home: 'Ateneo', away: 'C.A. Nueva Vizcaya', homeScore: 1, awayScore: 1 },
  { home: 'Las Flores', away: 'Ateneo', homeScore: 2, awayScore: 3 },
  { home: 'El Silbido', away: 'Itatí', homeScore: 0, awayScore: 3 },
  { home: 'Malvinas', away: 'Las Delicias', homeScore: 0, awayScore: 1 },
  { home: 'Talleres', away: 'Dieguito', homeScore: 0, awayScore: 0 },
  { home: 'C.A. Nueva Vizcaya', away: 'Defensores', homeScore: 0, awayScore: 0 },
];

export function calculateLeagueStandings(results: LeagueResult[]): LeagueStanding[] {
  const teams = new Map<string, LeagueStanding>();

  const getTeam = (nombre: string) => {
    const existing = teams.get(nombre);
    if (existing) return existing;
    const team: LeagueStanding = {
      nombre,
      es_canv: nombre === 'C.A. Nueva Vizcaya',
      pj: 0,
      pg: 0,
      pe: 0,
      pp: 0,
      gf: 0,
      gc: 0,
      dg: 0,
      pts: 0,
    };
    teams.set(nombre, team);
    return team;
  };

  for (const result of results) {
    const home = getTeam(result.home);
    const away = getTeam(result.away);
    home.pj += 1;
    away.pj += 1;
    home.gf += result.homeScore;
    home.gc += result.awayScore;
    away.gf += result.awayScore;
    away.gc += result.homeScore;

    if (result.homeScore > result.awayScore) {
      home.pg += 1;
      away.pp += 1;
      home.pts += 3;
    } else if (result.homeScore < result.awayScore) {
      away.pg += 1;
      home.pp += 1;
      away.pts += 3;
    } else {
      home.pe += 1;
      away.pe += 1;
      home.pts += 1;
      away.pts += 1;
    }
  }

  return [...teams.values()]
    .map((team) => ({ ...team, dg: team.gf - team.gc }))
    .sort((left, right) =>
      right.pts - left.pts || right.dg - left.dg || right.gf - left.gf || left.nombre.localeCompare(right.nombre),
    );
}

export const primeraDivision2026Standings = calculateLeagueStandings(primeraDivision2026Results);
