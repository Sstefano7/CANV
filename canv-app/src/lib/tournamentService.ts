import { db } from './db';

export interface MatchGoal {
  player: string;
  minute?: string;
  is_canv: boolean;
  player_id?: string;
}

export interface MatchScorersData {
  canv_goals: MatchGoal[];
  opponent_goals: MatchGoal[];
  notes?: string;
}

export interface StandingRow {
  id: string;
  posicion: number;
  equipo: string;
  logo_url?: string;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
  dg: number;
  pts: number;
  es_canv?: boolean;
  categoria: string;
  torneo: string;
}

export interface ScorerRow {
  id: string;
  posicion: number;
  jugador_nombre: string;
  jugador_id?: string;
  equipo: string;
  equipo_logo_url?: string;
  foto_url?: string;
  goles: number;
  partidos: number;
  es_canv?: boolean;
  categoria: string;
  torneo: string;
}

// ============================================================
// PARSEO Y SERIALIZACIÓN DE GOLEADORES DE UN PARTIDO
// ============================================================
export function parseMatchScorers(notes?: string | null): MatchScorersData {
  if (!notes || !notes.trim()) {
    return { canv_goals: [], opponent_goals: [], notes: '' };
  }

  // Si contiene JSON estructurado
  try {
    const parsed = JSON.parse(notes);
    if (parsed && (Array.isArray(parsed.canv_goals) || Array.isArray(parsed.opponent_goals))) {
      return {
        canv_goals: parsed.canv_goals || [],
        opponent_goals: parsed.opponent_goals || [],
        notes: parsed.notes || '',
      };
    }
  } catch {
    // Si es texto plano clásico, extraer como observación
  }

  return {
    canv_goals: [],
    opponent_goals: [],
    notes: notes.trim(),
  };
}

export function serializeMatchScorers(data: MatchScorersData): string {
  const payload = {
    canv_goals: data.canv_goals || [],
    opponent_goals: data.opponent_goals || [],
    notes: (data.notes || '').trim(),
  };
  return JSON.stringify(payload);
}

