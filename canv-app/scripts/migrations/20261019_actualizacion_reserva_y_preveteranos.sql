-- Actualización oficial de la tabla de Reserva y ocultamiento de Pre-Veteranos.
-- Fuente: tabla de posiciones recibida el 19/10/2026.

WITH reserva AS (
  SELECT jsonb_build_object(
    'id', 'torneo-reserva-2026',
    'nombre', 'Torneo Oficial Reserva Sub-25',
    'temporada', '2026',
    'categoria', 'Reserva Sub-25',
    'is_active', true,
    'formato', 'todos_contra_todos',
    'reglas_clasificacion', 'Los 4 primeros clasifican a Play-offs / Semifinales',
    'cantidad_clasificados', 4,
    'mostrar_goleadores_top', 10,
    'equipos', jsonb_build_array(
      jsonb_build_object('id','eq-r-1','nombre','El Silbido','logo_url','/images/escudos/el-silbido.png','es_canv',false,'pj',8,'pg',5,'pe',2,'pp',1,'gf',14,'gc',7,'dg',7,'pts',17),
      jsonb_build_object('id','eq-r-2','nombre','Defensores del Sur','logo_url','/images/escudos/Defensores.png','es_canv',false,'pj',8,'pg',5,'pe',2,'pp',1,'gf',11,'gc',8,'dg',3,'pts',17),
      jsonb_build_object('id','eq-r-3','nombre','Itatí','logo_url','/images/escudos/Itati.png','es_canv',false,'pj',8,'pg',4,'pe',3,'pp',1,'gf',10,'gc',5,'dg',5,'pts',15),
      jsonb_build_object('id','eq-r-4','nombre','Ateneo','logo_url','/images/escudos/Ateneo.png','es_canv',false,'pj',8,'pg',4,'pe',1,'pp',3,'gf',8,'gc',7,'dg',1,'pts',13),
      jsonb_build_object('id','eq-r-5','nombre','Las Delicias','logo_url','/images/escudos/las-delicias.png','es_canv',false,'pj',9,'pg',3,'pe',3,'pp',2,'gf',10,'gc',7,'dg',3,'pts',12),
      jsonb_build_object('id','eq-r-6','nombre','Las Flores','logo_url','/images/escudos/las-flores.png','es_canv',false,'pj',9,'pg',3,'pe',3,'pp',3,'gf',8,'gc',10,'dg',-2,'pts',12),
      jsonb_build_object('id','eq-r-7','nombre','Talleres','logo_url','/images/escudos/Talleres.png','es_canv',false,'pj',8,'pg',3,'pe',2,'pp',3,'gf',9,'gc',7,'dg',2,'pts',11),
      jsonb_build_object('id','eq-r-8','nombre','Esc. Dieguito','logo_url','/images/escudos/Dieguito.png','es_canv',false,'pj',8,'pg',3,'pe',0,'pp',5,'gf',11,'gc',14,'dg',-3,'pts',9),
      jsonb_build_object('id','eq-r-9','nombre','Las Malvinas','logo_url','/images/escudos/Malvinas.png','es_canv',false,'pj',8,'pg',2,'pe',1,'pp',5,'gf',7,'gc',9,'dg',-2,'pts',7),
      jsonb_build_object('id','eq-r-10','nombre','C.A. Nueva Vizcaya','logo_url','/escudo.png','es_canv',true,'pj',8,'pg',1,'pe',4,'pp',3,'gf',7,'gc',10,'dg',-3,'pts',7),
      jsonb_build_object('id','eq-r-11','nombre','4 Hachazos','logo_url','/images/escudos/4-hachazos.png','es_canv',false,'pj',9,'pg',0,'pe',3,'pp',6,'gf',4,'gc',15,'dg',-11,'pts',3)
    )
  ) AS torneo
), sin_reserva AS (
  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb) AS torneos
  FROM system_settings, jsonb_array_elements(value) AS item
  WHERE key = 'torneos_data'
    AND item->>'categoria' <> 'Reserva Sub-25'
)
UPDATE system_settings
SET value = sin_reserva.torneos || jsonb_build_array(reserva.torneo), updated_at = now()
FROM sin_reserva, reserva
WHERE key = 'torneos_data';

