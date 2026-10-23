-- Cartas FIFA opcionales para el plantel público.
-- La foto de festejo activa la carta y debe ir acompañada por sus atributos.

ALTER TABLE jugadores ADD COLUMN IF NOT EXISTS celebration_photo_url TEXT;
ALTER TABLE jugadores ADD COLUMN IF NOT EXISTS fifa_stats JSONB;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'jugadores_festejo_requiere_estadisticas'
  ) THEN
    ALTER TABLE jugadores
      ADD CONSTRAINT jugadores_festejo_requiere_estadisticas
      CHECK (
        celebration_photo_url IS NULL OR (
          jsonb_typeof(fifa_stats) = 'object' AND (
            fifa_stats ?& ARRAY['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical']
            OR fifa_stats ?& ARRAY['diving', 'handling', 'kicking', 'reflexes', 'speed', 'positioning']
          )
        )
      );
  END IF;
END $$;
