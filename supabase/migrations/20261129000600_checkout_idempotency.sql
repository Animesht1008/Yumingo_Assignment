
-- ============================================================
-- Checkout Idempotency
-- ============================================================
-- Prevents duplicate orders when a customer retries checkout.
-- The same customer + idempotency key + cart returns the
-- original order. Reusing the key for a different cart fails.
-- ============================================================

-- 1. Add checkout idempotency columns.
ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS idempotency_key UUID,
    ADD COLUMN IF NOT EXISTS checkout_fingerprint TEXT;

-- 2. Enforce one idempotency key per customer.
CREATE UNIQUE INDEX IF NOT EXISTS unique_customer_checkout_idempotency
ON public.orders (customer_id, idempotency_key)
WHERE idempotency_key IS NOT NULL;

-- 3. Create the idempotent checkout function.
CREATE OR REPLACE FUNCTION public.place_order(
    p_restaurant_id UUID,
    p_items JSONB,
    p_idempotency_key UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_customer_id UUID;
    v_order_id UUID;
    v_existing_order_id UUID;
    v_existing_fingerprint TEXT;
    v_fingerprint TEXT;
    v_normalized_items JSONB := '[]'::JSONB;
    v_item JSONB;
    v_menu_item RECORD;
    v_quantity INTEGER;
    v_total_cents BIGINT := 0;
BEGIN
    -- Require an authenticated customer.
    v_customer_id := auth.uid();

    IF v_customer_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = v_customer_id
          AND role = 'customer'
    ) THEN
        RAISE EXCEPTION 'Only customers can place orders';
    END IF;

    IF p_idempotency_key IS NULL THEN
        RAISE EXCEPTION 'Idempotency key is required';
    END IF;

    -- Validate the cart structure.
    IF p_items IS NULL
       OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Order must contain at least one item';
    END IF;

    -- Normalize the cart before calculating its fingerprint.
    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(p_items)
    LOOP
        IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
           OR jsonb_typeof(v_item->'menu_item_id') IS DISTINCT FROM 'string'
           OR jsonb_typeof(v_item->'quantity') IS DISTINCT FROM 'number'
           OR (v_item->>'quantity') !~ '^[1-9][0-9]*$' THEN
            RAISE EXCEPTION 'Invalid order item';
        END IF;

        v_quantity := (v_item->>'quantity')::INTEGER;

        IF v_quantity > 99 THEN
            RAISE EXCEPTION 'Maximum quantity per item is 99';
        END IF;

        v_normalized_items :=
            v_normalized_items ||
            jsonb_build_array(
                jsonb_build_object(
                    'menu_item_id',
                    (v_item->>'menu_item_id')::UUID,
                    'quantity',
                    v_quantity
                )
            );
    END LOOP;

    -- Sort items so cart ordering does not affect the fingerprint.
    SELECT COALESCE(
        jsonb_agg(
            e.value
            ORDER BY
                e.value->>'menu_item_id',
                (e.value->>'quantity')::INTEGER
        ),
        '[]'::JSONB
    )
    INTO v_normalized_items
    FROM jsonb_array_elements(v_normalized_items) AS e(value);

    -- Build the server-side checkout fingerprint.
    v_fingerprint :=
        p_restaurant_id::TEXT || ':' || v_normalized_items::TEXT;

    -- Serialize requests using the same customer and key.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_customer_id::TEXT || ':' || p_idempotency_key::TEXT,
            0
        )
    );

    -- Check whether this checkout was already completed.
    SELECT
        id,
        checkout_fingerprint
    INTO
        v_existing_order_id,
        v_existing_fingerprint
    FROM public.orders
    WHERE customer_id = v_customer_id
      AND idempotency_key = p_idempotency_key
    FOR UPDATE;

    IF FOUND THEN
        IF v_existing_fingerprint IS DISTINCT FROM v_fingerprint THEN
            RAISE EXCEPTION
                'Idempotency key already used for a different checkout';
        END IF;

        RETURN v_existing_order_id;
    END IF;

    -- Validate the restaurant.
    IF NOT EXISTS (
        SELECT 1
        FROM public.restaurants
        WHERE id = p_restaurant_id
          AND is_open = TRUE
    ) THEN
        RAISE EXCEPTION 'Restaurant is unavailable';
    END IF;

    -- PASS 1: Validate menu items and calculate the total.
    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(p_items)
    LOOP
        v_quantity := (v_item->>'quantity')::INTEGER;

        SELECT
            id,
            name,
            price_cents
        INTO v_menu_item
        FROM public.menu_items
        WHERE id = (v_item->>'menu_item_id')::UUID
          AND restaurant_id = p_restaurant_id
          AND is_available = TRUE
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Menu item is unavailable or invalid';
        END IF;

        v_total_cents :=
            v_total_cents +
            (v_menu_item.price_cents::BIGINT * v_quantity);
    END LOOP;

    IF v_total_cents <= 0 THEN
        RAISE EXCEPTION 'Order total must be greater than zero';
    END IF;

    -- Create the order and persist its idempotency information.
    INSERT INTO public.orders (
        customer_id,
        restaurant_id,
        status,
        total_cents,
        idempotency_key,
        checkout_fingerprint
    )
    VALUES (
        v_customer_id,
        p_restaurant_id,
        'placed',
        v_total_cents,
        p_idempotency_key,
        v_fingerprint
    )
    RETURNING id INTO v_order_id;

    -- PASS 2: Insert order item snapshots.
    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(p_items)
    LOOP
        v_quantity := (v_item->>'quantity')::INTEGER;

        SELECT
            id,
            name,
            price_cents
        INTO v_menu_item
        FROM public.menu_items
        WHERE id = (v_item->>'menu_item_id')::UUID
          AND restaurant_id = p_restaurant_id
          AND is_available = TRUE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Menu item became unavailable';
        END IF;

        INSERT INTO public.order_items (
            order_id,
            menu_item_id,
            item_name,
            unit_price_cents,
            quantity
        )
        VALUES (
            v_order_id,
            v_menu_item.id,
            v_menu_item.name,
            v_menu_item.price_cents,
            v_quantity
        );
    END LOOP;

    RETURN v_order_id;
END;
$function$;

-- 4. Ensure the function is owned by postgres.
ALTER FUNCTION public.place_order(UUID, JSONB, UUID)
OWNER TO postgres;

-- 5. Restrict execution permissions.
REVOKE ALL ON FUNCTION public.place_order(UUID, JSONB, UUID)
FROM PUBLIC;

REVOKE ALL ON FUNCTION public.place_order(UUID, JSONB, UUID)
FROM anon;

GRANT EXECUTE ON FUNCTION public.place_order(UUID, JSONB, UUID)
TO authenticated, service_role;

-- 6. Remove the old checkout function.
-- All current application checkout calls should use the
-- three-argument function with an idempotency key.
DROP FUNCTION IF EXISTS public.place_order(UUID, JSONB);