// ============================================================
// DATOS PREDETERMINADOS (FALLBACK) PARA POSICIONES Y GOLEADORES
// ============================================================
export const DEFAULT_STANDINGS: StandingRow[] = [
  // --- Primera División Masculino ---
  {
    id: 'primera-canv',
    posicion: 1,
    equipo: 'C.A. Nueva Vizcaya',
    logo_url: '/escudo.png',
    pj: 8,
    pg: 6,
    pe: 2,
    pp: 0,
    gf: 18,
    gc: 6,
    dg: 12,
    pts: 20,
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'primera-crespo',
    posicion: 2,
    equipo: 'Atlético Crespo',
    pj: 8,
    pg: 5,
    pe: 1,
    pp: 2,
    gf: 14,
    gc: 8,
    dg: 6,
    pts: 16,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'primera-defensores',
    posicion: 3,
    equipo: 'Defensores del Norte',
    pj: 8,
    pg: 4,
    pe: 2,
    pp: 2,
    gf: 12,
    gc: 8,
    dg: 4,
    pts: 14,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'primera-sportivo',
    posicion: 4,
    equipo: 'Sportivo Belgrano',
    pj: 8,
    pg: 3,
    pe: 3,
    pp: 2,
    gf: 10,
    gc: 9,
    dg: 1,
    pts: 12,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'primera-union',
    posicion: 5,
    equipo: 'Unión Federalense',
    pj: 8,
    pg: 3,
    pe: 1,
    pp: 4,
    gf: 9,
    gc: 12,
    dg: -3,
    pts: 10,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'primera-deportivo',
    posicion: 6,
    equipo: 'Deportivo Federal',
    pj: 8,
    pg: 2,
    pe: 2,
    pp: 4,
    gf: 8,
    gc: 13,
    dg: -5,
    pts: 8,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'primera-feliciano',
    posicion: 7,
    equipo: 'Atlético Feliciano',
    pj: 8,
    pg: 1,
    pe: 3,
    pp: 4,
    gf: 7,
    gc: 13,
    dg: -6,
    pts: 6,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'primera-talleres',
    posicion: 8,
    equipo: 'Talleres Federal',
    pj: 8,
    pg: 1,
    pe: 0,
    pp: 7,
    gf: 5,
    gc: 14,
    dg: -9,
    pts: 3,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },

  // --- Reserva (Sub 25) ---
  {
    id: 'reserva-canv',
    posicion: 1,
    equipo: 'C.A. Nueva Vizcaya',
    logo_url: '/escudo.png',
    pj: 7,
    pg: 5,
    pe: 2,
    pp: 0,
    gf: 15,
    gc: 5,
    dg: 10,
    pts: 17,
    es_canv: true,
    categoria: 'Reserva (Sub 25)',
    torneo: 'Torneo Oficial Reserva 2026',
  },
  {
    id: 'reserva-sportivo',
    posicion: 2,
    equipo: 'Sportivo Belgrano',
    pj: 7,
    pg: 4,
    pe: 2,
    pp: 1,
    gf: 12,
    gc: 7,
    dg: 5,
    pts: 14,
    categoria: 'Reserva (Sub 25)',
    torneo: 'Torneo Oficial Reserva 2026',
  },
  {
    id: 'reserva-crespo',
    posicion: 3,
    equipo: 'Atlético Crespo',
    pj: 7,
    pg: 4,
    pe: 1,
    pp: 2,
    gf: 11,
    gc: 8,
    dg: 3,
    pts: 13,
    categoria: 'Reserva (Sub 25)',
    torneo: 'Torneo Oficial Reserva 2026',
  },
  {
    id: 'reserva-union',
    posicion: 4,
    equipo: 'Unión Federalense',
    pj: 7,
    pg: 2,
    pe: 2,
    pp: 3,
    gf: 8,
    gc: 10,
    dg: -2,
    pts: 8,
    categoria: 'Reserva (Sub 25)',
    torneo: 'Torneo Oficial Reserva 2026',
  },

  // --- Fútbol Femenino ---
  {
    id: 'fem-canv',
    posicion: 1,
    equipo: 'C.A. Nueva Vizcaya',
    logo_url: '/escudo.png',
    pj: 6,
    pg: 5,
    pe: 1,
    pp: 0,
    gf: 16,
    gc: 4,
    dg: 12,
    pts: 16,
    es_canv: true,
    categoria: 'Primera División Femenino',
    torneo: 'Torneo Apertura Femenino 2026',
  },
  {
    id: 'fem-union',
    posicion: 2,
    equipo: 'Unión Federalense',
    pj: 6,
    pg: 4,
    pe: 1,
    pp: 1,
    gf: 13,
    gc: 6,
    dg: 7,
    pts: 13,
    categoria: 'Primera División Femenino',
    torneo: 'Torneo Apertura Femenino 2026',
  },
  {
    id: 'fem-crespo',
    posicion: 3,
    equipo: 'Atlético Crespo',
    pj: 6,
    pg: 3,
    pe: 0,
    pp: 3,
    gf: 9,
    gc: 9,
    dg: 0,
    pts: 9,
    categoria: 'Primera División Femenino',
    torneo: 'Torneo Apertura Femenino 2026',
  },
  {
    id: 'fem-feliciano',
    posicion: 4,
    equipo: 'Atlético Feliciano',
    pj: 6,
    pg: 1,
    pe: 1,
    pp: 4,
    gf: 5,
    gc: 14,
    dg: -9,
    pts: 4,
    categoria: 'Primera División Femenino',
    torneo: 'Torneo Apertura Femenino 2026',
  },
];

