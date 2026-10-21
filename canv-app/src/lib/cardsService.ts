import { db } from './db';
import { isSameCategory } from './tournamentService';

export interface MatchCardEvent {
  id: string;
  jugador_id?: string;
  jugador_nombre: string;
  dorsal?: number;
  equipo: string;
  es_canv: boolean;
  categoria: string; // 'Primera División', 'Reserva Sub-25', etc.
  torneo: string; // 'Torneo Oficial 2026'
  fecha_numero: string; // 'Fecha 1', 'Fecha 2', etc.
  partido: string; // 'vs. Deportivo Federal'
  partido_id?: string;
  tipo_tarjeta: 'amarilla' | 'roja';
  minuto?: string; // '34'''
  motivo?: string; // 'Infracción táctica', 'Doble amarilla', 'Roja directa', etc.
  fecha_partido?: string; // YYYY-MM-DD
  sancion_fechas?: number; // 0, 1, 2...
  estado_sancion?: 'activa' | 'cumplida' | 'sin_sancion';
  created_at: string;
  created_by?: string;
}

export type CardDeletionReason = 'tribunal_disciplina' | 'carga_incorrecta';

export interface PlayerCardSummary {
  jugador_id?: string;
  jugador_nombre: string;
  dorsal?: number;
  equipo: string;
  categoria: string;
  amarillas: number;
  rojas: number;
  total_tarjetas: number;
  estado: 'habilitado' | 'en_capilla' | 'suspendido';
  fechas_suspension_restantes: number;
  motivo_estado: string;
  tarjetas: MatchCardEvent[];
}

const CARDS_SETTINGS_KEY = 'fixture_tarjetas';
const LOCAL_STORAGE_KEY = 'canv_fixture_tarjetas_cache_v1';

export const MOTIVOS_AMARILLA = [
  'Falta táctica / Infracción reiterada',
  'Protesta desmedida al árbitro',
  'Conducta antideportiva',
  'Pérdida deliberada de tiempo',
  'No respetar la distancia reglamentaria',
  'Quitarse la camiseta en festejo de gol',
  'Simulación',
  'Otra infracción',
];

export const MOTIVOS_ROJA = [
  'Doble amonestación (Doble amarilla)',
  'Roja directa - Falta de último recurso',
  'Roja directa - Juego brusco grave',
  'Roja directa - Conducta violenta',
  'Roja directa - Agresión verbal al árbitro',
  'Otra causa disciplinaria',
];

