-- Actualización oficial: Liga Federalense Femenina 2026.
-- Fuente: tabla de posiciones, tabla de goleadoras y cruce de semifinal recibidos el 19/10/2026.
-- El valor 9999-12-31 se usa únicamente como fecha técnica para un partido cuyo día y horario siguen a definir.

WITH femenino AS (
  SELECT jsonb_build_object(
    'id', 'torneo-fem-2026',
    'nombre', 'Liga Federalense Femenina',
    'temporada', '2026',
    'categoria', 'Primera División Femenino',
    'is_active', true,
    'formato', 'todos_contra_todos',
    'reglas_clasificacion', 'Fase regular finalizada. Copa de Oro: eliminación directa.',
    'cantidad_clasificados', 4,
    'mostrar_goleadores_top', 10,
    'equipos', jsonb_build_array(
      jsonb_build_object('id','eq-f-1','nombre','Las Flores','logo_url','/images/escudos/las-flores.png','es_canv',false,'pj',9,'pg',6,'pe',3,'pp',0,'gf',23,'gc',4,'dg',19,'pts',21),
      jsonb_build_object('id','eq-f-2','nombre','Defensores del Sur','logo_url','/images/escudos/Defensores.png','es_canv',false,'pj',9,'pg',5,'pe',4,'pp',0,'gf',19,'gc',5,'dg',14,'pts',19),
      jsonb_build_object('id','eq-f-3','nombre','C.A. Nueva Vizcaya','logo_url','/escudo.png','es_canv',true,'pj',9,'pg',5,'pe',4,'pp',0,'gf',14,'gc',5,'dg',9,'pts',19),
      jsonb_build_object('id','eq-f-4','nombre','Las Delicias','logo_url','/images/escudos/las-delicias.png','es_canv',false,'pj',9,'pg',4,'pe',3,'pp',2,'gf',8,'gc',4,'dg',4,'pts',15),
      jsonb_build_object('id','eq-f-5','nombre','Itatí','logo_url','/images/escudos/Itati.png','es_canv',false,'pj',9,'pg',4,'pe',2,'pp',3,'gf',11,'gc',9,'dg',2,'pts',14),
      jsonb_build_object('id','eq-f-6','nombre','Las Malvinas','logo_url','/images/escudos/Malvinas.png','es_canv',false,'pj',9,'pg',2,'pe',4,'pp',3,'gf',12,'gc',6,'dg',6,'pts',10),
      jsonb_build_object('id','eq-f-7','nombre','Ateneo','logo_url','/images/escudos/Ateneo.png','es_canv',false,'pj',9,'pg',3,'pe',1,'pp',5,'gf',6,'gc',10,'dg',-4,'pts',10),
      jsonb_build_object('id','eq-f-8','nombre','4 Hachazos','logo_url','/images/escudos/4-hachazos.png','es_canv',false,'pj',9,'pg',2,'pe',1,'pp',6,'gf',3,'gc',27,'dg',-24,'pts',7),
      jsonb_build_object('id','eq-f-9','nombre','Esc. Dieguito','logo_url','/images/escudos/Dieguito.png','es_canv',false,'pj',9,'pg',1,'pe',2,'pp',6,'gf',3,'gc',20,'dg',-17,'pts',5),
      jsonb_build_object('id','eq-f-10','nombre','Talleres','logo_url','/images/escudos/Talleres.png','es_canv',false,'pj',9,'pg',0,'pe',2,'pp',7,'gf',2,'gc',11,'dg',-9,'pts',2)
    )
  ) AS torneo
), sin_femenino AS (
  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb) AS torneos
  FROM system_settings, jsonb_array_elements(value) AS item
  WHERE key = 'torneos_data'
    AND item->>'categoria' <> 'Primera División Femenino'
)
UPDATE system_settings
SET value = sin_femenino.torneos || jsonb_build_array(femenino.torneo), updated_at = now()
FROM sin_femenino, femenino
WHERE key = 'torneos_data';

