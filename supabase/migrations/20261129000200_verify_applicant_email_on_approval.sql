
BEGIN;

CREATE OR REPLACE FUNCTION public.approve_onboarding_application(
    p_application_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_application public.onboarding_applications%ROWTYPE;
    v_profile_role public.user_role;
BEGIN
    -- Only administrators can approve applications.
    IF NOT public.is_yumingo_admin() THEN
        RAISE EXCEPTION 'Administrator access required'
            USING ERRCODE = '42501';
    END IF;

    -- Lock the application to prevent concurrent reviews.
    SELECT *
    INTO v_application
    FROM public.onboarding_applications
    WHERE id = p_application_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Application not found'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_application.status <> 'pending' THEN
        RAISE EXCEPTION 'Application has already been reviewed'
            USING ERRCODE = 'P0001';
    END IF;

    -- Lock the applicant's profile.
    SELECT role
    INTO v_profile_role
    FROM public.profiles
    WHERE id = v_application.user_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_profile_role <> 'customer'::public.user_role THEN
        RAISE EXCEPTION 'Applicant is not eligible for approval'
            USING ERRCODE = '42501';
    END IF;

    -- Verify the applicant's email, not the administrator's email.
    IF NOT EXISTS (
        SELECT 1
        FROM auth.users
        WHERE id = v_application.user_id
          AND email_confirmed_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Applicant email is not verified'
            USING ERRCODE = '42501';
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

    ELSE
        RAISE EXCEPTION 'Unsupported application type';
    END IF;

    -- Mark the application as approved.
    UPDATE public.onboarding_applications
    SET
        status = 'approved',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        updated_at = now()
    WHERE id = p_application_id;

    RETURN p_application_id;
END;
$function$;

-- Ensure privileged ownership for SECURITY DEFINER execution.
ALTER FUNCTION public.approve_onboarding_application(uuid)
OWNER TO postgres;

COMMIT;