export const INITIAL_CARDS: MatchCardEvent[] = [
  // Primera División
  {
    id: 'c-pri-1',
    jugador_nombre: 'Lucas Benítez',
    dorsal: 8,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 1',
    partido: 'vs. Deportivo Federal',
    tipo_tarjeta: 'amarilla',
    minuto: "28'",
    motivo: 'Falta táctica / Infracción reiterada',
    fecha_partido: '2026-08-10',
    estado_sancion: 'sin_sancion',
    created_at: '2026-08-10T18:00:00Z',
  },
  {
    id: 'c-pri-2',
    jugador_nombre: 'Lucas Benítez',
    dorsal: 8,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 3',
    partido: 'vs. Defensores del Sur',
    tipo_tarjeta: 'amarilla',
    minuto: "54'",
    motivo: 'Conducta antideportiva',
    fecha_partido: '2026-08-24',
    estado_sancion: 'sin_sancion',
    created_at: '2026-08-24T18:00:00Z',
  },
  {
    id: 'c-pri-3',
    jugador_nombre: 'Lucas Benítez',
    dorsal: 8,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 5',
    partido: 'vs. Talleres',
    tipo_tarjeta: 'amarilla',
    minuto: "67'",
    motivo: 'Protesta desmedida al árbitro',
    fecha_partido: '2026-09-07',
    estado_sancion: 'sin_sancion',
    created_at: '2026-09-07T18:00:00Z',
  },
  {
    id: 'c-pri-4',
    jugador_nombre: 'Lucas Benítez',
    dorsal: 8,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 7',
    partido: 'vs. Ateneo',
    tipo_tarjeta: 'amarilla',
    minuto: "83'",
    motivo: 'Falta táctica / Infracción reiterada',
    fecha_partido: '2026-09-21',
    estado_sancion: 'sin_sancion',
    created_at: '2026-09-21T18:00:00Z',
  },
  {
    id: 'c-pri-5',
    jugador_nombre: 'Mateo Silva',
    dorsal: 4,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 2',
    partido: 'vs. Malvinas',
    tipo_tarjeta: 'amarilla',
    minuto: "41'",
    motivo: 'Falta táctica / Infracción reiterada',
    fecha_partido: '2026-08-17',
    estado_sancion: 'sin_sancion',
    created_at: '2026-08-17T18:00:00Z',
  },
  {
    id: 'c-pri-6',
    jugador_nombre: 'Mateo Silva',
    dorsal: 4,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 4',
    partido: 'vs. Las Flores',
    tipo_tarjeta: 'amarilla',
    minuto: "19'",
    motivo: 'Conducta antideportiva',
    fecha_partido: '2026-08-31',
    estado_sancion: 'sin_sancion',
    created_at: '2026-08-31T18:00:00Z',
  },
  {
    id: 'c-pri-7',
    jugador_nombre: 'Mateo Silva',
    dorsal: 4,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 6',
    partido: 'vs. Ferrocarril',
    tipo_tarjeta: 'amarilla',
    minuto: "60'",
    motivo: 'Protesta desmedida al árbitro',
    fecha_partido: '2026-09-14',
    estado_sancion: 'sin_sancion',
    created_at: '2026-09-14T18:00:00Z',
  },
  {
    id: 'c-pri-8',
    jugador_nombre: 'Mateo Silva',
    dorsal: 4,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 7',
    partido: 'vs. Ateneo',
    tipo_tarjeta: 'amarilla',
    minuto: "72'",
    motivo: 'Falta táctica / Infracción reiterada',
    fecha_partido: '2026-09-21',
    estado_sancion: 'sin_sancion',
    created_at: '2026-09-21T18:00:00Z',
  },
  {
    id: 'c-pri-9',
    jugador_nombre: 'Mateo Silva',
    dorsal: 4,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 8',
    partido: 'vs. Defensores del Sur',
    tipo_tarjeta: 'amarilla',
    minuto: "88'",
    motivo: 'Pérdida deliberada de tiempo',
    fecha_partido: '2026-09-28',
    sancion_fechas: 1,
    estado_sancion: 'activa',
    created_at: '2026-09-28T18:00:00Z',
  },
  {
    id: 'c-pri-10',
    jugador_nombre: 'Nicolás Ramírez',
    dorsal: 2,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 8',
    partido: 'vs. Defensores del Sur',
    tipo_tarjeta: 'roja',
    minuto: "78'",
    motivo: 'Doble amonestación (Doble amarilla)',
    fecha_partido: '2026-09-28',
    sancion_fechas: 1,
    estado_sancion: 'activa',
    created_at: '2026-09-28T18:00:00Z',
  },
  {
    id: 'c-pri-11',
    jugador_nombre: 'Joaquín Romero',
    dorsal: 10,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 3',
    partido: 'vs. Defensores del Sur',
    tipo_tarjeta: 'amarilla',
    minuto: "35'",
    motivo: 'Quitarse la camiseta en festejo de gol',
    fecha_partido: '2026-08-24',
    estado_sancion: 'sin_sancion',
    created_at: '2026-08-24T18:00:00Z',
  },
  {
    id: 'c-pri-12',
    jugador_nombre: 'Joaquín Romero',
    dorsal: 10,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División',
    torneo: 'Torneo Oficial 2026',
    fecha_numero: 'Fecha 6',
    partido: 'vs. Ferrocarril',
    tipo_tarjeta: 'amarilla',
    minuto: "44'",
    motivo: 'Falta táctica / Infracción reiterada',
    fecha_partido: '2026-09-14',
    estado_sancion: 'sin_sancion',
    created_at: '2026-09-14T18:00:00Z',
  },

  // Reserva Sub-25
  {
    id: 'c-res-1',
    jugador_nombre: 'Benjamín Vega',
    dorsal: 7,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Reserva Sub-25',
    torneo: 'Torneo Oficial Reserva 2026',
    fecha_numero: 'Fecha 2',
    partido: 'vs. Malvinas',
    tipo_tarjeta: 'amarilla',
    minuto: "22'",
    motivo: 'Falta táctica / Infracción reiterada',
    fecha_partido: '2026-08-17',
    estado_sancion: 'sin_sancion',
    created_at: '2026-08-17T18:00:00Z',
  },
  {
    id: 'c-res-2',
    jugador_nombre: 'Benjamín Vega',
    dorsal: 7,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Reserva Sub-25',
    torneo: 'Torneo Oficial Reserva 2026',
    fecha_numero: 'Fecha 4',
    partido: 'vs. Las Flores',
    tipo_tarjeta: 'amarilla',
    minuto: "65'",
    motivo: 'Conducta antideportiva',
    fecha_partido: '2026-08-31',
    estado_sancion: 'sin_sancion',
    created_at: '2026-08-31T18:00:00Z',
  },
  {
    id: 'c-res-3',
    jugador_nombre: 'Benjamín Vega',
    dorsal: 7,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Reserva Sub-25',
    torneo: 'Torneo Oficial Reserva 2026',
    fecha_numero: 'Fecha 6',
    partido: 'vs. Ferrocarril',
    tipo_tarjeta: 'amarilla',
    minuto: "79'",
    motivo: 'Protesta desmedida al árbitro',
    fecha_partido: '2026-09-14',
    estado_sancion: 'sin_sancion',
    created_at: '2026-09-14T18:00:00Z',
  },
  {
    id: 'c-res-4',
    jugador_nombre: 'Tomás Giménez',
    dorsal: 9,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Reserva Sub-25',
    torneo: 'Torneo Oficial Reserva 2026',
    fecha_numero: 'Fecha 5',
    partido: 'vs. Talleres',
    tipo_tarjeta: 'roja',
    minuto: "65'",
    motivo: 'Roja directa - Juego brusco grave',
    fecha_partido: '2026-09-07',
    sancion_fechas: 2,
    estado_sancion: 'activa',
    created_at: '2026-09-07T18:00:00Z',
  },

  // Primera División Femenino
  {
    id: 'c-fem-1',
    jugador_nombre: 'Martina Peralta',
    dorsal: 4,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
    fecha_numero: 'Fecha 1',
    partido: 'vs. Ateneo Femenino',
    tipo_tarjeta: 'amarilla',
    minuto: "30'",
    motivo: 'Falta táctica / Infracción reiterada',
    fecha_partido: '2026-08-16',
    estado_sancion: 'sin_sancion',
    created_at: '2026-08-16T18:00:00Z',
  },
  {
    id: 'c-fem-2',
    jugador_nombre: 'Martina Peralta',
    dorsal: 4,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
    fecha_numero: 'Fecha 3',
    partido: 'vs. Malvinas',
    tipo_tarjeta: 'amarilla',
    minuto: "51'",
    motivo: 'Conducta antideportiva',
    fecha_partido: '2026-08-30',
    estado_sancion: 'sin_sancion',
    created_at: '2026-08-30T18:00:00Z',
  },
  {
    id: 'c-fem-3',
    jugador_nombre: 'Martina Peralta',
    dorsal: 4,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
    fecha_numero: 'Fecha 5',
    partido: 'vs. Las Flores',
    tipo_tarjeta: 'amarilla',
    minuto: "42'",
    motivo: 'Falta táctica / Infracción reiterada',
    fecha_partido: '2026-09-13',
    estado_sancion: 'sin_sancion',
    created_at: '2026-09-13T18:00:00Z',
  },
  {
    id: 'c-fem-4',
    jugador_nombre: 'Martina Peralta',
    dorsal: 4,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
    fecha_numero: 'Fecha 7',
    partido: 'vs. Ferrocarril',
    tipo_tarjeta: 'amarilla',
    minuto: "74'",
    motivo: 'Protesta desmedida al árbitro',
    fecha_partido: '2026-09-27',
    estado_sancion: 'sin_sancion',
    created_at: '2026-09-27T18:00:00Z',
  },
  {
    id: 'c-fem-5',
    jugador_nombre: 'Camila Ruiz',
    dorsal: 10,
    equipo: 'C.A.N.V.',
    es_canv: true,
    categoria: 'Primera División Femenino',
    torneo: 'Liga Federalense Femenina 2026',
    fecha_numero: 'Fecha 2',
    partido: 'vs. Talleres Femenino',
    tipo_tarjeta: 'amarilla',
    minuto: "45'",
    motivo: 'Conducta antideportiva',
    fecha_partido: '2026-08-23',
    estado_sancion: 'sin_sancion',
    created_at: '2026-08-23T18:00:00Z',
  },
];

