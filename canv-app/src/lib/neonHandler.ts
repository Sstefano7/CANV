import { neon } from '@neondatabase/serverless';

const DEFAULT_DATABASE_URL =
  'postgresql://neondb_owner:npg_4gzGul1apRTr@ep-sparkling-poetry-b6zjbvxr-pooler.c-2.sa-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

export function getDbUrl(): string {
  const metaEnv = (import.meta as any)?.env || {};
  const procEnv = (globalThis as any).process?.env || {};
  return (
    metaEnv.VITE_DATABASE_URL ||
    procEnv.DATABASE_URL ||
    procEnv.VITE_DATABASE_URL ||
    DEFAULT_DATABASE_URL
  );
}

export interface QueryFilter {
  column: string;
  op: 'eq' | 'neq' | 'gte' | 'gt' | 'lte' | 'lt' | 'is' | 'like' | 'ilike';
  value: any;
}

export interface QueryRequest {
  table: string;
  action: 'select' | 'insert' | 'update' | 'delete';
  select?: string;
  filters?: QueryFilter[];
  order?: { column: string; ascending: boolean };
  limit?: number;
  data?: Record<string, any>;
  single?: boolean;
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

export async function handleQuery(req: QueryRequest) {
  const sql = getSql();
  const { table, action, filters = [], order, limit, data, single } = req;

  // Sanitizar nombre de tabla
  const safeTable = table.replace(/[^a-zA-Z0-9_]/g, '');
  if (!safeTable) {
    throw new Error('Nombre de tabla inválido');
  }

  // Alias compatible para partidos -> matches
  const actualTable = safeTable === 'partidos' ? 'matches' : safeTable;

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
    return single ? (rows[0] || null) : rows;
  }

  if (action === 'insert' && data) {
    const keys = Object.keys(data).filter((k) => /^[a-zA-Z0-9_]+$/.test(k));
    const values = keys.map((k) => data[k]);
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
    const query = `
      INSERT INTO ${actualTable} (${keys.join(', ')})
      VALUES (${placeholders})
      RETURNING *;
    `;
    const rows = await sql.query(query, values);
    return single ? rows[0] : rows;
  }

  if (action === 'update' && data) {
    const keys = Object.keys(data).filter((k) => /^[a-zA-Z0-9_]+$/.test(k));
    const values = keys.map((k) => data[k]);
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
