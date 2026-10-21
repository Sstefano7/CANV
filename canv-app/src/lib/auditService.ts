import { db } from './db';

export interface AuditLogEntry {
  id: string;
  user_id?: string | null;
  user_email?: string | null;
  user_name?: string | null;
  action: string;
  entity: string;
  entity_id?: string | null;
  details?: Record<string, unknown> | null;
  ip_address?: string | null;
  created_at: string;
}

export interface SystemLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  source: string;
  message: string;
  details?: unknown;
}

export interface BackupRecord {
  id: string;
  filename: string;
  backup_type: 'manual' | 'programado';
  status: 'completado' | 'fallido' | 'en_progreso';
  tables_included: string[];
  total_records: number;
  size_bytes: number;
  created_by: string;
  notes?: string;
  created_at: string;
}

export interface ScheduledBackupConfig {
  enabled: boolean;
  frequency: 'daily' | 'weekly' | 'monthly';
  time: string; // HH:mm
  last_run?: string | null;
  next_run?: string | null;
  retention_count: number;
}

const LOCAL_AUDIT_KEY = 'canv_audit_logs';
const LOCAL_SYSTEM_LOGS_KEY = 'canv_system_logs';
const LOCAL_BACKUP_HISTORY_KEY = 'canv_backup_history';
const LOCAL_SCHEDULED_CONFIG_KEY = 'canv_scheduled_backup_config';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ── In-Memory Ring Buffer de System Logs ────────────────────────────
const systemLogBuffer: SystemLogEntry[] = [];
const MAX_SYSTEM_LOGS = 200;

export function recordSystemLog(
  level: 'info' | 'warn' | 'error',
  source: string,
  message: string,
  details?: unknown,
): void {
  const entry: SystemLogEntry = {
    id: 'slog_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    timestamp: new Date().toISOString(),
    level,
    source,
    message,
    details: details
      ? typeof details === 'object'
        ? JSON.parse(JSON.stringify(details))
        : details
      : undefined,
  };

  systemLogBuffer.unshift(entry);
  if (systemLogBuffer.length > MAX_SYSTEM_LOGS) {
    systemLogBuffer.pop();
  }

  try {
    const raw = localStorage.getItem(LOCAL_SYSTEM_LOGS_KEY);
    const stored: SystemLogEntry[] = raw ? JSON.parse(raw) : [];
    stored.unshift(entry);
    if (stored.length > 100) stored.pop();
    localStorage.setItem(LOCAL_SYSTEM_LOGS_KEY, JSON.stringify(stored));
  } catch {
    // LocalStorage quota or unavailable
  }
}

export function getSystemLogs(): SystemLogEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_SYSTEM_LOGS_KEY);
    const stored: SystemLogEntry[] = raw ? JSON.parse(raw) : [];
    const ids = new Set(systemLogBuffer.map((s) => s.id));
    const merged = [...systemLogBuffer];
    for (const item of stored) {
      if (!ids.has(item.id)) {
        merged.push(item);
        ids.add(item.id);
      }
    }
    return merged.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  } catch {
    return systemLogBuffer;
  }
}

export function clearSystemLogs(): void {
  systemLogBuffer.length = 0;
  try {
    localStorage.removeItem(LOCAL_SYSTEM_LOGS_KEY);
  } catch {
    // noop
  }
}

// ── AUDITORÍA ───────────────────────────────────────────────────────

export async function logAuditEvent(params: {
  action: string;
  entity: string;
  entity_id?: string | null;
  details?: Record<string, unknown>;
  user?: { id?: string; email?: string; full_name?: string } | null;
}): Promise<void> {
  const now = new Date().toISOString();
  const id = generateUuid();
  const userId = params.user?.id && UUID_REGEX.test(params.user.id) ? params.user.id : null;

  const entry: AuditLogEntry = {
    id,
    user_id: userId,
    user_email: params.user?.email || 'admin@canv.com',
    user_name: params.user?.full_name || 'Administrador',
    action: params.action,
    entity: params.entity,
    entity_id: params.entity_id || null,
    details: params.details || null,
    ip_address: '127.0.0.1 (Web Portal)',
    created_at: now,
  };

  // 1. Guardar en localStorage como respaldo local
  try {
    const raw = localStorage.getItem(LOCAL_AUDIT_KEY);
    const list: AuditLogEntry[] = raw ? JSON.parse(raw) : [];
    list.unshift(entry);
    if (list.length > 200) list.pop();
    localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }

  // 2. Registrar en el servidor: la identidad (usuario, email, IP) la deriva el
  // backend desde la sesión. El respaldo local anterior se conserva como caché.
  try {
    const res = await fetch('/api/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        table: 'audit_logs',
        action: 'insert',
        data: {
          action: entry.action,
          entity: entry.entity,
          entity_id: entry.entity_id,
          details: entry.details,
        },
      }),
    });
    if (!res.ok) {
      recordSystemLog(
        'warn',
        'AuditService',
        'El servidor rechazó el evento de auditoría:',
        res.status,
      );
    }
  } catch (err) {
    recordSystemLog('warn', 'AuditService', 'No se pudo guardar en audit_logs del servidor:', err);
  }
}

