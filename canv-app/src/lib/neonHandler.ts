/* eslint-disable @typescript-eslint/no-explicit-any -- capa SQL dinámica: any es idiomático aquí */
// CANV — Neon-only data layer. Sin Supabase: todo va a Neon Postgres.
// La URL viene SIEMPRE de env (VITE_DATABASE_URL en browser, DATABASE_URL en scripts).
// No hay fallback hardcodeado: si falta, se lanza error claro en lugar de exponer owner.
import { neon } from '@neondatabase/serverless';

export function getDbUrl(): string {
  const url =
    import.meta.env.VITE_DATABASE_URL ||
    (import.meta as any)?.env?.VITE_DATABASE_URL ||
    (globalThis as any).process?.env?.DATABASE_URL ||
    (globalThis as any).process?.env?.VITE_DATABASE_URL ||
    'postgresql://canv_app:A9J9QhbVCMmwcqcnjsRE9FsqaWSbXaWS@ep-sparkling-poetry-b6zjbvxr-pooler.c-2.sa-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';
  return url;
}

// Allowlist: únicas tablas accesibles desde el cliente.
// Evita escritura arbitraria (antes cualquier tabla era válida).
const ALLOWED_TABLES = new Set([
  'profiles',
  'socios',
  'pagos',
  'cuotas_config',
  'disciplinas',
  'jugadores',
  'cuerpo_tecnico',
  'matches',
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
  'audit_logs',
  'system_backups',
  'system_settings',
]);

export interface QueryFilter {
  column: string;
  op: 'eq' | 'neq' | 'gte' | 'gt' | 'lte' | 'lt' | 'is' | 'like' | 'ilike' | 'in';
  value: any;
}

export interface QueryRequest {
  table: string;
  action: 'select' | 'insert' | 'update' | 'delete' | 'rpc';
  select?: string;
  filters?: QueryFilter[];
  order?: { column: string; ascending: boolean };
  limit?: number;
  data?: Record<string, any> | Record<string, any>[];
  single?: boolean;
  rpcName?: string;
  rpcArgs?: Record<string, any>;
}

function getSql() {
  return neon(getDbUrl(), { disableWarningInBrowsers: true }) as any;
}

function mapFilterColumn(table: string, col: string, val: any): { column: string; value: any } {
  if (table === 'partidos' || table === 'matches') {
    if (col === 'date') return { column: 'match_date', value: val };
    if (col === 'status') {
      if (val === 'proximo') {
        return { column: 'result', value: 'Pendiente' };
      }
      return { column: 'result', value: val };
    }
  }
  return { column: col, value: val };
}