WITH filas AS (
  SELECT jsonb_build_array(
    jsonb_build_object('id','eq-f-1','posicion',1,'equipo','Las Flores','logo_url','/images/escudos/las-flores.png','es_canv',false,'pj',9,'pg',6,'pe',3,'pp',0,'gf',23,'gc',4,'dg',19,'pts',21,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026','formato','todos_contra_todos','reglas_clasificacion','Fase regular finalizada. Copa de Oro: eliminación directa.','cantidad_clasificados',4),
    jsonb_build_object('id','eq-f-2','posicion',2,'equipo','Defensores del Sur','logo_url','/images/escudos/Defensores.png','es_canv',false,'pj',9,'pg',5,'pe',4,'pp',0,'gf',19,'gc',5,'dg',14,'pts',19,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026','formato','todos_contra_todos','reglas_clasificacion','Fase regular finalizada. Copa de Oro: eliminación directa.','cantidad_clasificados',4),
    jsonb_build_object('id','eq-f-3','posicion',3,'equipo','C.A. Nueva Vizcaya','logo_url','/escudo.png','es_canv',true,'pj',9,'pg',5,'pe',4,'pp',0,'gf',14,'gc',5,'dg',9,'pts',19,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026','formato','todos_contra_todos','reglas_clasificacion','Fase regular finalizada. Copa de Oro: eliminación directa.','cantidad_clasificados',4),
    jsonb_build_object('id','eq-f-4','posicion',4,'equipo','Las Delicias','logo_url','/images/escudos/las-delicias.png','es_canv',false,'pj',9,'pg',4,'pe',3,'pp',2,'gf',8,'gc',4,'dg',4,'pts',15,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026','formato','todos_contra_todos','reglas_clasificacion','Fase regular finalizada. Copa de Oro: eliminación directa.','cantidad_clasificados',4),
    jsonb_build_object('id','eq-f-5','posicion',5,'equipo','Itatí','logo_url','/images/escudos/Itati.png','es_canv',false,'pj',9,'pg',4,'pe',2,'pp',3,'gf',11,'gc',9,'dg',2,'pts',14,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026','formato','todos_contra_todos','reglas_clasificacion','Fase regular finalizada. Copa de Oro: eliminación directa.','cantidad_clasificados',4),
    jsonb_build_object('id','eq-f-6','posicion',6,'equipo','Las Malvinas','logo_url','/images/escudos/Malvinas.png','es_canv',false,'pj',9,'pg',2,'pe',4,'pp',3,'gf',12,'gc',6,'dg',6,'pts',10,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026','formato','todos_contra_todos','reglas_clasificacion','Fase regular finalizada. Copa de Oro: eliminación directa.','cantidad_clasificados',4),
    jsonb_build_object('id','eq-f-7','posicion',7,'equipo','Ateneo','logo_url','/images/escudos/Ateneo.png','es_canv',false,'pj',9,'pg',3,'pe',1,'pp',5,'gf',6,'gc',10,'dg',-4,'pts',10,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026','formato','todos_contra_todos','reglas_clasificacion','Fase regular finalizada. Copa de Oro: eliminación directa.','cantidad_clasificados',4),
    jsonb_build_object('id','eq-f-8','posicion',8,'equipo','4 Hachazos','logo_url','/images/escudos/4-hachazos.png','es_canv',false,'pj',9,'pg',2,'pe',1,'pp',6,'gf',3,'gc',27,'dg',-24,'pts',7,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026','formato','todos_contra_todos','reglas_clasificacion','Fase regular finalizada. Copa de Oro: eliminación directa.','cantidad_clasificados',4),
    jsonb_build_object('id','eq-f-9','posicion',9,'equipo','Esc. Dieguito','logo_url','/images/escudos/Dieguito.png','es_canv',false,'pj',9,'pg',1,'pe',2,'pp',6,'gf',3,'gc',20,'dg',-17,'pts',5,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026','formato','todos_contra_todos','reglas_clasificacion','Fase regular finalizada. Copa de Oro: eliminación directa.','cantidad_clasificados',4),
    jsonb_build_object('id','eq-f-10','posicion',10,'equipo','Talleres','logo_url','/images/escudos/Talleres.png','es_canv',false,'pj',9,'pg',0,'pe',2,'pp',7,'gf',2,'gc',11,'dg',-9,'pts',2,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026','formato','todos_contra_todos','reglas_clasificacion','Fase regular finalizada. Copa de Oro: eliminación directa.','cantidad_clasificados',4)
  ) AS valor
), sin_femenino AS (
  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb) AS posiciones
  FROM system_settings, jsonb_array_elements(value) AS item
  WHERE key = 'fixture_posiciones'
    AND item->>'categoria' <> 'Primera División Femenino'
)
UPDATE system_settings
SET value = sin_femenino.posiciones || filas.valor, updated_at = now()
FROM sin_femenino, filas
WHERE key = 'fixture_posiciones';

WITH filas AS (
  SELECT jsonb_build_array(
    jsonb_build_object('id','sc-fem-1','posicion',1,'jugador_nombre','Romero Anabella Miriam','equipo','Nueva Vizcaya','equipo_logo_url','/escudo.png','goles',11,'partidos',9,'es_canv',true,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026'),
    jsonb_build_object('id','sc-fem-2','posicion',2,'jugador_nombre','Vidor Maira','equipo','Las Flores','equipo_logo_url','/images/escudos/las-flores.png','goles',9,'partidos',9,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026'),
    jsonb_build_object('id','sc-fem-3','posicion',3,'jugador_nombre','Larrosa Maria de los Angeles','equipo','Defensores del Sur','equipo_logo_url','/images/escudos/Defensores.png','goles',7,'partidos',9,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026'),
    jsonb_build_object('id','sc-fem-4','posicion',4,'jugador_nombre','Duarte Macarena','equipo','Defensores del Sur','equipo_logo_url','/images/escudos/Defensores.png','goles',5,'partidos',9,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026'),
    jsonb_build_object('id','sc-fem-5','posicion',4,'jugador_nombre','Ramires Rocio','equipo','Las Flores','equipo_logo_url','/images/escudos/las-flores.png','goles',5,'partidos',9,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026'),
    jsonb_build_object('id','sc-fem-6','posicion',4,'jugador_nombre','Valdez Romina Elizabeth','equipo','Las Malvinas','equipo_logo_url','/images/escudos/Malvinas.png','goles',5,'partidos',9,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026'),
    jsonb_build_object('id','sc-fem-7','posicion',7,'jugador_nombre','Garcia Etelvina Marisol','equipo','Itatí','equipo_logo_url','/images/escudos/Itati.png','goles',4,'partidos',9,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026'),
    jsonb_build_object('id','sc-fem-8','posicion',7,'jugador_nombre','Mesa Ailen Carolina','equipo','Las Delicias','equipo_logo_url','/images/escudos/las-delicias.png','goles',4,'partidos',9,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026'),
    jsonb_build_object('id','sc-fem-9','posicion',9,'jugador_nombre','Farias Monica','equipo','Las Flores','equipo_logo_url','/images/escudos/las-flores.png','goles',3,'partidos',9,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026'),
    jsonb_build_object('id','sc-fem-10','posicion',10,'jugador_nombre','Ava Sonia Carina','equipo','Itatí','equipo_logo_url','/images/escudos/Itati.png','goles',2,'partidos',9,'categoria','Primera División Femenino','torneo','Liga Federalense Femenina 2026')
  ) AS valor
), sin_femenino AS (
  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb) AS goleadores
  FROM system_settings, jsonb_array_elements(value) AS item
  WHERE key = 'fixture_goleadores'
    AND item->>'categoria' <> 'Primera División Femenino'
)
UPDATE system_settings
SET value = sin_femenino.goleadores || filas.valor, updated_at = now()
FROM sin_femenino, filas
WHERE key = 'fixture_goleadores';

INSERT INTO matches (
  disciplina_id, opponent_name, opponent_logo_url, match_date, location, venue_name,
  result, competition, notes, is_featured, is_published
)
SELECT
  d.id,
  'Defensores del Sur',
  '/images/escudos/Defensores.png',
  '9999-12-31T00:00:00.000Z'::timestamptz,
  'local',
  'Cancha a definir',
  'Pendiente',
  'Copa de Oro · Zona Oro · Semifinal 2',
  '{"canv_goals":[],"opponent_goals":[],"notes":"Fecha y horario a definir"}',
  true,
  true
FROM disciplinas d
WHERE d.category = 'Primera División Femenino'
  AND NOT EXISTS (
    SELECT 1
    FROM matches m
    WHERE m.disciplina_id = d.id
      AND m.opponent_name = 'Defensores del Sur'
      AND m.competition = 'Copa de Oro · Zona Oro · Semifinal 2'
  );