/**
 * Obtener todos los eventos de tarjetas registrados
 */
export async function fetchMatchCards(): Promise<MatchCardEvent[]> {
  try {
    const { data, error } = await db
      .from('system_settings')
      .select('value')
      .eq('key', CARDS_SETTINGS_KEY)
      .maybeSingle();

    if (!error && data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      if (Array.isArray(parsed) && parsed.length > 0) {
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // ignore
        }
        return parsed as MatchCardEvent[];
      }
    }
  } catch (err) {
    console.warn('[CardsService] Error leyendo tarjetas de BD:', err);
  }

  // Intentar caché local
  try {
    const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as MatchCardEvent[];
      }
    }
  } catch {
    // ignore
  }

  // Inicializar con datos por defecto y persistir
  persistMatchCards(INITIAL_CARDS).catch(() => {});
  return INITIAL_CARDS;
}

/**
 * Guardar toda la lista de tarjetas
 */
export async function persistMatchCards(cards: MatchCardEvent[]): Promise<boolean> {
  try {
    // Guardar en caché local
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cards));
    } catch {
      // ignore
    }

    const { data: existing } = await db
      .from('system_settings')
      .select('key')
      .eq('key', CARDS_SETTINGS_KEY)
      .maybeSingle();

    if (existing) {
      const { error } = await db
        .from('system_settings')
        .update({ value: cards, updated_at: new Date().toISOString() })
        .eq('key', CARDS_SETTINGS_KEY);
      return !error;
    } else {
      const { error } = await db.from('system_settings').insert({
        key: CARDS_SETTINGS_KEY,
        value: cards,
        updated_at: new Date().toISOString(),
      });
      return !error;
    }
  } catch (err) {
    console.error('[CardsService] Error guardando tarjetas:', err);
    return false;
  }
}

