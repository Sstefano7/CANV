import { normalizeCategory, type MatchGoal } from './tournamentService';

export const IMPORTABLE_FIXTURE_CATEGORIES = [
  'Primera División',
  'Reserva Sub-25',
  'Primera División Femenino',
] as const;

export type ImportableFixtureCategory = (typeof IMPORTABLE_FIXTURE_CATEGORIES)[number];

export interface FixtureImportGoal {
  jugador: string;
  minuto?: string;
  equipo?: 'canv' | 'rival';
}

export interface FixtureImportCard {
  jugador: string;
  tipo: 'amarilla' | 'roja';
  minuto?: string;
  motivo?: string;
  equipo?: 'canv' | 'rival';
  sancion_fechas?: number;
}

export interface FixtureImportRow {
  categoria: ImportableFixtureCategory;
  fecha: string;
  hora?: string;
  fecha_numero?: string;
  rival: string;
  resultado: string;
  localia?: 'local' | 'visitante';
  torneo?: string;
  goles: FixtureImportGoal[];
  tarjetas: FixtureImportCard[];
}

export interface ParsedFixtureImport {
  rows: FixtureImportRow[];
  errors: string[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseGoals(value: unknown, rowNumber: number, errors: string[]): FixtureImportGoal[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    errors.push(`Fila ${rowNumber}: "goles" debe ser una lista.`);
    return [];
  }

  return value.flatMap((item, index) => {
    const goal = asRecord(item);
    const jugador = asTrimmedString(goal?.jugador);
    const equipo = goal?.equipo;
    if (!jugador || (equipo !== undefined && equipo !== 'canv' && equipo !== 'rival')) {
      errors.push(`Fila ${rowNumber}, gol ${index + 1}: indicá jugador y equipo "canv" o "rival".`);
      return [];
    }
    return [{ jugador, minuto: asTrimmedString(goal?.minuto) || undefined, equipo }];
  });
}

function parseCards(value: unknown, rowNumber: number, errors: string[]): FixtureImportCard[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    errors.push(`Fila ${rowNumber}: "tarjetas" debe ser una lista.`);
    return [];
  }

  return value.flatMap((item, index) => {
    const card = asRecord(item);
    const jugador = asTrimmedString(card?.jugador);
    const tipo = card?.tipo;
    const equipo = card?.equipo;
    const sancion = card?.sancion_fechas;
    if (
      !jugador ||
      (tipo !== 'amarilla' && tipo !== 'roja') ||
      (equipo !== undefined && equipo !== 'canv' && equipo !== 'rival') ||
      (sancion !== undefined && (!Number.isInteger(sancion) || Number(sancion) < 0))
    ) {
      errors.push(
        `Fila ${rowNumber}, tarjeta ${index + 1}: revisá jugador, tipo, equipo y sanción.`,
      );
      return [];
    }
    return [
      {
        jugador,
        tipo,
        minuto: asTrimmedString(card?.minuto) || undefined,
        motivo: asTrimmedString(card?.motivo) || undefined,
        equipo,
        sancion_fechas: sancion === undefined ? undefined : Number(sancion),
      },
    ];
  });
}

/** Convierte el lote pegado por administración a registros seguros para importar. */
export function parseFixtureImport(input: string): ParsedFixtureImport {
  const errors: string[] = [];
  let value: unknown;
  try {
    value = JSON.parse(input);
  } catch {
    return { rows: [], errors: ['El contenido debe ser JSON válido.'] };
  }

  const objectValue = asRecord(value);
  const sourceRows: unknown[] | null = Array.isArray(value)
    ? value
    : objectValue && Array.isArray(objectValue.partidos)
      ? objectValue.partidos
      : null;
  if (!sourceRows) {
    return { rows: [], errors: ['Usá una lista de partidos o un objeto con la clave "partidos".'] };
  }

  const seen = new Set<string>();
  const rows = sourceRows.flatMap((item, index) => {
    const rowNumber = index + 1;
    const record = asRecord(item);
    if (!record) {
      errors.push(`Fila ${rowNumber}: el partido debe ser un objeto.`);
      return [];
    }

    const categoria = normalizeCategory(asTrimmedString(record.categoria));
    const fecha = asTrimmedString(record.fecha);
    const hora = asTrimmedString(record.hora);
    const rival = asTrimmedString(record.rival);
    const resultado = asTrimmedString(record.resultado);
    const localia = record.localia;
    const supported = IMPORTABLE_FIXTURE_CATEGORIES.includes(
      categoria as ImportableFixtureCategory,
    );
    if (!supported) {
      errors.push(
        `Fila ${rowNumber}: la categoría debe ser Primera, Reserva Sub-25 o Primera Femenino. Pre-Veteranos no se importa.`,
      );
    }
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
      Number.isNaN(new Date(`${fecha}T12:00:00Z`).getTime())
    ) {
      errors.push(`Fila ${rowNumber}: "fecha" debe tener formato AAAA-MM-DD.`);
    }
    if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) {
      errors.push(`Fila ${rowNumber}: "hora" debe tener formato HH:MM.`);
    }
    if (!rival) errors.push(`Fila ${rowNumber}: falta el rival.`);
    if (!/^\d+\s*-\s*\d+$/.test(resultado)) {
      errors.push(`Fila ${rowNumber}: "resultado" debe ser CANV-rival, por ejemplo "2-1".`);
    }
    if (localia !== undefined && localia !== 'local' && localia !== 'visitante') {
      errors.push(`Fila ${rowNumber}: "localia" debe ser "local" o "visitante".`);
    }

    const goals = parseGoals(record.goles, rowNumber, errors);
    const cards = parseCards(record.tarjetas, rowNumber, errors);
    const key = `${categoria}|${fecha}|${rival.toLocaleLowerCase()}`;
    if (seen.has(key)) errors.push(`Fila ${rowNumber}: el partido está repetido dentro del lote.`);
    seen.add(key);

    if (!supported || !fecha || !rival || !resultado) return [];
    return [
      {
        categoria: categoria as ImportableFixtureCategory,
        fecha,
        hora: hora || undefined,
        fecha_numero: asTrimmedString(record.fecha_numero) || undefined,
        rival,
        resultado: resultado.replace(/\s/g, ''),
        localia: localia as 'local' | 'visitante' | undefined,
        torneo: asTrimmedString(record.torneo) || undefined,
        goles: goals,
        tarjetas: cards,
      },
    ];
  });

  return { rows, errors };
}

export function toMatchGoals(goals: FixtureImportGoal[], team: 'canv' | 'rival'): MatchGoal[] {
  return goals
    .filter((goal) => (goal.equipo || 'canv') === team)
    .map((goal) => ({ player: goal.jugador, minute: goal.minuto, is_canv: team === 'canv' }));
}

/** Convierte el resultado CANV-rival a los goles locales y visitantes persistidos. */
export function toHomeAwayScore(row: Pick<FixtureImportRow, 'resultado' | 'localia'>): {
  homeScore: number;
  awayScore: number;
} {
  const [canvScore, rivalScore] = row.resultado.split('-').map(Number);
  return row.localia === 'visitante'
    ? { homeScore: rivalScore, awayScore: canvScore }
    : { homeScore: canvScore, awayScore: rivalScore };
}

export function normalizedImportText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]/g, '');
}
