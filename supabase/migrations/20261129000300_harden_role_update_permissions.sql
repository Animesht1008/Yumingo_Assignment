
BEGIN;

-- Harden authenticated update permissions for restaurants and riders.
-- Allow only business-operational fields to be modified by their owners.

-- 1. Remove broad table-level UPDATE privileges.
REVOKE UPDATE ON TABLE public.restaurants
FROM authenticated;

REVOKE UPDATE ON TABLE public.riders
FROM authenticated;

-- 2. Remove existing column-level UPDATE privileges.
REVOKE UPDATE (
    id,
    owner_id,
    name,
    address,
    is_open,
    created_at
)
ON TABLE public.restaurants
FROM authenticated;

REVOKE UPDATE (
    id,
    vehicle_type,
    is_online,
    created_at
)
ON TABLE public.riders
FROM authenticated;

-- 3. Grant only the permitted operational columns.
GRANT UPDATE (
    name,
    address,
    is_open
)
ON TABLE public.restaurants
TO authenticated;

GRANT UPDATE (
    is_online
)
ON TABLE public.riders
TO authenticated;

-- 4. Allow administrators to read applicant profiles.
-- The existing users-can-read-own-profile policy remains unchanged.
DROP POLICY IF EXISTS "Admins can view all profiles"
ON public.profiles;

CREATE POLICY "Admins can view all profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (
    public.is_yumingo_admin()
);

COMMIT;
