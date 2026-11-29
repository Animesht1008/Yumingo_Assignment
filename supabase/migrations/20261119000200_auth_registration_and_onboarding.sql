
BEGIN;

-- ============================================================
-- Yumingo: Secure registration and partner onboarding
-- Migration: 20261119000200
-- ============================================================


-- 1. Automatically create customer profiles on Auth signup.
--    Never trust a role supplied through signup metadata.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_full_name text;
    v_phone text;
BEGIN
    v_full_name := NULLIF(
        TRIM(NEW.raw_user_meta_data ->> 'full_name'),
        ''
    );

    v_phone := NULLIF(
        TRIM(NEW.raw_user_meta_data ->> 'phone'),
        ''
    );

    INSERT INTO public.profiles (
        id,
        full_name,
        role,
        phone
    )
    VALUES (
        NEW.id,
        COALESCE(v_full_name, 'Customer'),
        'customer'::public.user_role,
        v_phone
    );

    RETURN NEW;
END;
$$;

ALTER FUNCTION public.handle_new_user() OWNER TO postgres;


-- Backfill existing Auth users who do not yet have profiles.

INSERT INTO public.profiles (id, full_name, role)
SELECT
    u.id,
    COALESCE(
        NULLIF(TRIM(u.raw_user_meta_data ->> 'full_name'), ''),
        NULLIF(SPLIT_PART(u.email, '@', 1), ''),
        'Customer'
    ),
    'customer'::public.user_role
FROM auth.users AS u
LEFT JOIN public.profiles AS p ON p.id = u.id
WHERE p.id IS NULL;


-- Install the Auth trigger.

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();


-- 2. Protect controlled role changes.
--    Only trusted database-owner operations may change roles.
--    Authenticated users cannot change their own role.

CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF current_user <> 'postgres'
       AND auth.uid() IS NOT NULL
       AND NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION
            'You are not allowed to change your account role.';
    END IF;

    RETURN NEW;
END;
$$;

ALTER FUNCTION public.prevent_profile_role_escalation()
OWNER TO postgres;


-- 3. Create protected administrator registry.

CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY
        REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users OWNER TO postgres;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Remove all default and inherited table privileges.
-- Administrators are verified through SECURITY DEFINER functions.

REVOKE ALL ON TABLE public.admin_users
FROM PUBLIC, anon, authenticated, service_role;


-- 4. Administrator verification helper.

CREATE OR REPLACE FUNCTION public.is_yumingo_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = auth.uid()
    );
$$;

ALTER FUNCTION public.is_yumingo_admin() OWNER TO postgres;


-- 5. Verify that the current Auth user has confirmed their email.

CREATE OR REPLACE FUNCTION public.is_current_user_email_verified()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM auth.users
        WHERE id = auth.uid()
          AND email_confirmed_at IS NOT NULL
    );
$$;

ALTER FUNCTION public.is_current_user_email_verified()
OWNER TO postgres;


-- 6. Create restaurant and rider applications.

CREATE TABLE public.onboarding_applications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id uuid NOT NULL
        REFERENCES public.profiles(id) ON DELETE CASCADE,

    application_type text NOT NULL
        CHECK (application_type IN ('restaurant', 'rider')),

    restaurant_name text,
    restaurant_address text,
    vehicle_type text,

    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),

    reviewed_by uuid REFERENCES auth.users(id),
    reviewed_at timestamptz,

    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT valid_application_details CHECK (
        (
            application_type = 'restaurant'
            AND NULLIF(TRIM(restaurant_name), '') IS NOT NULL
            AND NULLIF(TRIM(restaurant_address), '') IS NOT NULL
            AND vehicle_type IS NULL
        )
        OR
        (
            application_type = 'rider'
            AND NULLIF(TRIM(vehicle_type), '') IS NOT NULL
            AND restaurant_name IS NULL
            AND restaurant_address IS NULL
        )
    )
);

ALTER TABLE public.onboarding_applications OWNER TO postgres;

CREATE INDEX idx_onboarding_applications_user
ON public.onboarding_applications(user_id, created_at DESC);

CREATE INDEX idx_onboarding_applications_pending
ON public.onboarding_applications(created_at DESC)
WHERE status = 'pending';

CREATE UNIQUE INDEX idx_one_pending_application_per_user
ON public.onboarding_applications(user_id)
WHERE status = 'pending';

ALTER TABLE public.onboarding_applications
ENABLE ROW LEVEL SECURITY;


-- 7. Application access policies.

