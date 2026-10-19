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

export type TournamentFormat =
  'todos_contra_todos' | 'fase_regular_final' | 'fase_grupos' | 'playoffs';

export const FORMAT_PRESETS = [
  {
    id: 'todos_contra_todos' as TournamentFormat,
    label: 'Liga / Todos contra Todos (Tabla Única)',
    defaultRule: 'Los 4 primeros clasifican a Play-offs / Semifinales',
    defaultClasificados: 4,
    description: 'Torneo regular donde todos los clubes compiten en una misma tabla.',
  },
  {
    id: 'fase_regular_final' as TournamentFormat,
    label: 'Fase Regular + Final Directa',
    defaultRule: 'El 1° de la tabla general clasifica directamente a la Final',
    defaultClasificados: 1,
    description: 'El puntero de la fase regular asegura su lugar en la Gran Final del campeonato.',
  },
  {
    id: 'fase_grupos' as TournamentFormat,
    label: 'Fase de Grupos (Zonas A y B)',
    defaultRule: 'El 1° y 2° de cada zona clasifican a Semifinales',
    defaultClasificados: 2,
    description: 'Equipos divididos en zonas o grupos independientes con tablas separadas.',
  },
  {
    id: 'playoffs' as TournamentFormat,
    label: 'Play-offs / Eliminación Directa',
    defaultRule: 'Cruces directos de ida y vuelta',
    defaultClasificados: 2,
    description: 'Cuartos de final, semifinales y final.',
  },
] as const;

export const SCORERS_DISPLAY_OPTIONS = [
  { value: 10, label: 'Top 10 Goleadores (Recomendado)' },
  { value: 5, label: 'Top 5 Goleadores' },
  { value: 15, label: 'Top 15 Goleadores' },
  { value: 20, label: 'Top 20 Goleadores' },
  { value: 0, label: 'Mostrar Todos los Goleadores' },
];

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
  grupo?: string;
  categoria: string;
  torneo: string;
  formato?: TournamentFormat;
  reglas_clasificacion?: string;
  cantidad_clasificados?: number;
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

export interface TournamentTeam {
  id: string;
  nombre: string;
  logo_url?: string;
  es_canv: boolean;
  grupo?: string;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
  dg: number;
  pts: number;
}

export interface Tournament {
  id: string;
  nombre: string;
  temporada: string;
  categoria: string;
  is_active: boolean;
  formato?: TournamentFormat;
  reglas_clasificacion?: string;
  cantidad_clasificados?: number;
  grupos?: string[];
  mostrar_goleadores_top?: number;
  equipos: TournamentTeam[];
  created_at: string;
  updated_at: string;
}

// ============================================================
// NORMALIZACIÓN DE CATEGORÍAS
// ============================================================
export const TOURNAMENT_CATEGORIES = [
  'Primera División',
  'Reserva Sub-25',
  'Primera División Femenino',
  'Pre-Veteranos',
] as const;

const PUBLIC_TOURNAMENT_CATEGORIES = TOURNAMENT_CATEGORIES.filter(
  (category) => category !== 'Pre-Veteranos',
);

export function isPublicTournamentCategory(category?: string | null): boolean {
  return PUBLIC_TOURNAMENT_CATEGORIES.some((publicCategory) =>
    isSameCategory(category, publicCategory),
  );
}

export function normalizeCategory(cat?: string | null): string {
  if (!cat) return '';
  const s = cat.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (s.includes('femenin')) return 'Primera División Femenino';
  if (s.includes('reserva') || s.includes('sub25')) return 'Reserva Sub-25';
  if (s.includes('preveteran') || s.includes('veteran')) return 'Pre-Veteranos';
  if (s.includes('primera')) return 'Primera División';
  return cat.trim();
}

export function isSameCategory(catA?: string | null, catB?: string | null): boolean {
  if (!catA || !catB) return false;
  return normalizeCategory(catA) === normalizeCategory(catB);
}

