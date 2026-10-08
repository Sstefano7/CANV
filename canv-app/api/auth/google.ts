import { createClerkClient, verifyToken } from '@clerk/backend';
import { createSession, method, sql, type ApiRequest, type ApiResponse } from '../../server/api-shared.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!method(req, res, ['POST'])) return;
  const authorization = req.headers.authorization;
  const bearer = Array.isArray(authorization) ? authorization[0] : authorization;
  const token = bearer?.startsWith('Bearer ') ? bearer.slice(7) : '';
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!token || !secretKey) return res.status(401).json({ error: 'La identidad de Google no pudo verificarse.' });

  try {
    const claims = await verifyToken(token, { secretKey });
    if (!claims?.sub) return res.status(401).json({ error: 'La identidad de Google no pudo verificarse.' });
    const clerk = createClerkClient({ secretKey });
    const clerkUser = await clerk.users.getUser(claims.sub);
    const primary = clerkUser.primaryEmailAddressId
      ? clerkUser.emailAddresses.find((address) => address.id === clerkUser.primaryEmailAddressId)
      : clerkUser.emailAddresses[0];
    if (!primary?.emailAddress || primary.verification?.status !== 'verified') {
      return res.status(401).json({ error: 'Google no confirmó el correo electrónico.' });
    }

    const email = primary.emailAddress.trim().toLowerCase();
    const fullName = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ') || email.split('@')[0];
    const db = sql();
    const existing = await db`
      SELECT id, full_name, email, phone, birth_date, dni, address, avatar_url,
             role, account_status, member_status, tipo_socio, discipline_id,
             es_grupo_familiar, approved_at, created_at, updated_at
      FROM profiles
      WHERE clerk_id = ${clerkUser.id} OR lower(email) = ${email}
      ORDER BY clerk_id = ${clerkUser.id} DESC
      LIMIT 1
    `;

    let profile = existing[0];
    let isNew = false;
    if (profile) {
      const rows = await db`
        UPDATE profiles
        SET clerk_id = ${clerkUser.id},
            avatar_url = COALESCE(avatar_url, ${clerkUser.imageUrl || null}),
            updated_at = now()
        WHERE id = ${profile.id}
        RETURNING id, full_name, email, phone, birth_date, dni, address, avatar_url,
                  role, account_status, member_status, tipo_socio, discipline_id,
                  es_grupo_familiar, approved_at, created_at, updated_at
      `;
      profile = rows[0];
    } else {
      const rows = await db`
        INSERT INTO profiles (full_name, email, password_hash, avatar_url, clerk_id, role, account_status, member_status, tipo_socio)
        VALUES (
          ${fullName}, ${email}, crypt(gen_random_uuid()::text, gen_salt('bf')),
          ${clerkUser.imageUrl || null}, ${clerkUser.id}, 'socio', 'pendiente', 'pendiente', 'activo'
        )
        RETURNING id, full_name, email, phone, birth_date, dni, address, avatar_url,
                  role, account_status, member_status, tipo_socio, discipline_id,
                  es_grupo_familiar, approved_at, created_at, updated_at
      `;
      profile = rows[0];
      isNew = true;
    }
    const socios = await db`SELECT * FROM socios WHERE profile_id = ${profile.id} LIMIT 1`;
    await createSession(res, profile.id);
    return res.status(200).json({
      user: { id: profile.id, email: profile.email, user_metadata: { full_name: profile.full_name } },
      profile,
      socio: socios[0] || null,
      isNew,
    });
  } catch (error) {
    console.error('[GoogleAuth] Verificación Clerk fallida.', error);
    return res.status(401).json({ error: 'La identidad de Google no pudo verificarse.' });
  }
}