CREATE POLICY "Users can submit their own verified applications"
ON public.onboarding_applications
FOR INSERT
TO authenticated
WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND public.is_current_user_email_verified()
    AND public.get_my_role() = 'customer'::public.user_role
);

CREATE POLICY "Users and administrators can view applications"
ON public.onboarding_applications
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    OR public.is_yumingo_admin()
);

-- No direct UPDATE or DELETE policy is provided.
-- Applications must be reviewed through administrator functions.

-- Remove default table privileges inherited from postgres.
-- Then grant only the intended operations to authenticated users.

REVOKE ALL ON TABLE public.onboarding_applications
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT, INSERT
ON TABLE public.onboarding_applications
TO authenticated;


-- 8. Administrator approval function.
--    Approval provisions the corresponding operational record.

CREATE OR REPLACE FUNCTION public.approve_onboarding_application(
    p_application_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_application public.onboarding_applications%ROWTYPE;
    v_profile_role public.user_role;
BEGIN
    IF NOT public.is_yumingo_admin() THEN
        RAISE EXCEPTION 'Administrator access required';
    END IF;

    SELECT *
    INTO v_application
    FROM public.onboarding_applications
    WHERE id = p_application_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Application not found';
    END IF;

    IF v_application.status <> 'pending' THEN
        RAISE EXCEPTION 'Application has already been reviewed';
    END IF;

    SELECT role
    INTO v_profile_role
    FROM public.profiles
    WHERE id = v_application.user_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_profile_role <> 'customer'::public.user_role THEN
        RAISE EXCEPTION 'Applicant is not eligible for approval';
    END IF;

    IF v_application.application_type = 'restaurant' THEN

        IF EXISTS (
            SELECT 1
            FROM public.restaurants
            WHERE owner_id = v_application.user_id
        ) THEN
            RAISE EXCEPTION 'Restaurant already exists for this user';
        END IF;

        UPDATE public.profiles
        SET role = 'restaurant_owner'::public.user_role
        WHERE id = v_application.user_id;

        INSERT INTO public.restaurants (
            owner_id,
            name,
            address,
            is_open
        )
        VALUES (
            v_application.user_id,
            v_application.restaurant_name,
            v_application.restaurant_address,
            false
        );

    ELSIF v_application.application_type = 'rider' THEN

        IF EXISTS (
            SELECT 1
            FROM public.riders
            WHERE id = v_application.user_id
        ) THEN
            RAISE EXCEPTION 'Rider profile already exists';
        END IF;

        UPDATE public.profiles
        SET role = 'rider'::public.user_role
        WHERE id = v_application.user_id;

        INSERT INTO public.riders (
            id,
            vehicle_type,
            is_online
        )
        VALUES (
            v_application.user_id,
            v_application.vehicle_type,
            false
        );

    END IF;

    UPDATE public.onboarding_applications
    SET
        status = 'approved',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        updated_at = now()
    WHERE id = p_application_id;

    RETURN p_application_id;
END;
$$;

ALTER FUNCTION public.approve_onboarding_application(uuid)
OWNER TO postgres;


-- 9. Administrator rejection function.

CREATE OR REPLACE FUNCTION public.reject_onboarding_application(
    p_application_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT public.is_yumingo_admin() THEN
        RAISE EXCEPTION 'Administrator access required';
    END IF;

    UPDATE public.onboarding_applications
    SET
        status = 'rejected',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        updated_at = now()
    WHERE id = p_application_id
      AND status = 'pending';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pending application not found';
    END IF;

    RETURN p_application_id;
END;
$$;

ALTER FUNCTION public.reject_onboarding_application(uuid)
OWNER TO postgres;


-- 10. Close direct privileged account creation.

DROP POLICY IF EXISTS "Owners can create their restaurant"
ON public.restaurants;

DROP POLICY IF EXISTS "Riders can create their own profile"
ON public.riders;

REVOKE INSERT ON TABLE public.restaurants
FROM authenticated;

REVOKE INSERT ON TABLE public.riders
FROM authenticated;


-- 11. Function execution privileges.

REVOKE ALL ON FUNCTION public.handle_new_user()
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.is_yumingo_admin()
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.is_current_user_email_verified()
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.approve_onboarding_application(uuid)
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.reject_onboarding_application(uuid)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_yumingo_admin()
TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_current_user_email_verified()
TO authenticated;

GRANT EXECUTE ON FUNCTION public.approve_onboarding_application(uuid)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.reject_onboarding_application(uuid)
TO authenticated;


-- ============================================================
-- End of migration
-- ============================================================

COMMIT;
