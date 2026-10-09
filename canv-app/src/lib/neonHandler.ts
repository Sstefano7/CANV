/* eslint-disable @typescript-eslint/no-explicit-any -- capa SQL dinámica: any es idiomático aquí */
// CANV — Neon-only data layer. Sin Supabase: todo va a Neon Postgres.
// Este módulo solo puede cargarse desde funciones server-side. La URL nunca debe
// exponerse al bundle del navegador mediante una variable VITE_.
import { neon } from '@neondatabase/serverless';

export function getDbUrl(): string {
  const g = globalThis as any;
  const url = g?.process?.env?.DATABASE_URL;
  if (!url || typeof url !== 'string') {
    throw new Error('DATABASE_URL no está configurada en el entorno server-side.');
  }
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

export const ALLOWED_RPC_NAMES = new Set([
  'generar_cuotas_mes',
  'contar_socios_sin_cuota',
  'resumen_cuotas_socio',
  'propagar_pago_familiar',
  'generar_cuotas_desde_alta',
  'actualizar_cuota_societaria',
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
          `SELECT id, full_name, email, role, tipo_socio, avatar_url, dni, phone, account_status, created_at FROM profiles WHERE id IN ${clause}`,
          values,
        );
        const map = new Map<string, any>(profs.map((p: any) => [p.id, p]));
        rows.forEach((r) => {
          r.profiles = map.get(r.profile_id) || {
            full_name: '—',
            email: '',
            role: 'socio',
            tipo_socio: 'socio',
          };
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

    // 4. Socios y perfiles en pagos (resuelve tanto por socio_id como por profile_id, e incluye teléfono)
    if (actualTable === 'pagos' && (sel.includes('socios') || sel.includes('profiles'))) {
      const socioIds = Array.from(new Set(rows.map((r) => r.socio_id).filter(Boolean)));
      const profIdsFromPagos = Array.from(new Set(rows.map((r) => r.profile_id).filter(Boolean)));

      const sociosRows: any[] = [];
      if (socioIds.length > 0) {
        const { clause, values } = inClause(socioIds);
        const res = await sql.query(
          `SELECT id, numero_socio, profile_id FROM socios WHERE id IN ${clause}`,
          values,
        );
        sociosRows.push(...res);
      }
      if (profIdsFromPagos.length > 0) {
        const { clause, values } = inClause(profIdsFromPagos);
        const res = await sql.query(
          `SELECT id, numero_socio, profile_id FROM socios WHERE profile_id IN ${clause}`,
          values,
        );
        sociosRows.push(...res);
      }

      const allProfIds = Array.from(
        new Set([...profIdsFromPagos, ...sociosRows.map((s: any) => s.profile_id).filter(Boolean)]),
      );

      let profMap = new Map<string, any>();
      if (allProfIds.length > 0) {
        const { clause: pClause, values: pValues } = inClause(allProfIds);
        const profs = await sql.query(
          `SELECT id, full_name, email, phone, role, tipo_socio FROM profiles WHERE id IN ${pClause}`,
          pValues,
        );
        profMap = new Map(profs.map((p: any) => [p.id, p]));
      }

      const socioById = new Map<string, any>(sociosRows.map((s: any) => [s.id, s]));
      const socioByProfile = new Map<string, any>(sociosRows.map((s: any) => [s.profile_id, s]));

      rows.forEach((r) => {
        const socio = socioById.get(r.socio_id) || socioByProfile.get(r.profile_id);
        const targetProfileId = r.profile_id || socio?.profile_id;
        const profile = profMap.get(targetProfileId) || { full_name: '—', email: '', phone: '' };

        r.socios = {
          id: socio?.id || null,
          numero_socio: socio?.numero_socio || '—',
          profile_id: targetProfileId,
          profiles: profile,
        };
        r.profiles = profile;
      });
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
    if (!req.rpcName || !ALLOWED_RPC_NAMES.has(req.rpcName)) {
      throw new Error(`RPC no permitido: ${req.rpcName}`);
    }
    const args = req.rpcArgs ?? {};

    // 1. Contar socios sin cuota considerando la fecha de alta/registro
    if (req.rpcName === 'contar_socios_sin_cuota') {
      const p_mes = Number(args.p_mes);
      const p_anio = Number(args.p_anio);
      const targetDate = new Date(p_anio, p_mes - 1, 1);

      const profiles = await sql.query(`
        SELECT p.id, p.created_at, s.fecha_alta, p.es_grupo_familiar,
               (SELECT m.es_titular FROM grupo_familiar_miembros m WHERE m.profile_id = p.id LIMIT 1) AS es_titular
        FROM profiles p
        LEFT JOIN socios s ON s.profile_id = p.id
        WHERE p.account_status = 'aprobado'
      `);

      const pagos = await sql.query(
        `SELECT profile_id FROM pagos WHERE periodo_mes = $1 AND periodo_anio = $2`,
        [p_mes, p_anio],
      );
      const conPago = new Set(pagos.map((pg: any) => pg.profile_id));

      let count = 0;
      for (const p of profiles) {
        if (p.es_grupo_familiar && p.es_titular === false) continue;
        const regStr = p.fecha_alta || p.created_at;
        const regDate = regStr ? new Date(regStr) : new Date();
        const regMonthStart = new Date(regDate.getFullYear(), regDate.getMonth(), 1);

        // Si el periodo evaluado es anterior al mes de ingreso del socio, no es moroso/pendiente
        if (targetDate < regMonthStart) continue;

        if (!conPago.has(p.id)) {
          count++;
        }
      }
      return count;
    }

    // La cuota social es la fuente de verdad para altas futuras y pagos aún no abonados.
    if (req.rpcName === 'actualizar_cuota_societaria') {
      const monto = Number(args.p_monto);
      const descripcion = typeof args.p_descripcion === 'string' ? args.p_descripcion.trim() : '';
      if (!Number.isFinite(monto) || monto < 0) {
        throw new Error('El monto de la cuota debe ser un número válido.');
      }

      const rows = await sql.query(
        `WITH cuota AS (
           INSERT INTO cuotas_config (tipo, monto, descripcion, updated_at)
           VALUES ('socio', $1, $2, now())
           ON CONFLICT (tipo) DO UPDATE
             SET monto = EXCLUDED.monto,
                 descripcion = EXCLUDED.descripcion,
                 updated_at = EXCLUDED.updated_at
           RETURNING monto
         ), socios_actualizados AS (
           UPDATE socios
           SET monto_cuota = (SELECT monto FROM cuota), updated_at = now()
           WHERE tipo_socio <> 'vitalicio'
             AND estado NOT IN ('inactivo', 'suspendido')
           RETURNING id
         ), pagos_actualizados_por_perfil AS (
           UPDATE pagos pg
           SET monto = (SELECT monto FROM cuota) + CASE WHEN p.role = 'jugador' THEN COALESCE(d.monto, 0) ELSE 0 END,
               updated_at = now()
           FROM profiles p
           LEFT JOIN LATERAL (
             SELECT monto FROM cuotas_config WHERE tipo = 'deportiva' LIMIT 1
           ) d ON true
           WHERE pg.profile_id = p.id
             AND pg.tipo_pago = 'societaria'
             AND pg.estado <> 'aprobado'
           RETURNING pg.id
         ), pagos_actualizados_legacy AS (
           UPDATE pagos pg
           SET monto = (SELECT monto FROM cuota) + CASE WHEN p.role = 'jugador' THEN COALESCE(d.monto, 0) ELSE 0 END,
               updated_at = now()
           FROM socios s
           JOIN profiles p ON p.id = s.profile_id
           LEFT JOIN LATERAL (
             SELECT monto FROM cuotas_config WHERE tipo = 'deportiva' LIMIT 1
           ) d ON true
           WHERE pg.profile_id IS NULL
             AND pg.socio_id = s.id
             AND pg.tipo_pago = 'societaria'
             AND pg.estado <> 'aprobado'
           RETURNING pg.id
         )
         SELECT
           (SELECT monto FROM cuota) AS monto,
           (SELECT count(*)::int FROM socios_actualizados) AS socios_actualizados,
           ((SELECT count(*)::int FROM pagos_actualizados_por_perfil) +
            (SELECT count(*)::int FROM pagos_actualizados_legacy)) AS pagos_actualizados`,
        [monto, descripcion],
      );
      return rows[0] || { monto, socios_actualizados: 0, pagos_actualizados: 0 };
    }

    // 2. Generar cuotas de un mes SOLO para socios cuya alta sea igual o previa a ese mes
    if (req.rpcName === 'generar_cuotas_mes') {
      const p_mes = Number(args.p_mes);
      const p_anio = Number(args.p_anio);
      const targetDate = new Date(p_anio, p_mes - 1, 1);

      const configs = await sql.query(`SELECT tipo, monto FROM cuotas_config`);
      const cfgMap: Record<string, number> = {};
      configs.forEach((c: any) => {
        cfgMap[c.tipo] = Number(c.monto);
      });
      const societaria = cfgMap['socio'] || cfgMap['activo'] || 8000;
      const deportiva = cfgMap['deportiva'] || 0;

      const profiles = await sql.query(`
        SELECT p.id, p.full_name, p.role, p.tipo_socio, p.es_grupo_familiar, p.created_at,
               s.id as socio_id, s.fecha_alta, s.numero_socio,
               (SELECT m.es_titular FROM grupo_familiar_miembros m WHERE m.profile_id = p.id LIMIT 1) AS es_titular
        FROM profiles p
        LEFT JOIN socios s ON s.profile_id = p.id
        WHERE p.account_status = 'aprobado'
      `);

      const existingPagos = await sql.query(
        `SELECT profile_id, socio_id FROM pagos WHERE periodo_mes = $1 AND periodo_anio = $2`,
        [p_mes, p_anio],
      );
      const conPagoProfile = new Set(existingPagos.map((pg: any) => pg.profile_id).filter(Boolean));
      const conPagoSocio = new Set(existingPagos.map((pg: any) => pg.socio_id).filter(Boolean));

      const results: {
        socio_nombre: string;
        numero_socio: string;
        monto: number;
        creada: boolean;
      }[] = [];

      for (const p of profiles) {
        if (p.es_grupo_familiar && p.es_titular === false) continue;

        // No generar cuota para meses anteriores al mes de ingreso/alta del socio
        const regStr = p.fecha_alta || p.created_at;
        const regDate = regStr ? new Date(regStr) : new Date();
        const regMonthStart = new Date(regDate.getFullYear(), regDate.getMonth(), 1);
        if (targetDate < regMonthStart) continue;

        let monto = p.tipo_socio === 'vitalicio' ? 0 : societaria;
        if (p.role === 'jugador') {
          monto += deportiva;
        }

        const yaTiene = conPagoProfile.has(p.id) || (p.socio_id && conPagoSocio.has(p.socio_id));
        if (yaTiene) {
          results.push({
            socio_nombre: p.full_name || 'Socio',
            numero_socio: p.numero_socio || '—',
            monto,
            creada: false,
          });
          continue;
        }

        try {
          const insertRes = await sql.query(
            `INSERT INTO pagos (profile_id, tipo_pago, periodo_mes, periodo_anio, monto, estado)
             VALUES ($1, 'societaria', $2, $3, $4, 'pendiente')
             ON CONFLICT DO NOTHING RETURNING id`,
            [p.id, p_mes, p_anio, monto],
          );
          const creada = Boolean(insertRes && insertRes.length > 0);
          results.push({
            socio_nombre: p.full_name || 'Socio',
            numero_socio: p.numero_socio || '—',
            monto,
            creada,
          });
        } catch {
          results.push({
            socio_nombre: p.full_name || 'Socio',
            numero_socio: p.numero_socio || '—',
            monto,
            creada: false,
          });
        }
      }
      return results;
    }

    // 3. Generar cuotas desde alta ÚNICAMENTE para el socio especificado
    if (req.rpcName === 'generar_cuotas_desde_alta') {
      const p_socio_id = args.p_socio_id;
      const p_profile = args.p_profile;

      let targetProfileId = p_profile;
      if (!targetProfileId && p_socio_id) {
        const sRes = await sql.query(`SELECT profile_id FROM socios WHERE id = $1`, [p_socio_id]);
        targetProfileId = sRes?.[0]?.profile_id || p_socio_id;
      }
      if (!targetProfileId) return 0;

      const pRes = await sql.query(
        `SELECT p.id, p.role, p.tipo_socio, p.es_grupo_familiar, p.created_at, s.fecha_alta,
                (SELECT m.es_titular FROM grupo_familiar_miembros m WHERE m.profile_id = p.id LIMIT 1) AS es_titular
         FROM profiles p
         LEFT JOIN socios s ON s.profile_id = p.id
         WHERE p.id = $1`,
        [targetProfileId],
      );

      const p = pRes?.[0];
      if (!p) return 0;
      if (p.es_grupo_familiar && p.es_titular === false) return 0;

      const configs = await sql.query(`SELECT tipo, monto FROM cuotas_config`);
      const cfgMap: Record<string, number> = {};
      configs.forEach((c: any) => {
        cfgMap[c.tipo] = Number(c.monto);
      });
      const societaria = cfgMap['socio'] || cfgMap['activo'] || 8000;
      const deportiva = cfgMap['deportiva'] || 0;

      let monto = p.tipo_socio === 'vitalicio' ? 0 : societaria;
      if (p.role === 'jugador') {
        monto += deportiva;
      }

      const regStr = p.fecha_alta || p.created_at;
      const regDate = regStr ? new Date(regStr) : new Date();
      const now = new Date();
      const curYear = now.getFullYear();
      const curMonth = now.getMonth() + 1;

      let curY = regDate.getFullYear();
      let curM = regDate.getMonth() + 1;
      let generated = 0;

      while (curY < curYear || (curY === curYear && curM <= curMonth)) {
        try {
          const insertRes = await sql.query(
            `INSERT INTO pagos (profile_id, tipo_pago, periodo_mes, periodo_anio, monto, estado)
             VALUES ($1, 'societaria', $2, $3, $4, 'pendiente')
             ON CONFLICT DO NOTHING RETURNING id`,
            [p.id, curM, curY, monto],
          );
          if (insertRes && insertRes.length > 0) {
            generated++;
          }
        } catch {
          // ignore duplicate
        }
        curM++;
        if (curM > 12) {
          curM = 1;
          curY++;
        }
      }
      return generated;
    }

    // Otras RPCs delegadas al motor SQL
    const keys = Object.keys(args).filter((k) => /^[a-zA-Z0-9_]+$/.test(k));
    const values = keys.map((k) => args[k]);
    const placeholders = keys.map((k, i) => `${k} := $${i + 1}`).join(', ');
    const rows = await sql.query(`SELECT * FROM ${req.rpcName}(${placeholders})`, values);
    return single ? rows[0] || null : rows;
  }

  if (action === 'select') {
    // password_hash is never part of an application response, even for admins.
    // Authentication endpoints query it directly on the server when necessary.
    const selectedColumns =
      actualTable === 'profiles'
        ? 'id, full_name, email, phone, birth_date, dni, address, avatar_url, role, account_status, member_status, tipo_socio, discipline_id, es_grupo_familiar, approved_at, approved_by, rejected_at, created_at, updated_at, clerk_id'
        : '*';
    let query = `SELECT ${selectedColumns} FROM ${actualTable}`;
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
        if (
          actualTable === 'system_settings' &&
          k === 'value' &&
          val !== null &&
          typeof val !== 'string'
        ) {
          val = JSON.stringify(val);
        }
        if (actualTable === 'socios' && k === 'tipo_socio') {
          const validTipos = new Set(['socio', 'activo', 'cadete', 'familiar', 'honorario', 'vitalicio']);
          if (!val || !validTipos.has(String(val).toLowerCase())) {
            val = 'activo';
          }
        }
        if (actualTable === 'socios' && k === 'estado') {
          const validEstados = new Set(['activo', 'al_dia', 'moroso', 'suspendido', 'inactivo']);
          if (!val || !validEstados.has(String(val).toLowerCase())) {
            val = 'activo';
          }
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
      if (
        actualTable === 'system_settings' &&
        k === 'value' &&
        val !== null &&
        typeof val !== 'string'
      ) {
        val = JSON.stringify(val);
      }
      if (actualTable === 'socios' && k === 'tipo_socio') {
          const validTipos = new Set(['socio', 'activo', 'cadete', 'familiar', 'honorario', 'vitalicio']);
        if (!val || !validTipos.has(String(val).toLowerCase())) {
          val = 'activo';
        }
      }
      if (actualTable === 'socios' && k === 'estado') {
        const validEstados = new Set(['activo', 'al_dia', 'moroso', 'suspendido', 'inactivo']);
        if (!val || !validEstados.has(String(val).toLowerCase())) {
          val = 'activo';
        }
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