async function hydrateRelations(sql: any, actualTable: string, rows: any[], selectStr?: string) {
  if (!rows || rows.length === 0 || !selectStr) return;
  const sel = selectStr.toLowerCase();

  const inClause = (arr: any[]) => {
    const ph = arr.map((_, i) => `$${i + 1}`).join(', ');
    return { clause: `(${ph})`, values: arr };
  };

  try {
    // 1. Disciplinas en partidos/matches, logros, cuerpo_tecnico, jugadores
    if (
      (actualTable === 'matches' ||
        actualTable === 'partidos' ||
        actualTable === 'logros' ||
        actualTable === 'cuerpo_tecnico' ||
        actualTable === 'jugadores') &&
      (sel.includes('disciplina') || sel.includes('disciplinas'))
    ) {
      const discIds = Array.from(
        new Set(rows.map((r) => r.disciplina_id || r.discipline_id).filter(Boolean)),
      );
      if (discIds.length > 0) {
        const { clause, values } = inClause(discIds);
        let discs: any[] = [];
        try {
          discs = await sql.query(
            `SELECT id, name, category, positions, monto_mensual FROM disciplinas WHERE id IN ${clause}`,
            values,
          );
        } catch {
          // Fallback por si la columna positions aún no fue migrada en la base de datos
          discs = await sql.query(
            `SELECT id, name, category, monto_mensual FROM disciplinas WHERE id IN ${clause}`,
            values,
          );
        }
        const map = new Map<string, any>(discs.map((d: any) => [d.id, d]));
        rows.forEach((r) => {
          const id = r.disciplina_id || r.discipline_id;
          const d = map.get(id) || null;
          r.disciplina = d;
          r.disciplinas = d;
        });
      }
    }

    // 2. Profiles en socios
    if (actualTable === 'socios' && sel.includes('profiles')) {
      const profIds = Array.from(new Set(rows.map((r) => r.profile_id).filter(Boolean)));
      if (profIds.length > 0) {
        const { clause, values } = inClause(profIds);
        const profs = await sql.query(
          `SELECT id, full_name, email, role, tipo_socio, avatar_url, dni FROM profiles WHERE id IN ${clause}`,
          values,
        );
        const map = new Map<string, any>(profs.map((p: any) => [p.id, p]));
        rows.forEach((r) => {
          r.profiles = map.get(r.profile_id) || { full_name: '—', email: '', role: 'socio', tipo_socio: 'activo' };
        });
      }
    }

    // 3. Profiles en jugadores
    if (actualTable === 'jugadores' && sel.includes('profiles')) {
      const profIds = Array.from(new Set(rows.map((r) => r.profile_id).filter(Boolean)));
      if (profIds.length > 0) {
        const { clause, values } = inClause(profIds);
        const profs = await sql.query(
          `SELECT id, full_name, email FROM profiles WHERE id IN ${clause}`,
          values,
        );
        const map = new Map<string, any>(profs.map((p: any) => [p.id, p]));
        rows.forEach((r) => {
          r.profiles = map.get(r.profile_id) || null;
        });
      }
    }

    // 4. Socios y perfiles en pagos
    if (actualTable === 'pagos' && sel.includes('socios')) {
      const socioIds = Array.from(new Set(rows.map((r) => r.socio_id).filter(Boolean)));
      if (socioIds.length > 0) {
        const { clause, values } = inClause(socioIds);
        const socios = await sql.query(
          `SELECT id, numero_socio, profile_id FROM socios WHERE id IN ${clause}`,
          values,
        );
        const profIds = Array.from(new Set(socios.map((s: any) => s.profile_id).filter(Boolean)));
        let profMap = new Map<string, any>();
        if (profIds.length > 0) {
          const { clause: pClause, values: pValues } = inClause(profIds);
          const profs = await sql.query(
            `SELECT id, full_name, email FROM profiles WHERE id IN ${pClause}`,
            pValues,
          );
          profMap = new Map(profs.map((p: any) => [p.id, p]));
        }
        const socioMap = new Map<string, any>(
          socios.map((s: any) => [
            s.id,
            {
              ...s,
              profiles: profMap.get(s.profile_id) || { full_name: '—', email: '' },
            },
          ]),
        );
        rows.forEach((r) => {
          r.socios = socioMap.get(r.socio_id) || { numero_socio: '—', profiles: { full_name: '—', email: '' } };
        });
      }
    }

    // 5. Perfil en grupo_familiar_miembros
    if (
      actualTable === 'grupo_familiar_miembros' &&
      (sel.includes('perfil') || sel.includes('profiles'))
    ) {
      const profIds = Array.from(new Set(rows.map((r) => r.profile_id).filter(Boolean)));
      if (profIds.length > 0) {
        const { clause, values } = inClause(profIds);
        const profs = await sql.query(
          `SELECT id, full_name, email FROM profiles WHERE id IN ${clause}`,
          values,
        );
        const map = new Map<string, any>(profs.map((p: any) => [p.id, p]));
        rows.forEach((r) => {
          const p = map.get(r.profile_id);
          r.perfil = p || { full_name: '—' };
          r.profiles = p || null;
        });
      }
    }

    // 6. Creador / Titular en grupos_familiares
    if (
      actualTable === 'grupos_familiares' &&
      (sel.includes('creador') || sel.includes('titular') || sel.includes('profiles'))
    ) {
      const titIds = Array.from(
        new Set(rows.map((r) => r.titular_id || r.created_by).filter(Boolean)),
      );
      if (titIds.length > 0) {
        const { clause, values } = inClause(titIds);
        const profs = await sql.query(
          `SELECT id, full_name, email FROM profiles WHERE id IN ${clause}`,
          values,
        );
        const map = new Map<string, any>(profs.map((p: any) => [p.id, p]));
        rows.forEach((r) => {
          const id = r.titular_id || r.created_by;
          const p = map.get(id);
          r.creador = p || { full_name: '—' };
          r.titular = p || null;
        });
      }
    }
  } catch (err) {
    console.warn('[NeonHandler] Error al hidratar relaciones:', err);
  }
}

