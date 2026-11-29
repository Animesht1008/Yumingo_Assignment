
CREATE OR REPLACE FUNCTION public.accept_order(
    p_order_id uuid,
    p_idempotency_key uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_rider_id uuid := auth.uid();
    v_existing_assignment_id uuid;
    v_existing_order_id uuid;
    v_assignment_id uuid;
    v_updated_order_id uuid;
    v_is_online boolean;
BEGIN
    -- Require an authenticated user.
    IF v_rider_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required'
            USING ERRCODE = '28000';
    END IF;

    -- Validate required arguments.
    IF p_order_id IS NULL OR p_idempotency_key IS NULL THEN
        RAISE EXCEPTION 'Order ID and idempotency key are required'
            USING ERRCODE = '22023';
    END IF;

    -- Only registered riders can accept orders.
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = v_rider_id
          AND role = 'rider'::public.user_role
    ) THEN
        RAISE EXCEPTION 'Only registered riders can accept orders'
            USING ERRCODE = '42501';
    END IF;

    -- Ensure the rider profile exists.
    IF NOT EXISTS (
        SELECT 1
        FROM public.riders
        WHERE id = v_rider_id
    ) THEN
        RAISE EXCEPTION 'Rider profile not found'
            USING ERRCODE = '42501';
    END IF;

    -- Serialize requests using the same rider and idempotency key.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_rider_id::text || ':' || p_idempotency_key::text,
            0
        )
    );

    -- Return an existing assignment for an idempotent retry.
    SELECT id, order_id
    INTO v_existing_assignment_id, v_existing_order_id
    FROM public.order_assignments
    WHERE rider_id = v_rider_id
      AND idempotency_key = p_idempotency_key;

    IF FOUND THEN
        IF v_existing_order_id <> p_order_id THEN
            RAISE EXCEPTION 'Idempotency key already used for another order'
                USING ERRCODE = '22023';
        END IF;

        RETURN v_existing_assignment_id;
    END IF;

    -- Lock the rider row to serialize acceptance against availability changes.
    SELECT is_online
    INTO v_is_online
    FROM public.riders
    WHERE id = v_rider_id
    FOR UPDATE;

    -- Offline riders cannot accept new orders.
    IF v_is_online IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'You must be online to accept orders'
            USING ERRCODE = '42501';
    END IF;

    -- Atomically claim an unassigned order that is ready for pickup.
    UPDATE public.orders
    SET
        rider_id = v_rider_id,
        status = 'assigned'::public.order_status,
        updated_at = pg_catalog.now()
    WHERE id = p_order_id
      AND status = 'ready_for_pickup'::public.order_status
      AND rider_id IS NULL
    RETURNING id INTO v_updated_order_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order is unavailable'
            USING ERRCODE = 'P0001';
    END IF;

    -- Create the corresponding active assignment.
    INSERT INTO public.order_assignments (
        order_id,
        rider_id,
        status,
        idempotency_key
    )
    VALUES (
        p_order_id,
        v_rider_id,
        'active'::public.assignment_status,
        p_idempotency_key
    )
    RETURNING id INTO v_assignment_id;

    RETURN v_assignment_id;
END;
$function$;

-- Keep execution restricted to authenticated users and trusted backend roles.
REVOKE ALL ON FUNCTION public.accept_order(uuid, uuid)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.accept_order(uuid, uuid)
TO authenticated, postgres, service_role;