/**
 * Agregar un nuevo evento de tarjeta
 */
export async function addCardEvent(
  card: Omit<MatchCardEvent, 'id' | 'created_at'>,
): Promise<{ success: boolean; cards: MatchCardEvent[] }> {
  const cards = await mutateMatchCards({ action: 'create', card });
  return { success: true, cards };
}

/**
 * Actualizar un evento de tarjeta existente
 */
export async function updateCardEvent(
  id: string,
  updates: Partial<MatchCardEvent>,
): Promise<{ success: boolean; cards: MatchCardEvent[] }> {
  const cards = await mutateMatchCards({ action: 'update', cardId: id, updates });
  return { success: true, cards };
}

/**
 * Eliminar un evento de tarjeta
 */
export async function deleteCardEvent(
  id: string,
  deletionReason: CardDeletionReason,
): Promise<{ success: boolean; cards: MatchCardEvent[] }> {
  const cards = await mutateMatchCards({ action: 'delete', cardId: id, deletionReason });
  return { success: true, cards };
}

async function mutateMatchCards(payload: Record<string, unknown>): Promise<MatchCardEvent[]> {
  const response = await fetch('/api/cards', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as {
    cards?: MatchCardEvent[];
    error?: string;
  };
  if (!response.ok || !Array.isArray(data.cards)) {
    throw new Error(data.error || 'No se pudo guardar la tarjeta.');
  }
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data.cards));
  } catch {
    // ignore
  }
  return data.cards;
}

/**
 * Cambiar estado de sanción (ej: marcar cumplida)
 */
export async function toggleSuspensionStatus(
  id: string,
  newStatus: 'activa' | 'cumplida' | 'sin_sancion',
): Promise<{ success: boolean; cards: MatchCardEvent[] }> {
  return updateCardEvent(id, { estado_sancion: newStatus });
}

