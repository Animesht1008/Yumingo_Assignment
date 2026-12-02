-- Records the production privilege hardening manually applied on 2026-12-02.
-- This migration is already applied in production; do not execute it there again.

BEGIN;

REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE
ON ALL TABLES IN SCHEMA public
FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE
ON TABLES FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.enforce_onboarding_application_timestamps()
FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.prevent_profile_role_escalation()
FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.validate_order_status_transition()
FROM PUBLIC, anon;

COMMIT;
