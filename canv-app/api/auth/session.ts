import { currentActor, method, sql, type ApiRequest, type ApiResponse } from '../../server/api-shared.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!method(req, res, ['GET'])) return;
  const actor = await currentActor(req);
  if (!actor) return res.status(200).json({ session: null });
  const db = sql();
  const profiles = await db`
    SELECT id, full_name, email, phone, birth_date, dni, address, avatar_url,
           role, account_status, member_status, tipo_socio, discipline_id,
           es_grupo_familiar, approved_at, created_at, updated_at
    FROM profiles WHERE id = ${actor.id} LIMIT 1
  `;
  const profile = profiles[0];
  const socios = await db`SELECT * FROM socios WHERE profile_id = ${actor.id} LIMIT 1`;
  return res.status(200).json({
    session: {
      user: { id: actor.id, email: actor.email, user_metadata: { full_name: profile.full_name } },
      profile,
      socio: socios[0] || null,
    },
  });
}
