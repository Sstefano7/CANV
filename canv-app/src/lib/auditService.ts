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
    details: details ? (typeof details === 'object' ? JSON.parse(JSON.stringify(details)) : details) : undefined,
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
    return merged.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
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
  const entry: AuditLogEntry = {
    id: 'audit_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    user_id: params.user?.id || null,
    user_email: params.user?.email || 'superadmin@canv.com',
    user_name: params.user?.full_name || 'Super Admin',
    action: params.action,
    entity: params.entity,
    entity_id: params.entity_id || null,
    details: params.details || null,
    ip_address: '127.0.0.1 (Web Portal)',
    created_at: now,
  };

  // 1. Guardar siempre en localStorage como respaldo ininterrumpido
  try {
    const raw = localStorage.getItem(LOCAL_AUDIT_KEY);
    const list: AuditLogEntry[] = raw ? JSON.parse(raw) : [];
    list.unshift(entry);
    if (list.length > 200) list.pop();
    localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }

  // 2. Intentar guardar en la tabla audit_logs de Neon
  try {
    await db.from('audit_logs').insert({
      user_id: entry.user_id,
      user_email: entry.user_email,
      user_name: entry.user_name,
      action: entry.action,
      entity: entry.entity,
      entity_id: entry.entity_id,
      details: entry.details,
      ip_address: entry.ip_address,
    });
  } catch (err) {
    // Si la tabla aún no existe en Neon, queda registrado en localStorage
    recordSystemLog('warn', 'AuditService', 'No se pudo guardar en audit_logs de base de datos:', err);
  }
}

export async function fetchAuditLogs(): Promise<AuditLogEntry[]> {
  let dbLogs: AuditLogEntry[] = [];
  try {
    const { data, error } = await db
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(150);
    if (!error && Array.isArray(data)) {
      dbLogs = data as AuditLogEntry[];
    }
  } catch {
    // DB table might not exist yet
  }

  // Leer locales
  let localLogs: AuditLogEntry[] = [];
  try {
    const raw = localStorage.getItem(LOCAL_AUDIT_KEY);
    if (raw) localLogs = JSON.parse(raw);
  } catch {
    // noop
  }

  // Merge sin duplicados
  const map = new Map<string, AuditLogEntry>();
  for (const item of dbLogs) {
    map.set(item.id, item);
  }
  for (const item of localLogs) {
    if (!map.has(item.id)) {
      map.set(item.id, item);
    }
  }

  const result = Array.from(map.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  // Si no hay logs aún, proveer algunos eventos semilla para demostración
  if (result.length === 0) {
    return [
      {
        id: 'seed-1',
        user_email: 'admin@canv.com',
        user_name: 'Administrador C.A.N.V.',
        action: 'INICIO_SESION',
        entity: 'auth',
        details: { metodo: 'password', navegador: 'Chrome / Windows' },
        created_at: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
      },
      {
        id: 'seed-2',
        user_email: 'admin@canv.com',
        user_name: 'Administrador C.A.N.V.',
        action: 'ACTUALIZAR_ROL',
        entity: 'profiles',
        entity_id: 'bab6a9c4-32bd-46b6-9f09-447a85c7c3b1',
        details: { nuevo_rol: 'superadmin', usuario: 'Stefano Schneider' },
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
      },
      {
        id: 'seed-3',
        user_email: 'admin@canv.com',
        user_name: 'Administrador C.A.N.V.',
        action: 'SISTEMA_INICIALIZADO',
        entity: 'sistema',
        details: { motor: 'Neon PostgreSQL Serverless', version: '2.0.0' },
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
      },
    ];
  }

  return result;
}

// ── BACKUPS DEL SISTEMA ─────────────────────────────────────────────

export const ALL_BACKUP_TABLES = [
  'profiles',
  'socios',
  'cuotas_config',
  'disciplinas',
  'jugadores',
  'cuerpo_tecnico',
  'matches',
  'noticias',
  'galeria',
  'sponsors',
  'productos',
  'logros',
  'grupos_familiares',
  'pagos',
];

export async function generateFullDatabaseDump(userEmail = 'superadmin@canv.com'): Promise<{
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
        // En profiles, enmascarar o preservar hash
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
      version: '1.0.0',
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
        return `'${String(v).replace(/'/g, "''")}'`;
      });
      sqlDump += `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT DO NOTHING;\n`;
    }
    sqlDump += `\n`;
  }

  const record: BackupRecord = {
    id: 'bk_' + Date.now(),
    filename,
    backup_type: 'manual',
    status: 'completado',
    tables_included: tablesIncluded,
    total_records: totalRecords,
    size_bytes: sizeBytes,
    created_by: userEmail,
    created_at: now.toISOString(),
  };

  // Guardar en historial
  saveBackupRecord(record);

  // Registrar en audit log
  logAuditEvent({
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

  recordSystemLog('info', 'BackupService', `Backup completado exitosamente: ${filename} (${totalRecords} registros)`);

  return { backupData: dump, record, jsonString, sqlDumpString: sqlDump };
}

export function downloadBackupFile(content: string, filename: string, type: 'application/json' | 'text/sql' = 'application/json'): void {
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

export function getBackupHistory(): BackupRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_BACKUP_HISTORY_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // noop
  }
  return [];
}

export function saveBackupRecord(record: BackupRecord): void {
  try {
    const list = getBackupHistory();
    list.unshift(record);
    if (list.length > 50) list.pop();
    localStorage.setItem(LOCAL_BACKUP_HISTORY_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }

  // Intentar guardar en base de datos si la tabla existe
  try {
    db.from('system_backups')
      .insert({
        filename: record.filename,
        backup_type: record.backup_type,
        status: record.status,
        tables_included: record.tables_included,
        total_records: record.total_records,
        size_bytes: record.size_bytes,
        created_by: record.created_by,
        notes: record.notes || null,
      })
      .then(
        () => {},
        () => {},
      );
  } catch {
    // ignore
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

export function saveScheduledBackupConfig(config: ScheduledBackupConfig): void {
  config.next_run = calculateNextRun(config.frequency, config.time);
  try {
    localStorage.setItem(LOCAL_SCHEDULED_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // noop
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