export const DEFAULT_SCORERS: ScorerRow[] = [
  // Primera División
  {
    id: 'sc-1',
    posicion: 1,
    jugador_nombre: 'Matías Benítez',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 7,
    partidos: 8,
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-2',
    posicion: 2,
    jugador_nombre: 'Franco Ramírez',
    equipo: 'Atlético Crespo',
    goles: 6,
    partidos: 8,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-3',
    posicion: 3,
    jugador_nombre: 'Juan Gómez',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 5,
    partidos: 7,
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-4',
    posicion: 4,
    jugador_nombre: 'Rodrigo Sosa',
    equipo: 'Defensores del Norte',
    goles: 5,
    partidos: 8,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-5',
    posicion: 5,
    jugador_nombre: 'Lucas Albornoz',
    equipo: 'Sportivo Belgrano',
    goles: 4,
    partidos: 7,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-6',
    posicion: 6,
    jugador_nombre: 'Tomás Díaz',
    equipo: 'Unión Federalense',
    goles: 4,
    partidos: 8,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-7',
    posicion: 7,
    jugador_nombre: 'Agustín Fernández',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 3,
    partidos: 6,
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },

  // Reserva (Sub 25)
  {
    id: 'sc-res-1',
    posicion: 1,
    jugador_nombre: 'Enzo Romero',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 6,
    partidos: 7,
    es_canv: true,
    categoria: 'Reserva (Sub 25)',
    torneo: 'Torneo Oficial Reserva 2026',
  },
  {
    id: 'sc-res-2',
    posicion: 2,
    jugador_nombre: 'Ignacio Morales',
    equipo: 'Sportivo Belgrano',
    goles: 5,
    partidos: 6,
    categoria: 'Reserva (Sub 25)',
    torneo: 'Torneo Oficial Reserva 2026',
  },
  {
    id: 'sc-res-3',
    posicion: 3,
    jugador_nombre: 'Facundo Maidana',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 4,
    partidos: 7,
    es_canv: true,
    categoria: 'Reserva (Sub 25)',
    torneo: 'Torneo Oficial Reserva 2026',
  },

  // Fútbol Femenino
  {
    id: 'sc-fem-1',
    posicion: 1,
    jugador_nombre: 'Florencia Acosta',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 7,
    partidos: 6,
    es_canv: true,
    categoria: 'Primera División Femenino',
    torneo: 'Torneo Apertura Femenino 2026',
  },
  {
    id: 'sc-fem-2',
    posicion: 2,
    jugador_nombre: 'Camila Villalba',
    equipo: 'Unión Federalense',
    goles: 5,
    partidos: 6,
    categoria: 'Primera División Femenino',
    torneo: 'Torneo Apertura Femenino 2026',
  },
  {
    id: 'sc-fem-3',
    posicion: 3,
    jugador_nombre: 'Milagros Vega',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 4,
    partidos: 5,
    es_canv: true,
    categoria: 'Primera División Femenino',
    torneo: 'Torneo Apertura Femenino 2026',
  },
];

// ============================================================
// SERVICIOS DB CON PERSISTENCIA EN SYSTEM_SETTINGS
// ============================================================
const STANDINGS_KEY = 'fixture_posiciones';
const SCORERS_KEY = 'fixture_goleadores';

export async function fetchStandings(): Promise<StandingRow[]> {
  try {
    const { data } = await db
      .from('system_settings')
      .select('*')
      .eq('key', STANDINGS_KEY)
      .maybeSingle();

    if (data && data.value && Array.isArray(data.value) && data.value.length > 0) {
      return data.value;
    }
  } catch (err) {
    console.warn('Usando posiciones por defecto:', err);
  }
  return DEFAULT_STANDINGS;
}

export async function persistStandings(standings: StandingRow[]): Promise<boolean> {
  try {
    const { data: existing } = await db
      .from('system_settings')
      .select('key')
      .eq('key', STANDINGS_KEY)
      .maybeSingle();

    if (existing) {
      const { error } = await db
        .from('system_settings')
        .update({ value: standings, updated_at: new Date().toISOString() })
        .eq('key', STANDINGS_KEY);
      return !error;
    } else {
      const { error } = await db
        .from('system_settings')
        .insert({ key: STANDINGS_KEY, value: standings, updated_at: new Date().toISOString() });
      return !error;
    }
  } catch (err) {
    console.error('Error al guardar tabla de posiciones:', err);
    return false;
  }
}

export async function fetchScorers(): Promise<ScorerRow[]> {
  try {
    const { data } = await db
      .from('system_settings')
      .select('*')
      .eq('key', SCORERS_KEY)
      .maybeSingle();

    if (data && data.value && Array.isArray(data.value) && data.value.length > 0) {
      return data.value;
    }
  } catch (err) {
    console.warn('Usando goleadores por defecto:', err);
  }
  return DEFAULT_SCORERS;
}

export async function persistScorers(scorers: ScorerRow[]): Promise<boolean> {
  try {
    const { data: existing } = await db
      .from('system_settings')
      .select('key')
      .eq('key', SCORERS_KEY)
      .maybeSingle();

    if (existing) {
      const { error } = await db
        .from('system_settings')
        .update({ value: scorers, updated_at: new Date().toISOString() })
        .eq('key', SCORERS_KEY);
      return !error;
    } else {
      const { error } = await db
        .from('system_settings')
        .insert({ key: SCORERS_KEY, value: scorers, updated_at: new Date().toISOString() });
      return !error;
    }
  } catch (err) {
    console.error('Error al guardar tabla de goleadores:', err);
    return false;
  }
}
