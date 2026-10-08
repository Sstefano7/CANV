import { body, createSession, method, sql, type ApiRequest, type ApiResponse, validPassword } from '../../server/api-shared.js';

const MEMBER_TYPES = new Set(['cadete', 'activo', 'familiar', 'honorario', 'vitalicio']);

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!method(req, res, ['POST'])) return;
  const payload = body<Record<string, unknown>>(req);
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const fullName = typeof payload.full_name === 'string' ? payload.full_name.trim() : '';
  if (!email || !fullName || !validPassword(payload.password)) {
    return res.status(400).json({ error: 'Ingresá nombre, correo y una contraseña de 12 caracteres con mayúscula, minúscula y número.' });
  }
  const tipoSocio = typeof payload.tipo_socio === 'string' && MEMBER_TYPES.has(payload.tipo_socio)
    ? payload.tipo_socio
    : 'activo';
  const db = sql();
  const existing = await db`SELECT id FROM profiles WHERE lower(email) = ${email} LIMIT 1`;
  if (existing[0]) return res.status(409).json({ error: 'El correo electrónico ya está registrado.' });
  const rows = await db`
    INSERT INTO profiles (full_name, email, password_hash, phone, birth_date, dni, role, account_status, member_status, tipo_socio)
    VALUES (
      ${fullName}, ${email}, crypt(${payload.password as string}, gen_salt('bf')),
      ${typeof payload.phone === 'string' ? payload.phone : null},
      ${typeof payload.birth_date === 'string' ? payload.birth_date : null},
      ${typeof payload.dni === 'string' ? payload.dni : null},
      'socio', 'pendiente', 'pendiente', ${tipoSocio}
    )
    RETURNING id, full_name, email, phone, birth_date, dni, role, account_status, member_status, tipo_socio, created_at
  `;
  const profile = rows[0];
  await createSession(res, profile.id);
  return res.status(201).json({
    user: { id: profile.id, email: profile.email, user_metadata: { full_name: profile.full_name } },
    profile,
    socio: null,
  });
}
