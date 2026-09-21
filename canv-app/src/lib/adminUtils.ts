import type { PostgrestError } from '@supabase/supabase-js';

export function logAdminError(context: string, error: PostgrestError | Error | null): void {
  if (error) {
    const details = 'details' in error ? error.details : '';
    console.error(`[Admin] ${context}:`, error.message, details);
  }
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Ocurrió un error inesperado.';
}
