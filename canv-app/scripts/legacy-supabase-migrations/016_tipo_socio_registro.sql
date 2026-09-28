-- ============================================================
-- CANV — Migración 016: tipo de socio en el registro
-- Persiste el tipo de socio elegido en el formulario de registro
-- y alinea la descripción de la cuota cadete con la edad mínima (5 años).
-- ============================================================

-- ============================================================
-- 1. Actualizar handle_new_user para guardar tipo_socio
--    (CREATE OR REPLACE conserva el trigger on_auth_user_created)
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, phone, birth_date, dni, role, account_status, tipo_socio)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    NEW.raw_user_meta_data->>'phone',
    CASE 
      WHEN NEW.raw_user_meta_data->>'birth_date' IS NOT NULL 
      THEN (NEW.raw_user_meta_data->>'birth_date')::DATE
      ELSE NULL 
    END,
    NEW.raw_user_meta_data->>'dni',
    'socio',
    'pendiente',
    COALESCE(NEW.raw_user_meta_data->>'tipo_socio', 'activo')
  );
  RETURN NEW;
END;
$$;

-- ============================================================
-- 2. Alinear descripción de la cuota cadete (edad mínima 5 años)
-- ============================================================
UPDATE public.cuotas_config
SET descripcion = 'A partir de 5 años. Hasta 17 años inclusive (activo en una disciplina)',
    updated_at = NOW()
WHERE tipo = 'cadete';