WITH reserva AS (
  SELECT jsonb_build_array(
    jsonb_build_object('id','eq-r-1','posicion',1,'equipo','El Silbido','logo_url','/images/escudos/el-silbido.png','es_canv',false,'pj',8,'pg',5,'pe',2,'pp',1,'gf',14,'gc',7,'dg',7,'pts',17,'categoria','Reserva Sub-25','torneo','Torneo Oficial Reserva Sub-25 2026','formato','todos_contra_todos','reglas_clasificacion','Los 4 primeros clasifican a Play-offs / Semifinales','cantidad_clasificados',4),
    jsonb_build_object('id','eq-r-2','posicion',2,'equipo','Defensores del Sur','logo_url','/images/escudos/Defensores.png','es_canv',false,'pj',8,'pg',5,'pe',2,'pp',1,'gf',11,'gc',8,'dg',3,'pts',17,'categoria','Reserva Sub-25','torneo','Torneo Oficial Reserva Sub-25 2026','formato','todos_contra_todos','reglas_clasificacion','Los 4 primeros clasifican a Play-offs / Semifinales','cantidad_clasificados',4),
    jsonb_build_object('id','eq-r-3','posicion',3,'equipo','Itatí','logo_url','/images/escudos/Itati.png','es_canv',false,'pj',8,'pg',4,'pe',3,'pp',1,'gf',10,'gc',5,'dg',5,'pts',15,'categoria','Reserva Sub-25','torneo','Torneo Oficial Reserva Sub-25 2026','formato','todos_contra_todos','reglas_clasificacion','Los 4 primeros clasifican a Play-offs / Semifinales','cantidad_clasificados',4),
    jsonb_build_object('id','eq-r-4','posicion',4,'equipo','Ateneo','logo_url','/images/escudos/Ateneo.png','es_canv',false,'pj',8,'pg',4,'pe',1,'pp',3,'gf',8,'gc',7,'dg',1,'pts',13,'categoria','Reserva Sub-25','torneo','Torneo Oficial Reserva Sub-25 2026','formato','todos_contra_todos','reglas_clasificacion','Los 4 primeros clasifican a Play-offs / Semifinales','cantidad_clasificados',4),
    jsonb_build_object('id','eq-r-5','posicion',5,'equipo','Las Delicias','logo_url','/images/escudos/las-delicias.png','es_canv',false,'pj',9,'pg',3,'pe',3,'pp',2,'gf',10,'gc',7,'dg',3,'pts',12,'categoria','Reserva Sub-25','torneo','Torneo Oficial Reserva Sub-25 2026','formato','todos_contra_todos','reglas_clasificacion','Los 4 primeros clasifican a Play-offs / Semifinales','cantidad_clasificados',4),
    jsonb_build_object('id','eq-r-6','posicion',6,'equipo','Las Flores','logo_url','/images/escudos/las-flores.png','es_canv',false,'pj',9,'pg',3,'pe',3,'pp',3,'gf',8,'gc',10,'dg',-2,'pts',12,'categoria','Reserva Sub-25','torneo','Torneo Oficial Reserva Sub-25 2026','formato','todos_contra_todos','reglas_clasificacion','Los 4 primeros clasifican a Play-offs / Semifinales','cantidad_clasificados',4),
    jsonb_build_object('id','eq-r-7','posicion',7,'equipo','Talleres','logo_url','/images/escudos/Talleres.png','es_canv',false,'pj',8,'pg',3,'pe',2,'pp',3,'gf',9,'gc',7,'dg',2,'pts',11,'categoria','Reserva Sub-25','torneo','Torneo Oficial Reserva Sub-25 2026','formato','todos_contra_todos','reglas_clasificacion','Los 4 primeros clasifican a Play-offs / Semifinales','cantidad_clasificados',4),
    jsonb_build_object('id','eq-r-8','posicion',8,'equipo','Esc. Dieguito','logo_url','/images/escudos/Dieguito.png','es_canv',false,'pj',8,'pg',3,'pe',0,'pp',5,'gf',11,'gc',14,'dg',-3,'pts',9,'categoria','Reserva Sub-25','torneo','Torneo Oficial Reserva Sub-25 2026','formato','todos_contra_todos','reglas_clasificacion','Los 4 primeros clasifican a Play-offs / Semifinales','cantidad_clasificados',4),
    jsonb_build_object('id','eq-r-9','posicion',9,'equipo','Las Malvinas','logo_url','/images/escudos/Malvinas.png','es_canv',false,'pj',8,'pg',2,'pe',1,'pp',5,'gf',7,'gc',9,'dg',-2,'pts',7,'categoria','Reserva Sub-25','torneo','Torneo Oficial Reserva Sub-25 2026','formato','todos_contra_todos','reglas_clasificacion','Los 4 primeros clasifican a Play-offs / Semifinales','cantidad_clasificados',4),
    jsonb_build_object('id','eq-r-10','posicion',10,'equipo','C.A. Nueva Vizcaya','logo_url','/escudo.png','es_canv',true,'pj',8,'pg',1,'pe',4,'pp',3,'gf',7,'gc',10,'dg',-3,'pts',7,'categoria','Reserva Sub-25','torneo','Torneo Oficial Reserva Sub-25 2026','formato','todos_contra_todos','reglas_clasificacion','Los 4 primeros clasifican a Play-offs / Semifinales','cantidad_clasificados',4),
    jsonb_build_object('id','eq-r-11','posicion',11,'equipo','4 Hachazos','logo_url','/images/escudos/4-hachazos.png','es_canv',false,'pj',9,'pg',0,'pe',3,'pp',6,'gf',4,'gc',15,'dg',-11,'pts',3,'categoria','Reserva Sub-25','torneo','Torneo Oficial Reserva Sub-25 2026','formato','todos_contra_todos','reglas_clasificacion','Los 4 primeros clasifican a Play-offs / Semifinales','cantidad_clasificados',4)
  ) AS filas
), sin_reserva AS (
  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb) AS posiciones
  FROM system_settings, jsonb_array_elements(value) AS item
  WHERE key = 'fixture_posiciones'
    AND item->>'categoria' <> 'Reserva Sub-25'
)
UPDATE system_settings
SET value = sin_reserva.posiciones || reserva.filas, updated_at = now()
FROM sin_reserva, reserva
WHERE key = 'fixture_posiciones';

UPDATE system_settings s
SET
  value = (
    SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(s.value) = 'array' THEN s.value ELSE '[]'::jsonb END
    ) AS item
    WHERE item->>'categoria' IS DISTINCT FROM 'Pre-Veteranos'
  ),
  updated_at = now()
WHERE s.key IN ('torneos_data', 'fixture_posiciones', 'fixture_goleadores', 'fixture_tarjetas');