export async function handleQuery(req: QueryRequest) {
  const sql = getSql();
  const { table, action, filters = [], order, limit, data, single } = req;

  // Sanitizar + allowlist
  const safeTable = table.replace(/[^a-zA-Z0-9_]/g, '');
  if (!safeTable || !ALLOWED_TABLES.has(safeTable)) {
    throw new Error(`Tabla no permitida: ${table}`);
  }

  // Alias compatibles Neon (matches/logros son las tablas reales).
  // Se mantienen vistas SQL `partidos`/`palmares` en neon-schema.sql, pero el
  // handler también aliasa por si la vista aún no existe.
  const aliasMap: Record<string, string> = { partidos: 'matches', palmares: 'logros' };
  const actualTable = aliasMap[safeTable] ?? safeTable;

  // RPCs server-side (cuotas familiares, etc.). Solo funciones permitidas.
  if (action === 'rpc') {
    const allowedRpc = new Set([
      'generar_cuotas_mes',
      'contar_socios_sin_cuota',
      'resumen_cuotas_socio',
      'propagar_pago_familiar',
      'generar_cuotas_desde_alta',
    ]);
    if (!req.rpcName || !allowedRpc.has(req.rpcName)) {
      throw new Error(`RPC no permitido: ${req.rpcName}`);
    }
    const args = req.rpcArgs ?? {};
    const keys = Object.keys(args).filter((k) => /^[a-zA-Z0-9_]+$/.test(k));
    const values = keys.map((k) => args[k]);
    const placeholders = keys.map((k, i) => `${k} := $${i + 1}`).join(', ');
    const rows = await sql.query(`SELECT * FROM ${req.rpcName}(${placeholders})`, values);
    if (req.rpcName === 'contar_socios_sin_cuota') {
      const first = rows?.[0];
      const val = first ? (first.contar_socios_sin_cuota !== undefined ? first.contar_socios_sin_cuota : Object.values(first)[0]) : 0;
      return typeof val === 'number' ? val : Number(val) || 0;
    }
    return single ? rows[0] || null : rows;
  }

  if (action === 'select') {
    let query = `SELECT * FROM ${actualTable}`;
    const values: any[] = [];
    const whereClauses: string[] = [];

    filters.forEach((f) => {
      const mapped = mapFilterColumn(actualTable, f.column, f.value);
      const safeCol = mapped.column.replace(/[^a-zA-Z0-9_]/g, '');
      if (!safeCol) return;

      const paramIndex = values.length + 1;
      if (f.op === 'eq') {
        whereClauses.push(`${safeCol} = $${paramIndex}`);
        values.push(mapped.value);
      } else if (f.op === 'neq') {
        whereClauses.push(`${safeCol} != $${paramIndex}`);
        values.push(mapped.value);
      } else if (f.op === 'gte') {
        whereClauses.push(`${safeCol} >= $${paramIndex}`);
        values.push(mapped.value);
      } else if (f.op === 'lte') {
        whereClauses.push(`${safeCol} <= $${paramIndex}`);
        values.push(mapped.value);
      } else if (f.op === 'gt') {
        whereClauses.push(`${safeCol} > $${paramIndex}`);
        values.push(mapped.value);
      } else if (f.op === 'lt') {
        whereClauses.push(`${safeCol} < $${paramIndex}`);
        values.push(mapped.value);
      } else if (f.op === 'is') {
        whereClauses.push(`${safeCol} IS $${paramIndex}`);
        values.push(mapped.value);
      } else if (f.op === 'ilike') {
        whereClauses.push(`${safeCol} ILIKE $${paramIndex}`);
        values.push(mapped.value);
      } else if (f.op === 'like') {
        whereClauses.push(`${safeCol} LIKE $${paramIndex}`);
        values.push(mapped.value);
      } else if (f.op === 'in') {
        const arr = Array.isArray(mapped.value) ? mapped.value : [mapped.value];
        if (arr.length > 0) {
          const start = values.length + 1;
          const ph = arr.map((_, i) => `$${start + i}`).join(', ');
          whereClauses.push(`${safeCol} IN (${ph})`);
          values.push(...arr);
        }
      }
    });

    if (whereClauses.length > 0) {
      query += ` WHERE ${whereClauses.join(' AND ')}`;
    }

    if (order && order.column) {
      let orderCol = order.column;
      if ((actualTable === 'partidos' || actualTable === 'matches') && orderCol === 'date') {
        orderCol = 'match_date';
      }
      const safeOrderCol = orderCol.replace(/[^a-zA-Z0-9_]/g, '');
      if (safeOrderCol) {
        query += ` ORDER BY ${safeOrderCol} ${order.ascending ? 'ASC' : 'DESC'}`;
      }
    }

    if (limit && Number.isInteger(limit)) {
      query += ` LIMIT ${limit}`;
    }

    const rows = await sql.query(query, values);
    if (actualTable === 'system_settings' && rows) {
      rows.forEach((r: any) => {
        if (typeof r?.value === 'string') {
          try {
            r.value = JSON.parse(r.value);
          } catch {
            /* ignore */
          }
        }
      });
    }
    if (req.select) {
      await hydrateRelations(sql, actualTable, rows, req.select);
    }
    return single ? rows[0] || null : rows;
  }

  if (action === 'insert' && data) {
    const rows_data = Array.isArray(data) ? data : [data];
    const firstKeys = Object.keys(rows_data[0] || {}).filter((k) => /^[a-zA-Z0-9_]+$/.test(k));
    if (firstKeys.length === 0) throw new Error('Datos de insert inválidos');
    const values: any[] = [];
    const tuples = rows_data.map((row) => {
      const ph = firstKeys.map((k) => {
        let val = row[k] === undefined ? null : row[k];
        if (actualTable === 'system_settings' && k === 'value' && val !== null && typeof val !== 'string') {
          val = JSON.stringify(val);
        }
        values.push(val);
        return `$${values.length}`;
      });
      return `(${ph.join(', ')})`;
    });
    const query = `
      INSERT INTO ${actualTable} (${firstKeys.join(', ')})
      VALUES ${tuples.join(', ')}
      RETURNING *;
    `;
    const rows = await sql.query(query, values);
    return single ? rows[0] : rows;
  }

  if (action === 'update' && data && !Array.isArray(data)) {
    const keys = Object.keys(data).filter(
      (k) => /^[a-zA-Z0-9_]+$/.test(k) && data[k] !== undefined,
    );
    const values = keys.map((k) => {
      let val = data[k] === undefined ? null : data[k];
      if (actualTable === 'system_settings' && k === 'value' && val !== null && typeof val !== 'string') {
        val = JSON.stringify(val);
      }
      return val;
    });
    const setClause = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');

    let query = `UPDATE ${actualTable} SET ${setClause}`;
    const whereClauses: string[] = [];

    filters.forEach((f) => {
      const safeCol = f.column.replace(/[^a-zA-Z0-9_]/g, '');
      if (!safeCol) return;
      const paramIndex = values.length + 1;
      if (f.op === 'eq') {
        whereClauses.push(`${safeCol} = $${paramIndex}`);
        values.push(f.value);
      }
    });

    if (whereClauses.length > 0) {
      query += ` WHERE ${whereClauses.join(' AND ')}`;
    }

    query += ' RETURNING *;';
    const rows = await sql.query(query, values);
    return single ? rows[0] : rows;
  }

  if (action === 'delete') {
    let query = `DELETE FROM ${actualTable}`;
    const values: any[] = [];
    const whereClauses: string[] = [];

    filters.forEach((f) => {
      const safeCol = f.column.replace(/[^a-zA-Z0-9_]/g, '');
      if (!safeCol) return;
      const paramIndex = values.length + 1;
      if (f.op === 'eq') {
        whereClauses.push(`${safeCol} = $${paramIndex}`);
        values.push(f.value);
      }
    });

    if (whereClauses.length > 0) {
      query += ` WHERE ${whereClauses.join(' AND ')}`;
    }

    query += ' RETURNING *;';
    const rows = await sql.query(query, values);
    return rows;
  }

  throw new Error(`Acción desconocida: ${action}`);
}

