
BEGIN;

-- Keep onboarding timestamps under database control.
-- Prevent applicants from supplying custom timestamps or review metadata.

CREATE OR REPLACE FUNCTION public.enforce_onboarding_application_timestamps()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.created_at := now();
        NEW.updated_at := now();
        NEW.reviewed_by := NULL;
        NEW.reviewed_at := NULL;

    ELSIF TG_OP = 'UPDATE' THEN
        NEW.created_at := OLD.created_at;
        NEW.updated_at := now();

        -- Review metadata is managed by privileged approval/rejection
        -- functions, not by direct applicant updates.
        IF current_user <> 'postgres' THEN
            NEW.reviewed_by := OLD.reviewed_by;
            NEW.reviewed_at := OLD.reviewed_at;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- Recreate safely if the trigger was created outside migration tracking.
DROP TRIGGER IF EXISTS enforce_onboarding_application_timestamps
ON public.onboarding_applications;

CREATE TRIGGER enforce_onboarding_application_timestamps
BEFORE INSERT OR UPDATE
ON public.onboarding_applications
FOR EACH ROW
EXECUTE FUNCTION public.enforce_onboarding_application_timestamps();

COMMIT;