export async function fetchAuditLogs(): Promise<AuditLogEntry[]> {
  try {
    const { data, error } = await db
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (!error && Array.isArray(data) && data.length > 0) {
      return data as AuditLogEntry[];
    }
  } catch {
    // Si la base de datos no está disponible, intentar desde localStorage
  }

  // Fallback a localStorage
  try {
    const raw = localStorage.getItem(LOCAL_AUDIT_KEY);
    if (raw) {
      const parsed: AuditLogEntry[] = JSON.parse(raw);
      return parsed.sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
    }
  } catch {
    // noop
  }

  return [];
}

// ── BACKUPS DEL SISTEMA ─────────────────────────────────────────────

export const ALL_BACKUP_TABLES = [
  'profiles',
  'socios',
  'pagos',
  'cuotas_config',
  'disciplinas',
  'jugadores',
  'cuerpo_tecnico',
  'partidos',
  'noticias',
  'galeria',
  'sponsors',
  'productos',
  'logros',
  'palmares',
  'grupos_familiares',
  'grupo_familiar_miembros',
  'pagos_profesores',
  'system_settings',
  'audit_logs',
];

export async function generateFullDatabaseDump(userEmail = 'admin@canv.com'): Promise<{
  backupData: Record<string, unknown[]>;
  record: BackupRecord;
  jsonString: string;
  sqlDumpString: string;
}> {
  recordSystemLog('info', 'BackupService', 'Iniciando generación de backup completo...');

  const dump: Record<string, unknown[]> = {};
  let totalRecords = 0;
  const tablesIncluded: string[] = [];

  for (const table of ALL_BACKUP_TABLES) {
    try {
      const { data, error } = await db.from(table).select('*');
      if (!error && Array.isArray(data)) {
        // En profiles, preservar seguridad de contraseñas
        const sanitized = data.map((row: Record<string, unknown>) => {
          if (table === 'profiles' && row.password_hash) {
            return { ...row, password_hash: '[BCRYPT_HASH_PRESERVADO]' };
          }
          return row;
        });
        dump[table] = sanitized;
        totalRecords += sanitized.length;
        tablesIncluded.push(table);
      } else {
        dump[table] = [];
      }
    } catch {
      dump[table] = [];
    }
  }

  const now = new Date();
  const dateStr = now.toISOString().replace(/[:.]/g, '-').slice(0, 16);
  const filename = `canv_backup_${dateStr}.json`;

  const payload = {
    metadata: {
      club: 'Club Atlético Nueva Vizcaya (C.A.N.V.)',
      version: '2.0.0',
      exported_at: now.toISOString(),
      generated_by: userEmail,
      database: 'Neon PostgreSQL Serverless',
      total_tables: tablesIncluded.length,
      total_records: totalRecords,
    },
    tables: dump,
  };

  const jsonString = JSON.stringify(payload, null, 2);
  const sizeBytes = new Blob([jsonString]).size;

  // Generar representación SQL INSERTs
  let sqlDump = `-- ============================================================
-- C.A.N.V. - Backup de Base de Datos PostgreSQL (Neon)
-- Fecha: ${now.toLocaleString('es-AR')}
-- Generado por: ${userEmail}
-- Tablas incluidas: ${tablesIncluded.join(', ')}
-- Total registros: ${totalRecords}
-- ============================================================\n\n`;

  for (const table of tablesIncluded) {
    const rows = dump[table];
    if (!rows || rows.length === 0) continue;
    sqlDump += `-- Tabla: ${table} (${rows.length} filas)\n`;
    for (const r of rows) {
      const rowObj = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
      const cols = Object.keys(rowObj);
      const vals = cols.map((c) => {
        const v = rowObj[c];
        if (v === null || v === undefined) return 'NULL';
        if (typeof v === 'number' || typeof v === 'boolean') return String(v);
        if (Array.isArray(v)) {
          const arrEscaped = v.map((item) => `"${String(item).replace(/"/g, '\\"')}"`).join(',');
          return `'{${arrEscaped}}'`;
        }
        if (typeof v === 'object') {
          return `'${JSON.stringify(v).replace(/'/g, "''")}'`;
        }
        return `'${String(v).replace(/'/g, "''")}'`;
      });
      sqlDump += `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT DO NOTHING;\n`;
    }
    sqlDump += `\n`;
  }

  const record: BackupRecord = {
    id: generateUuid(),
    filename,
    backup_type: 'manual',
    status: 'completado',
    tables_included: tablesIncluded,
    total_records: totalRecords,
    size_bytes: sizeBytes,
    created_by: userEmail,
    created_at: now.toISOString(),
  };

  // Guardar en historial (Neon + localStorage)
  await saveBackupRecord(record);

  // Registrar en audit log
  await logAuditEvent({
    action: 'GENERAR_BACKUP_COMPLETO',
    entity: 'backups',
    entity_id: record.id,
    details: {
      archivo: filename,
      tamano_kb: (sizeBytes / 1024).toFixed(1),
      total_registros: totalRecords,
      tablas: tablesIncluded.length,
    },
    user: { email: userEmail },
  });

  recordSystemLog(
    'info',
    'BackupService',
    `Backup completado exitosamente: ${filename} (${totalRecords} registros)`,
  );

  return { backupData: dump, record, jsonString, sqlDumpString: sqlDump };
}