// ============================================================
// PARSEO Y SERIALIZACIÓN DE GOLEADORES DE UN PARTIDO
// ============================================================
export function parseMatchScorers(notes?: string | null): MatchScorersData {
  if (!notes || !notes.trim()) {
    return { canv_goals: [], opponent_goals: [], notes: '' };
  }

  try {
    const parsed = JSON.parse(notes);
    if (parsed && (Array.isArray(parsed.canv_goals) || Array.isArray(parsed.opponent_goals))) {
      return {
        canv_goals: parsed.canv_goals || [],
        opponent_goals: parsed.opponent_goals || [],
        notes: parsed.notes || '',
      };
    }
  } catch (err) {
    // Las notas no son JSON: se conservan como texto plano más abajo.
    console.warn('parseMatchScorers: notas con formato no JSON, se usa texto plano.', err);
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
// EQUIPOS Y TORNEOS PREDETERMINADOS (FALLBACK Y BASE INICIAL)
// ============================================================
export const INITIAL_TOURNAMENTS: Tournament[] = [
  {
    id: 'torneo-primera-2026',
    nombre: 'Liga Federalense de Fútbol',
    temporada: '2026',
    categoria: 'Primera División',
    is_active: true,
    formato: 'fase_regular_final',
    reglas_clasificacion:
      'El 1° de la Fase Regular clasifica directo a la Gran Final; del 2° al 4° disputan la semifinal del Reducido',
    cantidad_clasificados: 1,
    mostrar_goleadores_top: 10,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    equipos: [
      {
        id: 'eq-p-1',
        nombre: 'C.A. Nueva Vizcaya',
        logo_url: '/escudo.png',
        es_canv: true,
        pj: 8,
        pg: 6,
        pe: 2,
        pp: 0,
        gf: 18,
        gc: 6,
        dg: 12,
        pts: 20,
      },
      {
        id: 'eq-p-2',
        nombre: 'Defensores',
        logo_url: '/images/escudos/Defensores.png',
        es_canv: false,
        pj: 8,
        pg: 5,
        pe: 1,
        pp: 2,
        gf: 15,
        gc: 8,
        dg: 7,
        pts: 16,
      },
      {
        id: 'eq-p-3',
        nombre: 'El Silbido',
        logo_url: '/images/escudos/el-silbido.png',
        es_canv: false,
        pj: 8,
        pg: 4,
        pe: 2,
        pp: 2,
        gf: 13,
        gc: 9,
        dg: 4,
        pts: 14,
      },
      {
        id: 'eq-p-4',
        nombre: 'Talleres',
        logo_url: '/images/escudos/Talleres.png',
        es_canv: false,
        pj: 8,
        pg: 3,
        pe: 3,
        pp: 2,
        gf: 11,
        gc: 9,
        dg: 2,
        pts: 12,
      },
      {
        id: 'eq-p-5',
        nombre: 'Dieguito',
        logo_url: '/images/escudos/Dieguito.png',
        es_canv: false,
        pj: 8,
        pg: 3,
        pe: 1,
        pp: 4,
        gf: 10,
        gc: 12,
        dg: -2,
        pts: 10,
      },
      {
        id: 'eq-p-6',
        nombre: 'Ateneo',
        logo_url: '/images/escudos/Ateneo.png',
        es_canv: false,
        pj: 8,
        pg: 2,
        pe: 2,
        pp: 4,
        gf: 9,
        gc: 13,
        dg: -4,
        pts: 8,
      },
      {
        id: 'eq-p-7',
        nombre: '4 Hachazos',
        logo_url: '/images/escudos/4-hachazos.png',
        es_canv: false,
        pj: 8,
        pg: 2,
        pe: 1,
        pp: 5,
        gf: 8,
        gc: 13,
        dg: -5,
        pts: 7,
      },
      {
        id: 'eq-p-8',
        nombre: 'Las Flores',
        logo_url: '/images/escudos/las-flores.png',
        es_canv: false,
        pj: 8,
        pg: 2,
        pe: 0,
        pp: 6,
        gf: 8,
        gc: 14,
        dg: -6,
        pts: 6,
      },
      {
        id: 'eq-p-9',
        nombre: 'Malvinas',
        logo_url: '/images/escudos/Malvinas.png',
        es_canv: false,
        pj: 8,
        pg: 1,
        pe: 2,
        pp: 5,
        gf: 6,
        gc: 12,
        dg: -6,
        pts: 5,
      },
      {
        id: 'eq-p-10',
        nombre: 'Itatí',
        logo_url: '/images/escudos/Itati.png',
        es_canv: false,
        pj: 8,
        pg: 1,
        pe: 1,
        pp: 6,
        gf: 5,
        gc: 13,
        dg: -8,
        pts: 4,
      },
      {
        id: 'eq-p-11',
        nombre: 'Las Delicias',
        logo_url: '/images/escudos/las-delicias.png',
        es_canv: false,
        pj: 8,
        pg: 1,
        pe: 1,
        pp: 6,
        gf: 4,
        gc: 14,
        dg: -10,
        pts: 4,
      },
    ],
  },
  {
    id: 'torneo-reserva-2026',
    nombre: 'Torneo Oficial Reserva Sub-25',
    temporada: '2026',
    categoria: 'Reserva Sub-25',
    is_active: true,
    formato: 'todos_contra_todos',
    reglas_clasificacion: 'Los 4 primeros clasifican a Play-offs / Semifinales',
    cantidad_clasificados: 4,
    mostrar_goleadores_top: 10,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    equipos: [
      {
        id: 'eq-r-1',
        nombre: 'El Silbido',
        logo_url: '/images/escudos/el-silbido.png',
        es_canv: false,
        pj: 8,
        pg: 5,
        pe: 2,
        pp: 1,
        gf: 14,
        gc: 7,
        dg: 7,
        pts: 17,
      },
      {
        id: 'eq-r-2',
        nombre: 'Defensores del Sur',
        logo_url: '/images/escudos/Defensores.png',
        es_canv: false,
        pj: 8,
        pg: 5,
        pe: 2,
        pp: 1,
        gf: 11,
        gc: 8,
        dg: 3,
        pts: 17,
      },
      {
        id: 'eq-r-3',
        nombre: 'Itatí',
        logo_url: '/images/escudos/Itati.png',
        es_canv: false,
        pj: 8,
        pg: 4,
        pe: 3,
        pp: 1,
        gf: 10,
        gc: 5,
        dg: 5,
        pts: 15,
      },
      {
        id: 'eq-r-4',
        nombre: 'Ateneo',
        logo_url: '/images/escudos/Ateneo.png',
        es_canv: false,
        pj: 8,
        pg: 4,
        pe: 1,
        pp: 3,
        gf: 8,
        gc: 7,
        dg: 1,
        pts: 13,
      },
      {
        id: 'eq-r-5',
        nombre: 'Las Delicias',
        logo_url: '/images/escudos/las-delicias.png',
        es_canv: false,
        pj: 9,
        pg: 3,
        pe: 3,
        pp: 2,
        gf: 10,
        gc: 7,
        dg: 3,
        pts: 12,
      },
      {
        id: 'eq-r-6',
        nombre: 'Las Flores',
        logo_url: '/images/escudos/las-flores.png',
        es_canv: false,
        pj: 9,
        pg: 3,
        pe: 3,
        pp: 3,
        gf: 8,
        gc: 10,
        dg: -2,
        pts: 12,
      },
      {
        id: 'eq-r-7',
        nombre: 'Talleres',
        logo_url: '/images/escudos/Talleres.png',
        es_canv: false,
        pj: 8,
        pg: 3,
        pe: 2,
        pp: 3,
        gf: 9,
        gc: 7,
        dg: 2,
        pts: 11,
      },
      {
        id: 'eq-r-8',
        nombre: 'Esc. Dieguito',
        logo_url: '/images/escudos/Dieguito.png',
        es_canv: false,
        pj: 8,
        pg: 3,
        pe: 0,
        pp: 5,
        gf: 11,
        gc: 14,
        dg: -3,
        pts: 9,
      },
      {
        id: 'eq-r-9',
        nombre: 'Las Malvinas',
        logo_url: '/images/escudos/Malvinas.png',
        es_canv: false,
        pj: 8,
        pg: 2,
        pe: 1,
        pp: 5,
        gf: 7,
        gc: 9,
        dg: -2,
        pts: 7,
      },
      {
        id: 'eq-r-10',
        nombre: 'C.A. Nueva Vizcaya',
        logo_url: '/escudo.png',
        es_canv: true,
        pj: 8,
        pg: 1,
        pe: 4,
        pp: 3,
        gf: 7,
        gc: 10,
        dg: -3,
        pts: 7,
      },
      {
        id: 'eq-r-11',
        nombre: '4 Hachazos',
        logo_url: '/images/escudos/4-hachazos.png',
        es_canv: false,
        pj: 9,
        pg: 0,
        pe: 3,
        pp: 6,
        gf: 4,
        gc: 15,
        dg: -11,
        pts: 3,
      },
    ],
  },
  {
    id: 'torneo-fem-2026',
    nombre: 'Liga Federalense Femenina',
    temporada: '2026',
    categoria: 'Primera División Femenino',
    is_active: true,
    formato: 'todos_contra_todos',
    reglas_clasificacion: 'Fase regular finalizada. Copa de Oro: eliminación directa.',
    cantidad_clasificados: 4,
    mostrar_goleadores_top: 10,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    equipos: [
      {
        id: 'eq-f-1',
        nombre: 'Las Flores',
        logo_url: '/images/escudos/las-flores.png',
        es_canv: false,
        pj: 9,
        pg: 6,
        pe: 3,
        pp: 0,
        gf: 23,
        gc: 4,
        dg: 19,
        pts: 21,
      },
      {
        id: 'eq-f-2',
        nombre: 'Defensores del Sur',
        logo_url: '/images/escudos/Defensores.png',
        es_canv: false,
        pj: 9,
        pg: 5,
        pe: 4,
        pp: 0,
        gf: 19,
        gc: 5,
        dg: 14,
        pts: 19,
      },
      {
        id: 'eq-f-3',
        nombre: 'C.A. Nueva Vizcaya',
        logo_url: '/escudo.png',
        es_canv: true,
        pj: 9,
        pg: 5,
        pe: 4,
        pp: 0,
        gf: 14,
        gc: 5,
        dg: 9,
        pts: 19,
      },
      {
        id: 'eq-f-4',
        nombre: 'Las Delicias',
        logo_url: '/images/escudos/las-delicias.png',
        es_canv: false,
        pj: 9,
        pg: 4,
        pe: 3,
        pp: 2,
        gf: 8,
        gc: 4,
        dg: 4,
        pts: 15,
      },
      {
        id: 'eq-f-5',
        nombre: 'Itatí',
        logo_url: '/images/escudos/Itati.png',
        es_canv: false,
        pj: 9,
        pg: 4,
        pe: 2,
        pp: 3,
        gf: 11,
        gc: 9,
        dg: 2,
        pts: 14,
      },
      {
        id: 'eq-f-6',
        nombre: 'Las Malvinas',
        logo_url: '/images/escudos/Malvinas.png',
        es_canv: false,
        pj: 9,
        pg: 2,
        pe: 4,
        pp: 3,
        gf: 12,
        gc: 6,
        dg: 6,
        pts: 10,
      },
      {
        id: 'eq-f-7',
        nombre: 'Ateneo',
        logo_url: '/images/escudos/Ateneo.png',
        es_canv: false,
        pj: 9,
        pg: 3,
        pe: 1,
        pp: 5,
        gf: 6,
        gc: 10,
        dg: -4,
        pts: 10,
      },
      {
        id: 'eq-f-8',
        nombre: '4 Hachazos',
        logo_url: '/images/escudos/4-hachazos.png',
        es_canv: false,
        pj: 9,
        pg: 2,
        pe: 1,
        pp: 6,
        gf: 3,
        gc: 27,
        dg: -24,
        pts: 7,
      },
      {
        id: 'eq-f-9',
        nombre: 'Esc. Dieguito',
        logo_url: '/images/escudos/Dieguito.png',
        es_canv: false,
        pj: 9,
        pg: 1,
        pe: 2,
        pp: 6,
        gf: 3,
        gc: 20,
        dg: -17,
        pts: 5,
      },
      {
        id: 'eq-f-10',
        nombre: 'Talleres',
        logo_url: '/images/escudos/Talleres.png',
        es_canv: false,
        pj: 9,
        pg: 0,
        pe: 2,
        pp: 7,
        gf: 2,
        gc: 11,
        dg: -9,
        pts: 2,
      },
    ],
  },
  {
    id: 'torneo-preveteranos-2026',
    nombre: 'Torneo Oficial Pre-Veteranos',
    temporada: '2026',
    categoria: 'Pre-Veteranos',
    is_active: false,
    formato: 'todos_contra_todos',
    reglas_clasificacion: 'Los 4 primeros clasifican a Semifinales de la Copa Oro',
    cantidad_clasificados: 4,
    mostrar_goleadores_top: 10,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    equipos: [
      {
        id: 'eq-pv-1',
        nombre: 'C.A. Nueva Vizcaya',
        logo_url: '/escudo.png',
        es_canv: true,
        pj: 6,
        pg: 5,
        pe: 1,
        pp: 0,
        gf: 15,
        gc: 4,
        dg: 11,
        pts: 16,
      },
      {
        id: 'eq-pv-2',
        nombre: 'Veteranos Federal',
        logo_url: '/images/escudos/Talleres.png',
        es_canv: false,
        pj: 6,
        pg: 4,
        pe: 1,
        pp: 1,
        gf: 12,
        gc: 6,
        dg: 6,
        pts: 13,
      },
      {
        id: 'eq-pv-3',
        nombre: 'San Martín Pre-Vet',
        logo_url: '/images/escudos/Defensores.png',
        es_canv: false,
        pj: 6,
        pg: 3,
        pe: 2,
        pp: 1,
        gf: 10,
        gc: 7,
        dg: 3,
        pts: 11,
      },
      {
        id: 'eq-pv-4',
        nombre: 'Los Amigos F.C.',
        logo_url: '/images/escudos/el-silbido.png',
        es_canv: false,
        pj: 6,
        pg: 3,
        pe: 1,
        pp: 2,
        gf: 9,
        gc: 8,
        dg: 1,
        pts: 10,
      },
      {
        id: 'eq-pv-5',
        nombre: 'Deportivo Feliciano Seniors',
        logo_url: '/images/escudos/Ateneo.png',
        es_canv: false,
        pj: 6,
        pg: 2,
        pe: 1,
        pp: 3,
        gf: 8,
        gc: 11,
        dg: -3,
        pts: 7,
      },
      {
        id: 'eq-pv-6',
        nombre: 'Unión del Norte Pre-Vet',
        logo_url: '/images/escudos/4-hachazos.png',
        es_canv: false,
        pj: 6,
        pg: 1,
        pe: 2,
        pp: 3,
        gf: 6,
        gc: 10,
        dg: -4,
        pts: 5,
      },
      {
        id: 'eq-pv-7',
        nombre: 'La Florida Veteranos',
        logo_url: '/images/escudos/Dieguito.png',
        es_canv: false,
        pj: 6,
        pg: 1,
        pe: 0,
        pp: 5,
        gf: 5,
        gc: 13,
        dg: -8,
        pts: 3,
      },
      {
        id: 'eq-pv-8',
        nombre: 'Don Bosco Seniors',
        logo_url: '/images/escudos/Malvinas.png',
        es_canv: false,
        pj: 6,
        pg: 0,
        pe: 2,
        pp: 4,
        gf: 4,
        gc: 10,
        dg: -6,
        pts: 2,
      },
    ],
  },
];

export const DEFAULT_SCORERS: ScorerRow[] = [
  // Primera División
  {
    id: 'sc-1',
    posicion: 1,
    jugador_nombre: 'Leandro Schneider',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 8,
    partidos: 8,
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-2',
    posicion: 2,
    jugador_nombre: 'Alexis Cis',
    equipo: 'Defensores',
    equipo_logo_url: '/images/escudos/Defensores.png',
    goles: 7,
    partidos: 8,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-3',
    posicion: 3,
    jugador_nombre: 'Ezequiel Valdez',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 6,
    partidos: 7,
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-4',
    posicion: 4,
    jugador_nombre: 'Hugo Chaparro',
    equipo: 'Talleres',
    equipo_logo_url: '/images/escudos/Talleres.png',
    goles: 5,
    partidos: 8,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-5',
    posicion: 5,
    jugador_nombre: 'Alexis Villalba',
    equipo: 'El Silbido',
    equipo_logo_url: '/images/escudos/el-silbido.png',
    goles: 5,
    partidos: 7,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-6',
    posicion: 6,
    jugador_nombre: 'Facundo Benítez',
    equipo: 'Dieguito',
    equipo_logo_url: '/images/escudos/Dieguito.png',
    goles: 4,
    partidos: 8,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-7',
    posicion: 7,
    jugador_nombre: 'Matías Benítez',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 4,
    partidos: 8,
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-8',
    posicion: 8,
    jugador_nombre: 'Lucas Romero',
    equipo: 'Ateneo',
    equipo_logo_url: '/images/escudos/Ateneo.png',
    goles: 4,
    partidos: 7,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-9',
    posicion: 9,
    jugador_nombre: 'Cristian Silva',
    equipo: 'Las Flores',
    equipo_logo_url: '/images/escudos/las-flores.png',
    goles: 3,
    partidos: 8,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-10',
    posicion: 10,
    jugador_nombre: 'Nahuel Gómez',
    equipo: '4 Hachazos',
    equipo_logo_url: '/images/escudos/4-hachazos.png',
    goles: 3,
    partidos: 8,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-11',
    posicion: 11,
    jugador_nombre: 'Agustín Fernández',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 2,
    partidos: 6,
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },
  {
    id: 'sc-12',
    posicion: 12,
    jugador_nombre: 'Matías Giménez',
    equipo: 'Malvinas',
    equipo_logo_url: '/images/escudos/Malvinas.png',
    goles: 2,
    partidos: 8,
    categoria: 'Primera División',
    torneo: 'Liga Federalense de Fútbol 2026',
  },

  // Reserva Sub-25
  {
    id: 'sc-res-1',
    posicion: 1,
    jugador_nombre: 'Enzo Romero',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 6,
    partidos: 7,
    es_canv: true,
    categoria: 'Reserva Sub-25',
    torneo: 'Torneo Oficial Reserva Sub-25 2026',
  },
  {
    id: 'sc-res-2',
    posicion: 2,
    jugador_nombre: 'Santiago Vera',
    equipo: 'Defensores',
    equipo_logo_url: '/images/escudos/Defensores.png',
    goles: 5,
    partidos: 7,
    categoria: 'Reserva Sub-25',
    torneo: 'Torneo Oficial Reserva Sub-25 2026',
  },
  {
    id: 'sc-res-3',
    posicion: 3,
    jugador_nombre: 'Braian Toledo',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 4,
    partidos: 6,
    es_canv: true,
    categoria: 'Reserva Sub-25',
    torneo: 'Torneo Oficial Reserva Sub-25 2026',
  },

  // Primera División Femenino
  {
    id: 'sc-fem-1',
    posicion: 1,
    jugador_nombre: 'Romero Anabella Miriam',
    equipo: 'Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 11,
    partidos: 9,
    es_canv: true,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
  },
  {
    id: 'sc-fem-2',
    posicion: 2,
    jugador_nombre: 'Vidor Maira',
    equipo: 'Las Flores',
    equipo_logo_url: '/images/escudos/las-flores.png',
    goles: 9,
    partidos: 9,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
  },
  {
    id: 'sc-fem-3',
    posicion: 3,
    jugador_nombre: 'Larrosa Maria de los Angeles',
    equipo: 'Defensores del Sur',
    equipo_logo_url: '/images/escudos/Defensores.png',
    goles: 7,
    partidos: 9,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
  },
  {
    id: 'sc-fem-4',
    posicion: 4,
    jugador_nombre: 'Duarte Macarena',
    equipo: 'Defensores del Sur',
    equipo_logo_url: '/images/escudos/Defensores.png',
    goles: 5,
    partidos: 9,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
  },
  {
    id: 'sc-fem-5',
    posicion: 4,
    jugador_nombre: 'Ramires Rocio',
    equipo: 'Las Flores',
    equipo_logo_url: '/images/escudos/las-flores.png',
    goles: 5,
    partidos: 9,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
  },
  {
    id: 'sc-fem-6',
    posicion: 4,
    jugador_nombre: 'Valdez Romina Elizabeth',
    equipo: 'Las Malvinas',
    equipo_logo_url: '/images/escudos/Malvinas.png',
    goles: 5,
    partidos: 9,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
  },
  {
    id: 'sc-fem-7',
    posicion: 7,
    jugador_nombre: 'Garcia Etelvina Marisol',
    equipo: 'Itatí',
    equipo_logo_url: '/images/escudos/Itati.png',
    goles: 4,
    partidos: 9,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
  },
  {
    id: 'sc-fem-8',
    posicion: 7,
    jugador_nombre: 'Mesa Ailen Carolina',
    equipo: 'Las Delicias',
    equipo_logo_url: '/images/escudos/las-delicias.png',
    goles: 4,
    partidos: 9,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
  },
  {
    id: 'sc-fem-9',
    posicion: 9,
    jugador_nombre: 'Farias Monica',
    equipo: 'Las Flores',
    equipo_logo_url: '/images/escudos/las-flores.png',
    goles: 3,
    partidos: 9,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
  },
  {
    id: 'sc-fem-10',
    posicion: 10,
    jugador_nombre: 'Ava Sonia Carina',
    equipo: 'Itatí',
    equipo_logo_url: '/images/escudos/Itati.png',
    goles: 2,
    partidos: 9,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
  },

  // Pre-Veteranos
  {
    id: 'sc-pv-1',
    posicion: 1,
    jugador_nombre: 'Gustavo Maidana',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 7,
    partidos: 6,
    es_canv: true,
    categoria: 'Pre-Veteranos',
    torneo: 'Torneo Oficial Pre-Veteranos 2026',
  },
  {
    id: 'sc-pv-2',
    posicion: 2,
    jugador_nombre: 'Carlos Bordón',
    equipo: 'Veteranos Federal',
    equipo_logo_url: '/images/escudos/Talleres.png',
    goles: 6,
    partidos: 6,
    categoria: 'Pre-Veteranos',
    torneo: 'Torneo Oficial Pre-Veteranos 2026',
  },
  {
    id: 'sc-pv-3',
    posicion: 3,
    jugador_nombre: 'Marcelo Romero',
    equipo: 'San Martín Pre-Vet',
    equipo_logo_url: '/images/escudos/Defensores.png',
    goles: 5,
    partidos: 5,
    categoria: 'Pre-Veteranos',
    torneo: 'Torneo Oficial Pre-Veteranos 2026',
  },
  {
    id: 'sc-pv-4',
    posicion: 4,
    jugador_nombre: 'Rubén Martínez',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_logo_url: '/escudo.png',
    goles: 4,
    partidos: 6,
    es_canv: true,
    categoria: 'Pre-Veteranos',
    torneo: 'Torneo Oficial Pre-Veteranos 2026',
  },
  {
    id: 'sc-pv-5',
    posicion: 5,
    jugador_nombre: 'Jorge Alvez',
    equipo: 'Los Amigos F.C.',
    equipo_logo_url: '/images/escudos/el-silbido.png',
    goles: 4,
    partidos: 6,
    categoria: 'Pre-Veteranos',
    torneo: 'Torneo Oficial Pre-Veteranos 2026',
  },
];

// ============================================================
// CONVERSIÓN DE TORNEOS A STANDING ROWS (TABLA DE POSICIONES)
// ============================================================
export function convertTournamentsToStandings(tournaments: Tournament[]): StandingRow[] {
  const standings: StandingRow[] = [];

  tournaments.forEach((t) => {
    const teams = t.equipos || [];
    const isGroups = t.formato === 'fase_grupos';

    if (isGroups) {
      const distinctGroups = Array.from(new Set(teams.map((eq) => eq.grupo?.trim() || 'Zona A')));
      distinctGroups.forEach((grp) => {
        const grpTeams = teams.filter((eq) => (eq.grupo?.trim() || 'Zona A') === grp);
        const sorted = [...grpTeams].sort((a, b) => {
          if (b.pts !== a.pts) return b.pts - a.pts;
          if (b.dg !== a.dg) return b.dg - a.dg;
          return b.gf - a.gf;
        });
        sorted.forEach((eq, idx) => {
          standings.push({
            id: eq.id,
            posicion: idx + 1,
            equipo: eq.nombre,
            logo_url: eq.logo_url,
            pj: eq.pj || 0,
            pg: eq.pg || 0,
            pe: eq.pe || 0,
            pp: eq.pp || 0,
            gf: eq.gf || 0,
            gc: eq.gc || 0,
            dg: eq.dg || 0,
            pts: eq.pts || 0,
            es_canv: eq.es_canv || false,
            grupo: grp,
            categoria: t.categoria,
            torneo: `${t.nombre} ${t.temporada}`.trim(),
            formato: t.formato || 'fase_grupos',
            reglas_clasificacion:
              t.reglas_clasificacion || 'El 1° y 2° de cada zona clasifican a Semifinales',
            cantidad_clasificados: t.cantidad_clasificados ?? 2,
          });
        });
      });
    } else {
      const sorted = [...teams].sort((a, b) => {
        if (b.pts !== a.pts) return b.pts - a.pts;
        if (b.dg !== a.dg) return b.dg - a.dg;
        return b.gf - a.gf;
      });

      sorted.forEach((eq, idx) => {
        standings.push({
          id: eq.id,
          posicion: idx + 1,
          equipo: eq.nombre,
          logo_url: eq.logo_url,
          pj: eq.pj || 0,
          pg: eq.pg || 0,
          pe: eq.pe || 0,
          pp: eq.pp || 0,
          gf: eq.gf || 0,
          gc: eq.gc || 0,
          dg: eq.dg || 0,
          pts: eq.pts || 0,
          es_canv: eq.es_canv || false,
          grupo: eq.grupo,
          categoria: t.categoria,
          torneo: `${t.nombre} ${t.temporada}`.trim(),
          formato: t.formato || 'todos_contra_todos',
          reglas_clasificacion:
            t.reglas_clasificacion ||
            (t.formato === 'fase_regular_final'
              ? 'El 1° clasifica directamente a la Gran Final'
              : 'Los 4 primeros clasifican a Play-offs / Semifinales'),
          cantidad_clasificados:
            t.cantidad_clasificados ?? (t.formato === 'fase_regular_final' ? 1 : 4),
        });
      });
    }
  });

  return standings;
}

export const DEFAULT_STANDINGS: StandingRow[] = convertTournamentsToStandings(INITIAL_TOURNAMENTS);

// ============================================================
// SERVICIOS DB: TORNEOS Y POSICIONES
// ============================================================
const TOURNAMENTS_KEY = 'torneos_data';
const STANDINGS_KEY = 'fixture_posiciones';
const SCORERS_KEY = 'fixture_goleadores';

export async function fetchTournaments(): Promise<Tournament[]> {
  try {
    const { data } = await db
      .from('system_settings')
      .select('*')
      .eq('key', TOURNAMENTS_KEY)
      .maybeSingle();

    if (data && data.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      if (Array.isArray(parsed) && parsed.length > 0) {
        const enriched: Tournament[] = parsed.map((t: Tournament): Tournament => {
          const initialTemplate = INITIAL_TOURNAMENTS.find((it) =>
            isSameCategory(it.categoria, t.categoria),
          );
          const fmt: TournamentFormat =
            t.formato || initialTemplate?.formato || 'todos_contra_todos';
          const defaultPreset = FORMAT_PRESETS.find((p) => p.id === fmt);
          return {
            ...t,
            formato: fmt,
            reglas_clasificacion:
              t.reglas_clasificacion ||
              initialTemplate?.reglas_clasificacion ||
              defaultPreset?.defaultRule ||
              'Los 4 primeros clasifican a Play-offs / Semifinales',
            cantidad_clasificados:
              t.cantidad_clasificados ??
              initialTemplate?.cantidad_clasificados ??
              defaultPreset?.defaultClasificados ??
              4,
            grupos: t.grupos || initialTemplate?.grupos || ['Zona A', 'Zona B'],
            mostrar_goleadores_top:
              t.mostrar_goleadores_top ?? initialTemplate?.mostrar_goleadores_top ?? 10,
            equipos: (t.equipos || []).map((eq, idx) => {
              const templateTeam = initialTemplate?.equipos.find(
                (te) => te.nombre.toLowerCase().trim() === eq.nombre.toLowerCase().trim(),
              );
              return {
                ...eq,
                grupo:
                  eq.grupo ||
                  templateTeam?.grupo ||
                  (fmt === 'fase_grupos' ? (idx % 2 === 0 ? 'Zona A' : 'Zona B') : undefined),
              };
            }),
          };
        });

        TOURNAMENT_CATEGORIES.forEach((cat) => {
          if (!enriched.some((t) => isSameCategory(t.categoria, cat))) {
            const initialForCat = INITIAL_TOURNAMENTS.find((it) =>
              isSameCategory(it.categoria, cat),
            );
            if (initialForCat) enriched.push(initialForCat);
          }
        });
        return enriched;
      }
    }
  } catch (err) {
    console.warn('Error al leer torneos de DB, usando iniciales:', err);
  }

  // Si no existen torneos en DB, inicializar con los 3 torneos oficiales
  await persistTournaments(INITIAL_TOURNAMENTS);
  return INITIAL_TOURNAMENTS;
}

export async function persistTournaments(tournaments: Tournament[]): Promise<boolean> {
  try {
    const nowIso = new Date().toISOString();
    const cleanTournaments = tournaments.map((t) => ({
      ...t,
      updated_at: nowIso,
    }));

    // 1. Guardar torneos completos en torneos_data
    const { data: existingTournaments } = await db
      .from('system_settings')
      .select('key')
      .eq('key', TOURNAMENTS_KEY)
      .maybeSingle();

    let err1 = null;
    if (existingTournaments) {
      const { error } = await db
        .from('system_settings')
        .update({ value: cleanTournaments, updated_at: nowIso })
        .eq('key', TOURNAMENTS_KEY);
      err1 = error;
    } else {
      const { error } = await db
        .from('system_settings')
        .insert({ key: TOURNAMENTS_KEY, value: cleanTournaments, updated_at: nowIso });
      err1 = error;
    }

    if (err1) {
      console.error('Error al persistir torneos_data:', err1);
      return false;
    }

    // 2. Sincronizar automáticamente la tabla de posiciones plana para la vista pública
    const standings = convertTournamentsToStandings(cleanTournaments.filter((t) => t.is_active));
    await persistStandings(standings);

    return true;
  } catch (err) {
    console.error('Error al guardar torneos:', err);
    return false;
  }
}

export async function fetchStandings(): Promise<StandingRow[]> {
  try {
    const { data } = await db
      .from('system_settings')
      .select('*')
      .eq('key', STANDINGS_KEY)
      .maybeSingle();

    if (data && data.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Error al leer fixture_posiciones:', err);
  }

  // Si no está poblado, convertir desde torneos
  const tournaments = await fetchTournaments();
  const standings = convertTournamentsToStandings(tournaments.filter((t) => t.is_active));
  return standings.length > 0 ? standings : convertTournamentsToStandings(INITIAL_TOURNAMENTS);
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

    if (data && data.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Error al leer fixture_goleadores:', err);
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

// ============================================================
// CLUBES REGIONALES OFICIALES PRECARGADOS (CON ESCUDOS)
// ============================================================
export interface StandardClub {
  nombre: string;
  logo_url: string;
  es_canv?: boolean;
}

export const STANDARD_REGIONAL_CLUBS: StandardClub[] = [
  {
    nombre: 'C.A. Nueva Vizcaya',
    logo_url: '/escudo.png',
    es_canv: true,
  },
  {
    nombre: '4 Hachazos',
    logo_url: '/images/escudos/4-hachazos.png',
  },
  {
    nombre: 'Ateneo',
    logo_url: '/images/escudos/Ateneo.png',
  },
  {
    nombre: 'Defensores',
    logo_url: '/images/escudos/Defensores.png',
  },
  {
    nombre: 'Dieguito',
    logo_url: '/images/escudos/Dieguito.png',
  },
  {
    nombre: 'El Silbido',
    logo_url: '/images/escudos/el-silbido.png',
  },
  {
    nombre: 'Itatí',
    logo_url: '/images/escudos/Itati.png',
  },
  {
    nombre: 'Las Delicias',
    logo_url: '/images/escudos/las-delicias.png',
  },
  {
    nombre: 'Las Flores',
    logo_url: '/images/escudos/las-flores.png',
  },
  {
    nombre: 'Malvinas',
    logo_url: '/images/escudos/Malvinas.png',
  },
  {
    nombre: 'Talleres',
    logo_url: '/images/escudos/Talleres.png',
  },
];

export const PREVETERANOS_CLUBS: StandardClub[] = [
  { nombre: 'C.A. Nueva Vizcaya', logo_url: '/escudo.png', es_canv: true },
  { nombre: 'Veteranos Federal', logo_url: '/images/escudos/Talleres.png' },
  { nombre: 'San Martín Pre-Vet', logo_url: '/images/escudos/Defensores.png' },
  { nombre: 'Los Amigos F.C.', logo_url: '/images/escudos/el-silbido.png' },
  { nombre: 'Deportivo Feliciano Seniors', logo_url: '/images/escudos/Ateneo.png' },
  { nombre: 'Unión del Norte Pre-Vet', logo_url: '/images/escudos/4-hachazos.png' },
  { nombre: 'La Florida Veteranos', logo_url: '/images/escudos/Dieguito.png' },
  { nombre: 'Don Bosco Seniors', logo_url: '/images/escudos/Malvinas.png' },
];

export function createDefaultTeamsForTournament(
  mode: 'official' | 'canv_only' | 'empty' = 'official',
  categoria?: string,
): TournamentTeam[] {
  if (mode === 'empty') return [];

  if (mode === 'canv_only') {
    return [
      {
        id: `team-canv-${Date.now()}`,
        nombre: 'C.A. Nueva Vizcaya',
        logo_url: '/escudo.png',
        es_canv: true,
        pj: 0,
        pg: 0,
        pe: 0,
        pp: 0,
        gf: 0,
        gc: 0,
        dg: 0,
        pts: 0,
      },
    ];
  }

  const clubs =
    categoria &&
    (categoria.toLowerCase().includes('veteran') || categoria.toLowerCase().includes('senior'))
      ? PREVETERANOS_CLUBS
      : STANDARD_REGIONAL_CLUBS;

  return clubs.map((club, idx) => ({
    id: `team-${idx + 1}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    nombre: club.nombre,
    logo_url: club.logo_url,
    es_canv: !!club.es_canv,
    pj: 0,
    pg: 0,
    pe: 0,
    pp: 0,
    gf: 0,
    gc: 0,
    dg: 0,
    pts: 0,
  }));
}

export function createNewTournament(params: {
  nombre: string;
  temporada: string;
  categoria: string;
  is_active?: boolean;
  formato?: TournamentFormat;
  reglas_clasificacion?: string;
  cantidad_clasificados?: number;
  grupos?: string[];
  mostrar_goleadores_top?: number;
  initialMode?: 'official' | 'canv_only' | 'empty';
}): Tournament {
  const nowIso = new Date().toISOString();
  const catSlug = params.categoria.toLowerCase().replace(/[^a-z0-9]/g, '-');
  const id = `torneo-${catSlug}-${params.temporada}-${Date.now().toString(36)}`;
  const formato = params.formato || 'todos_contra_todos';
  const preset = FORMAT_PRESETS.find((p) => p.id === formato);

  return {
    id,
    nombre: params.nombre.trim(),
    temporada: params.temporada.trim() || String(new Date().getFullYear()),
    categoria: params.categoria,
    is_active: params.is_active ?? true,
    formato,
    reglas_clasificacion:
      params.reglas_clasificacion?.trim() ||
      preset?.defaultRule ||
      'Los 4 primeros clasifican a Play-offs / Semifinales',
    cantidad_clasificados: params.cantidad_clasificados ?? preset?.defaultClasificados ?? 4,
    grupos: params.grupos || (formato === 'fase_grupos' ? ['Zona A', 'Zona B'] : []),
    mostrar_goleadores_top: params.mostrar_goleadores_top ?? 10,
    created_at: nowIso,
    updated_at: nowIso,
    equipos: createDefaultTeamsForTournament(params.initialMode || 'official', params.categoria),
  };
}

export interface MatchSyncData {
  category?: string;
  opponent_name: string;
  result: string;
  location: 'local' | 'visitante';
  home_score?: number | null;
  away_score?: number | null;
}

export function syncTournamentWithMatches(
  tournament: Tournament,
  matches: MatchSyncData[],
): Tournament {
  const finished = matches.filter(
    (m) =>
      (isSameCategory(m.category, tournament.categoria) ||
        (!m.category && isSameCategory(tournament.categoria, 'Primera División'))) &&
      m.result &&
      m.result !== 'Pendiente',
  );

  if (finished.length === 0) return tournament;

  const teamStats: Record<
    string,
    { pj: number; pg: number; pe: number; pp: number; gf: number; gc: number }
  > = {};

  finished.forEach((m) => {
    let gh = m.home_score;
    let ga = m.away_score;
    if (gh === null || gh === undefined || ga === null || ga === undefined) {
      const matchScore = m.result.match(/^(\d+)\s*[-–]\s*(\d+)$/);
      if (matchScore) {
        gh = parseInt(matchScore[1], 10);
        ga = parseInt(matchScore[2], 10);
      }
    }
    if (gh === null || gh === undefined || ga === null || ga === undefined) return;

    const isCanvHome = m.location === 'local';
    const canvGoals = isCanvHome ? gh : ga;
    const oppGoals = isCanvHome ? ga : gh;

    // CANV
    if (!teamStats['__canv__']) {
      teamStats['__canv__'] = { pj: 0, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0 };
    }
    teamStats['__canv__'].pj++;
    teamStats['__canv__'].gf += canvGoals;
    teamStats['__canv__'].gc += oppGoals;
    if (canvGoals > oppGoals) teamStats['__canv__'].pg++;
    else if (canvGoals === oppGoals) teamStats['__canv__'].pe++;
    else teamStats['__canv__'].pp++;

    // Rival
    const oppKey = m.opponent_name.trim().toLowerCase();
    if (oppKey) {
      if (!teamStats[oppKey]) {
        teamStats[oppKey] = { pj: 0, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0 };
      }
      teamStats[oppKey].pj++;
      teamStats[oppKey].gf += oppGoals;
      teamStats[oppKey].gc += canvGoals;
      if (oppGoals > canvGoals) teamStats[oppKey].pg++;
      else if (oppGoals === canvGoals) teamStats[oppKey].pe++;
      else teamStats[oppKey].pp++;
    }
  });

  const updatedTeams = tournament.equipos.map((team) => {
    const stat = team.es_canv ? teamStats['__canv__'] : teamStats[team.nombre.trim().toLowerCase()];
    if (!stat) return team;

    const pj = stat.pj;
    const pg = stat.pg;
    const pe = stat.pe;
    const pp = stat.pp;
    const gf = stat.gf;
    const gc = stat.gc;
    const dg = gf - gc;
    const pts = pg * 3 + pe;

    return {
      ...team,
      pj,
      pg,
      pe,
      pp,
      gf,
      gc,
      dg,
      pts,
    };
  });

  return {
    ...tournament,
    equipos: updatedTeams,
    updated_at: new Date().toISOString(),
  };
}
