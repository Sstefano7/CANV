// ============================================================
// CANV — Date Utilities
// ============================================================

/** Fecha técnica para partidos confirmados sin día ni horario publicados. */
export const TBD_MATCH_DATE = '9999-12-31T00:00:00.000Z';

export function isTbdMatchDate(dateStr: string): boolean {
  return dateStr === TBD_MATCH_DATE;
}

export function formatMatchDate(dateStr: string): string {
  if (isTbdMatchDate(dateStr)) return 'Fecha y horario a definir';

  const date = new Date(dateStr);
  return date.toLocaleDateString('es-AR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays} días`;
  if (diffDays < 30)
    return `Hace ${Math.floor(diffDays / 7)} semana${Math.floor(diffDays / 7) > 1 ? 's' : ''}`;
  return formatDate(dateStr);
}

export function formatRibbonMatch(dateStr: string): {
  weekday: string;
  dayMonth: string;
  time: string;
} {
  const date = new Date(dateStr);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return {
    weekday: date.toLocaleDateString('es-AR', { weekday: 'long' }),
    dayMonth: date.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }),
    time: `${hours}:${minutes}`,
  };
}

export function isPast(dateStr: string): boolean {
  if (isTbdMatchDate(dateStr)) return false;
  return new Date(dateStr) < new Date();
}

export function isFuture(dateStr: string): boolean {
  if (isTbdMatchDate(dateStr)) return true;
  return new Date(dateStr) > new Date();
}

export function formatMonth(month: number, year: number): string {
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
}
