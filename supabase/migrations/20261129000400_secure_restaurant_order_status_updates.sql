
BEGIN;

CREATE OR REPLACE FUNCTION public.update_restaurant_order_status(
    p_order_id uuid,
    p_new_status public.order_status
)
RETURNS public.order_status
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_current_status public.order_status;
    v_expected_status public.order_status;
    v_restaurant_id uuid;
    v_updated_status public.order_status;
BEGIN
    -- Require an authenticated user.
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- Only restaurant owners can use this function.
    IF public.get_my_role()
        IS DISTINCT FROM 'restaurant_owner'::public.user_role
    THEN
        RAISE EXCEPTION 'Restaurant owner access required';
    END IF;

    -- Validate the requested status.
    IF p_order_id IS NULL THEN
        RAISE EXCEPTION 'Order ID is required';
    END IF;

    IF p_new_status IS NULL
       OR p_new_status NOT IN (
           'accepted'::public.order_status,
           'preparing'::public.order_status,
           'ready_for_pickup'::public.order_status
       )
    THEN
        RAISE EXCEPTION 'Invalid restaurant order status';
    END IF;

    -- Lock the order to prevent concurrent status changes.
    SELECT o.status, o.restaurant_id
    INTO v_current_status, v_restaurant_id
    FROM public.orders AS o
    WHERE o.id = p_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found or access denied';
    END IF;

    -- Verify ownership of the restaurant associated with the order.
    IF NOT public.owns_restaurant(v_restaurant_id) THEN
        RAISE EXCEPTION 'Order not found or access denied';
    END IF;

    -- Determine the only valid next status.
    CASE v_current_status
        WHEN 'placed'::public.order_status THEN
            v_expected_status := 'accepted'::public.order_status;

        WHEN 'accepted'::public.order_status THEN
            v_expected_status := 'preparing'::public.order_status;

        WHEN 'preparing'::public.order_status THEN
            v_expected_status := 'ready_for_pickup'::public.order_status;

        ELSE
            RAISE EXCEPTION
                'This order cannot be updated by a restaurant owner';
    END CASE;

    IF p_new_status <> v_expected_status THEN
        RAISE EXCEPTION
            'Invalid status transition: % -> %',
            v_current_status,
            p_new_status;
    END IF;

    -- Update only the order status.
    UPDATE public.orders
    SET status = p_new_status
    WHERE id = p_order_id
      AND restaurant_id = v_restaurant_id
      AND status = v_current_status
    RETURNING status INTO v_updated_status;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order status update failed';
    END IF;

    RETURN v_updated_status;
END;
$function$;

-- Explicitly assign the SECURITY DEFINER function to postgres.
ALTER FUNCTION public.update_restaurant_order_status(
    uuid,
    public.order_status
) OWNER TO postgres;

-- Restrict execution to authenticated users and trusted backend roles.
REVOKE ALL ON FUNCTION public.update_restaurant_order_status(
    uuid,
    public.order_status
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.update_restaurant_order_status(
    uuid,
    public.order_status
) TO authenticated, postgres, service_role;

COMMENT ON FUNCTION public.update_restaurant_order_status(
    uuid,
    public.order_status
) IS
'Allows a restaurant owner to perform only the valid restaurant-side order status transitions.';

-- Prevent authenticated users from directly changing order status
-- or updated_at through table-level SQL updates.
REVOKE UPDATE (status, updated_at)
ON TABLE public.orders
FROM authenticated;

-- Remove the old permissive direct-update policy.
DROP POLICY IF EXISTS
    "Restaurant owners can update their orders"
ON public.orders;

COMMIT;
