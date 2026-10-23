export type FifaStatKey =
  | 'pace'
  | 'shooting'
  | 'passing'
  | 'dribbling'
  | 'defending'
  | 'physical'
  | 'diving'
  | 'handling'
  | 'kicking'
  | 'reflexes'
  | 'speed'
  | 'positioning';

export type PlayerFifaStats = Partial<Record<FifaStatKey, number>>;

export type FifaAttribute = {
  key: FifaStatKey;
  label: string;
};

const OUTFIELD_ATTRIBUTES: FifaAttribute[] = [
  { key: 'pace', label: 'RIT' },
  { key: 'shooting', label: 'TIR' },
  { key: 'passing', label: 'PAS' },
  { key: 'dribbling', label: 'REG' },
  { key: 'defending', label: 'DEF' },
  { key: 'physical', label: 'FIS' },
];

const GOALKEEPER_ATTRIBUTES: FifaAttribute[] = [
  { key: 'diving', label: 'EST' },
  { key: 'handling', label: 'MAN' },
  { key: 'kicking', label: 'SAQ' },
  { key: 'reflexes', label: 'REF' },
  { key: 'speed', label: 'VEL' },
  { key: 'positioning', label: 'POS' },
];

export function isGoalkeeper(position: string): boolean {
  return /arquero|arquera/i.test(position);
}

export function fifaAttributesForPosition(position: string): FifaAttribute[] {
  return isGoalkeeper(position) ? GOALKEEPER_ATTRIBUTES : OUTFIELD_ATTRIBUTES;
}

export function isFifaRating(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 99;
}

export function hasCompleteFifaStats(stats: unknown, position: string): stats is PlayerFifaStats {
  if (!stats || typeof stats !== 'object' || Array.isArray(stats)) return false;

  const values = stats as Record<string, unknown>;
  return fifaAttributesForPosition(position).every((attribute) =>
    isFifaRating(values[attribute.key]),
  );
}

export function fifaOverall(stats: PlayerFifaStats, position: string): number {
  const attributes = fifaAttributesForPosition(position);
  const total = attributes.reduce((sum, attribute) => sum + (stats[attribute.key] ?? 0), 0);
  return Math.round(total / attributes.length);
}
