import { hash, method, requestIp, sql, type ApiRequest, type ApiResponse } from '../server/api-shared.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!method(req, res, ['GET'])) return;
  const supplied = req.query?.number;
  const raw = typeof supplied === 'string' ? supplied.trim() : '';
  if (!/^(?:CANV-)?\d{1,12}$/i.test(raw) && !/^[a-f0-9]{32,64}$/i.test(raw)) {
    return res.status(400).json({ error: 'Código de carnet inválido.' });
  }
  const number = raw.toUpperCase().startsWith('CANV-') ? raw.toUpperCase() : `CANV-${raw}`;
  const db = sql();
  const ipHash = hash(requestIp(req));
  const rate = await db`
    SELECT count(*)::int AS count FROM member_card_requests
    WHERE ip_hash = ${ipHash} AND created_at > now() - interval '1 minute'
  `;
  if ((rate[0]?.count || 0) >= 30) return res.status(429).json({ error: 'Demasiadas verificaciones. Intentá nuevamente en un minuto.' });
  await db`INSERT INTO member_card_requests (ip_hash) VALUES (${ipHash})`;

  const rows = await db`
    SELECT s.numero_socio, s.estado, s.tipo_socio, p.account_status
    FROM socios s JOIN profiles p ON p.id = s.profile_id
    WHERE s.card_token = ${raw} OR s.numero_socio = ${number}
    LIMIT 1
  `;
  const card = rows[0];
  if (!card) return res.status(200).json({ found: false });
  const valid = card.account_status === 'aprobado' && (
    card.tipo_socio === 'vitalicio' || card.estado === 'activo' || card.estado === 'al_dia'
  );
  return res.status(200).json({ found: true, valid, numeroSocio: card.numero_socio });
}
