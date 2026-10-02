import { recordSystemLog } from './auditService';

export function logAdminError(context: string, error: unknown): void {
  if (error) {
    const message =
      typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : String(error);
    const details =
      typeof error === 'object' && error !== null && 'details' in error
        ? String((error as { details: unknown }).details)
        : '';
    console.error(`[Admin] ${context}:`, message, details);
    try {
      recordSystemLog('error', 'AdminModule', `${context}: ${message}`, details || undefined);
    } catch {
      // ignore
    }
  }
}


export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Ocurrió un error inesperado.';
}