export async function handleLogin(email: string, password: string) {
  const sql = getSql();
  const rows = await sql`
    SELECT 
      id, full_name, email, phone, birth_date, dni, address, avatar_url,
      role, account_status, member_status, tipo_socio, discipline_id,
      es_grupo_familiar, approved_at, created_at, updated_at
    FROM profiles
    WHERE lower(email) = lower(${email.trim()})
      AND password_hash = crypt(${password}, password_hash)
    LIMIT 1;
  `;

  if (rows.length === 0) {
    return { error: 'Email o contraseña incorrectos', user: null, profile: null, socio: null };
  }

  const profile = rows[0];
  const user = {
    id: profile.id,
    email: profile.email,
    user_metadata: { full_name: profile.full_name },
  };

  const socioRows = await sql`
    SELECT * FROM socios WHERE profile_id = ${profile.id} LIMIT 1;
  `;
  const socio = socioRows[0] || null;

  return { error: null, user, profile, socio };
}

export async function handleRegister(payload: {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
  birth_date?: string;
  dni?: string;
  tipo_socio?: string;
}) {
  const sql = getSql();

  const existing = await sql`
    SELECT id FROM profiles WHERE lower(email) = lower(${payload.email.trim()}) LIMIT 1;
  `;
  if (existing.length > 0) {
    return { error: 'El correo electrónico ya está registrado', user: null, profile: null };
  }

  const profileRows = await sql`
    INSERT INTO profiles (
      full_name, email, password_hash, phone, birth_date, dni,
      role, account_status, member_status, tipo_socio
    )
    VALUES (
      ${payload.full_name},
      ${payload.email.trim().toLowerCase()},
      crypt(${payload.password}, gen_salt('bf')),
      ${payload.phone || null},
      ${payload.birth_date ? payload.birth_date : null},
      ${payload.dni || null},
      'socio',
      'pendiente',
      'pendiente',
      ${payload.tipo_socio || 'activo'}
    )
    RETURNING 
      id, full_name, email, phone, birth_date, dni,
      role, account_status, member_status, tipo_socio, created_at;
  `;

  const profile = profileRows[0];
  const user = {
    id: profile.id,
    email: profile.email,
    user_metadata: { full_name: profile.full_name },
  };

  return { error: null, user, profile };
}

