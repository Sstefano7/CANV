-- ============================================================
-- CANV — Migración v2.1.0 — Fix de Seguridad Crítico
-- ============================================================

-- ============================================================
-- 1. FIX: Escalación de privilegios en profiles
--    La protección se hace vía trigger (tiene acceso a OLD/NEW).
--    La policy WITH CHECK solo verifica auth.uid() = id.
-- ============================================================
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;

CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Trigger: bloquea cambios a role/account_status/approved_by
-- cuando el usuario se modifica a sí mismo (auth.uid() = OLD.id)
CREATE OR REPLACE FUNCTION public.prevent_privilege_escalation()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() = OLD.id THEN
    IF OLD.role::text IS DISTINCT FROM NEW.role::text
       OR OLD.account_status::text IS DISTINCT FROM NEW.account_status::text
       OR OLD.approved_by IS DISTINCT FROM NEW.approved_by
    THEN
      RAISE EXCEPTION 'No puedes modificar rol, estado de cuenta ni aprobador propio.'
        USING HINT = 'Solicitá a un administrador que realice este cambio.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_privilege_escalation ON public.profiles;

CREATE TRIGGER trg_prevent_privilege_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_privilege_escalation();

-- ============================================================
-- 2. FIX: is_admin() debe verificar account_status
--    Un admin suspendido no debe poder operar
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('admin', 'superadmin')
      AND account_status = 'aprobado'
  );
$$;

-- ============================================================
-- 3. FIX: SET search_path = public en funciones SECURITY DEFINER
--    Previene ataques de search_path hijacking
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, phone, birth_date, dni, role, account_status)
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
    'pendiente'
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================
-- 4. FIX: is_approved() queda como helper pero no se usa en policies
--    (se mantiene por si se necesita en el futuro)
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_approved()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND account_status = 'aprobado'
  );
$$;