export function downloadBackupFile(
  content: string,
  filename: string,
  type: 'application/json' | 'text/sql' = 'application/json',
): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getLocalBackupHistory(): BackupRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_BACKUP_HISTORY_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // noop
  }
  return [];
}

export const getBackupHistory = getLocalBackupHistory;

export async function fetchBackupHistory(): Promise<BackupRecord[]> {
  try {
    const { data, error } = await db
      .from('system_backups')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (!error && Array.isArray(data) && data.length > 0) {
      return data as BackupRecord[];
    }
  } catch {
    // fallback a localStorage
  }
  return getLocalBackupHistory();
}

export async function saveBackupRecord(record: BackupRecord): Promise<void> {
  try {
    const list = getLocalBackupHistory();
    list.unshift(record);
    if (list.length > 50) list.pop();
    localStorage.setItem(LOCAL_BACKUP_HISTORY_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }

  // Guardar en la base de datos Neon
  try {
    await db.from('system_backups').insert({
      id: record.id,
      filename: record.filename,
      backup_type: record.backup_type,
      status: record.status,
      tables_included: record.tables_included,
      total_records: record.total_records,
      size_bytes: record.size_bytes,
      created_by: record.created_by,
      notes: record.notes || null,
      created_at: record.created_at,
    });
  } catch (err) {
    recordSystemLog(
      'warn',
      'BackupService',
      'No se pudo guardar en system_backups de base de datos:',
      err,
    );
  }
}

// ── CONFIGURACIÓN DE BACKUPS PROGRAMADOS ────────────────────────────

export function getScheduledBackupConfig(): ScheduledBackupConfig {
  const defaultCfg: ScheduledBackupConfig = {
    enabled: true,
    frequency: 'weekly',
    time: '03:00',
    last_run: null,
    next_run: calculateNextRun('weekly', '03:00'),
    retention_count: 5,
  };

  try {
    const raw = localStorage.getItem(LOCAL_SCHEDULED_CONFIG_KEY);
    if (raw) {
      return { ...defaultCfg, ...JSON.parse(raw) };
    }
  } catch {
    // noop
  }
  return defaultCfg;
}

export async function fetchScheduledBackupConfig(): Promise<ScheduledBackupConfig> {
  try {
    const { data } = await db
      .from('system_settings')
      .select('value')
      .eq('key', 'scheduled_backup_config')
      .maybeSingle();

    if (data && data.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      return { ...getScheduledBackupConfig(), ...parsed };
    }
  } catch {
    // fallback
  }
  return getScheduledBackupConfig();
}

export async function saveScheduledBackupConfig(config: ScheduledBackupConfig): Promise<void> {
  config.next_run = calculateNextRun(config.frequency, config.time);
  try {
    localStorage.setItem(LOCAL_SCHEDULED_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // noop
  }

  try {
    const { data: existing } = await db
      .from('system_settings')
      .select('id')
      .eq('key', 'scheduled_backup_config')
      .maybeSingle();

    if (existing) {
      await db
        .from('system_settings')
        .update({ value: config, updated_at: new Date().toISOString() })
        .eq('key', 'scheduled_backup_config');
    } else {
      await db.from('system_settings').insert({
        key: 'scheduled_backup_config',
        value: config,
      });
    }
  } catch (err) {
    recordSystemLog(
      'warn',
      'BackupService',
      'No se pudo persistir configuración en system_settings:',
      err,
    );
  }

  logAuditEvent({
    action: 'ACTUALIZAR_CONFIG_BACKUP_PROGRAMADO',
    entity: 'config_backups',
    details: {
      activo: config.enabled,
      frecuencia: config.frequency,
      hora: config.time,
      proxima_ejecucion: config.next_run,
    },
  });
}

function calculateNextRun(frequency: 'daily' | 'weekly' | 'monthly', time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  const next = new Date();
  next.setHours(hours || 3, minutes || 0, 0, 0);

  if (next <= new Date()) {
    if (frequency === 'daily') {
      next.setDate(next.getDate() + 1);
    } else if (frequency === 'weekly') {
      next.setDate(next.getDate() + 7);
    } else if (frequency === 'monthly') {
      next.setMonth(next.getMonth() + 1);
    }
  }
  return next.toISOString();
}