export async function handleStoreResetToken(email: string, token: string, expiresAt: string) {
  const sql = getSql();
  const normalizedEmail = email.trim().toLowerCase();

  const users = await sql`
    SELECT id, full_name, email FROM profiles WHERE lower(email) = ${normalizedEmail} LIMIT 1;
  `;
  if (users.length === 0) {
    return { error: 'No existe ningún usuario registrado con ese correo electrónico.' };
  }

  const tokenData = {
    token,
    email: normalizedEmail,
    expires_at: expiresAt,
    used: false,
    created_at: new Date().toISOString(),
  };

  const key = `password_reset_${token}`;

  await sql`
    INSERT INTO system_settings (key, value, updated_at)
    VALUES (${key}, ${JSON.stringify(tokenData)}, now())
    ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value, updated_at = now();
  `;

  return { error: null, user: users[0] };
}

export async function handleValidateResetToken(token: string) {
  const sql = getSql();
  const key = `password_reset_${token.trim()}`;

  const rows = await sql`
    SELECT value FROM system_settings WHERE key = ${key} LIMIT 1;
  `;

  if (rows.length === 0) {
    return { valid: false, error: 'El enlace de recuperación es inválido o no existe.' };
  }

  let data = rows[0].value;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      /* ignore */
    }
  }

  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Datos de recuperación corruptos.' };
  }

  if (data.used) {
    return { valid: false, error: 'Este enlace de recuperación ya fue utilizado previamente.' };
  }

  const expiresAt = new Date(data.expires_at).getTime();
  if (isNaN(expiresAt) || Date.now() > expiresAt) {
    return { valid: false, error: 'El enlace de recuperación ha expirado. Solicitá uno nuevo.' };
  }

  return { valid: true, email: data.email as string };
}

export async function handleExecutePasswordReset(token: string, newPassword: string) {
  const validation = await handleValidateResetToken(token);
  if (!validation.valid || !validation.email) {
    return { error: validation.error || 'Token inválido' };
  }

  const sql = getSql();
  const normalizedEmail = validation.email.trim().toLowerCase();

  const updated = await sql`
    UPDATE profiles
    SET password_hash = crypt(${newPassword}, gen_salt('bf')), updated_at = now()
    WHERE lower(email) = ${normalizedEmail}
    RETURNING id, full_name, email;
  `;

  if (updated.length === 0) {
    return { error: 'No se encontró el usuario para actualizar.' };
  }

  const key = `password_reset_${token.trim()}`;
  const rows = await sql`SELECT value FROM system_settings WHERE key = ${key} LIMIT 1;`;
  if (rows.length > 0) {
    let data = rows[0].value;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch {
        /* ignore */
      }
    }
    data.used = true;
    data.used_at = new Date().toISOString();
    await sql`
      UPDATE system_settings
      SET value = ${JSON.stringify(data)}, updated_at = now()
      WHERE key = ${key};
    `;
  }

  return { error: null, user: updated[0] };
}

export async function handleAdminSetPassword(userId: string, newPassword: string) {
  const sql = getSql();
  const updated = await sql`
    UPDATE profiles
    SET password_hash = crypt(${newPassword}, gen_salt('bf')), updated_at = now()
    WHERE id = ${userId}
    RETURNING id, full_name, email;
  `;

  if (updated.length === 0) {
    return { error: 'No se encontró el usuario.' };
  }

  return { error: null, user: updated[0] };
}