/**
 * Calcular resumen de tarjetas agrupado por jugador en una categoría
 */
export function computePlayerCardSummaries(
  cards: MatchCardEvent[],
  category?: string,
): PlayerCardSummary[] {
  const filtered =
    category && category !== 'Todas'
      ? cards.filter((c) => isSameCategory(c.categoria, category))
      : cards;

  // Agrupar por jugador
  const playerMap = new Map<string, MatchCardEvent[]>();
  filtered.forEach((card) => {
    const key = (card.jugador_nombre || 'Sin nombre').trim().toLowerCase();
    if (!playerMap.has(key)) {
      playerMap.set(key, []);
    }
    playerMap.get(key)!.push(card);
  });

  const summaries: PlayerCardSummary[] = [];

  playerMap.forEach((playerEvents) => {
    const first = playerEvents[0];
    const amarillas = playerEvents.filter((c) => c.tipo_tarjeta === 'amarilla').length;
    const rojas = playerEvents.filter((c) => c.tipo_tarjeta === 'roja').length;

    // Verificar si tiene alguna roja con sanción activa
    const rojasActivas = playerEvents.filter(
      (c) => c.tipo_tarjeta === 'roja' && c.estado_sancion === 'activa',
    );

    // Verificar amarillas acumuladas activas
    const cincoAmarillasActivas =
      playerEvents.some(
        (c) =>
          c.tipo_tarjeta === 'amarilla' &&
          c.sancion_fechas &&
          c.sancion_fechas > 0 &&
          c.estado_sancion === 'activa',
      ) ||
      (amarillas >= 5 &&
        !playerEvents.some(
          (c) => c.tipo_tarjeta === 'amarilla' && c.estado_sancion === 'cumplida',
        ));

    let estado: 'habilitado' | 'en_capilla' | 'suspendido' = 'habilitado';
    let fechas_suspension_restantes = 0;
    let motivo_estado = 'Habilitado para jugar';

    if (rojasActivas.length > 0) {
      estado = 'suspendido';
      fechas_suspension_restantes = rojasActivas.reduce(
        (acc, c) => acc + (c.sancion_fechas || 1),
        0,
      );
      motivo_estado = `Suspendido (${fechas_suspension_restantes} fecha${fechas_suspension_restantes > 1 ? 's' : ''} por tarjeta roja)`;
    } else if (cincoAmarillasActivas) {
      estado = 'suspendido';
      fechas_suspension_restantes = 1;
      motivo_estado = 'Suspendido (1 fecha por acumulación de 5 tarjetas amarillas)';
    } else if (amarillas % 5 === 4) {
      estado = 'en_capilla';
      fechas_suspension_restantes = 0;
      motivo_estado = 'En riesgo (4 tarjetas amarillas acumuladas)';
    }

    // Ordenar tarjetas del jugador de más reciente a más antigua
    const sortedTarjetas = [...playerEvents].sort((a, b) => {
      const da = new Date(a.fecha_partido || a.created_at).getTime();
      const db = new Date(b.fecha_partido || b.created_at).getTime();
      return db - da;
    });

    summaries.push({
      jugador_id: first.jugador_id,
      jugador_nombre: first.jugador_nombre,
      dorsal: first.dorsal,
      equipo: first.equipo || 'C.A.N.V.',
      categoria: first.categoria,
      amarillas,
      rojas,
      total_tarjetas: amarillas + rojas,
      estado,
      fechas_suspension_restantes,
      motivo_estado,
      tarjetas: sortedTarjetas,
    });
  });

  // Ordenar: suspendidos primero, luego en capilla, luego por mayor cantidad de tarjetas, luego nombre
  return summaries.sort((a, b) => {
    const estadoWeight = { suspendido: 3, en_capilla: 2, habilitado: 1 };
    const diffEstado = estadoWeight[b.estado] - estadoWeight[a.estado];
    if (diffEstado !== 0) return diffEstado;

    const diffTarjetas = b.total_tarjetas - a.total_tarjetas;
    if (diffTarjetas !== 0) return diffTarjetas;

    return a.jugador_nombre.localeCompare(b.jugador_nombre);
  });
}
