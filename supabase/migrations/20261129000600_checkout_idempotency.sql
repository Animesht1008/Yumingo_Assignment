
BEGIN;

-- ============================================================
-- Yumingo: Checkout Idempotency
-- Migration: 20261129000600
-- ============================================================

-- 1. Add idempotency columns to orders.
ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS idempotency_key UUID;

ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS checkout_fingerprint TEXT;

-- 2. Ensure one checkout key can create only one order per customer.
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_customer_idempotency
ON public.orders (customer_id, idempotency_key)
WHERE idempotency_key IS NOT NULL;

-- ============================================================
-- 3. Create the idempotent checkout function.
-- ============================================================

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

    v_item JSONB;
    v_normalized_items JSONB := '[]'::JSONB;
    v_fingerprint TEXT;

    v_menu_item RECORD;
    v_quantity INTEGER;
    v_total_cents BIGINT := 0;

BEGIN
    -- --------------------------------------------------------
    -- 1. Validate authentication and customer role.
    -- --------------------------------------------------------

    v_customer_id := auth.uid();

    IF v_customer_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required'
            USING ERRCODE = '28000';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = v_customer_id
          AND role = 'customer'::public.user_role
    ) THEN
        RAISE EXCEPTION 'Only customers can place orders'
            USING ERRCODE = '42501';
    END IF;

    -- --------------------------------------------------------
    -- 2. Validate required parameters.
    -- --------------------------------------------------------

    IF p_idempotency_key IS NULL THEN
        RAISE EXCEPTION 'Idempotency key is required'
            USING ERRCODE = '22023';
    END IF;

    IF p_restaurant_id IS NULL THEN
        RAISE EXCEPTION 'Restaurant ID is required'
            USING ERRCODE = '22023';
    END IF;

    -- --------------------------------------------------------
    -- 3. Validate cart structure.
    -- --------------------------------------------------------

    IF p_items IS NULL THEN
        RAISE EXCEPTION 'Order must contain at least one item'
            USING ERRCODE = '22023';
    END IF;

    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Order items must be a JSON array'
            USING ERRCODE = '22023';
    END IF;

    IF jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Order must contain at least one item'
            USING ERRCODE = '22023';
    END IF;

    -- --------------------------------------------------------
    -- 4. Normalize the cart and generate its fingerprint.
    -- --------------------------------------------------------

    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(p_items)
    LOOP

        IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
           OR jsonb_typeof(v_item->'menu_item_id') IS DISTINCT FROM 'string'
           OR jsonb_typeof(v_item->'quantity') IS DISTINCT FROM 'number'
           OR (v_item->>'quantity') !~ '^[1-9][0-9]*$' THEN

            RAISE EXCEPTION 'Invalid order item'
                USING ERRCODE = '22023';
        END IF;

        -- Prevent integer overflow before casting.
        IF length(v_item->>'quantity') > 2 THEN
            RAISE EXCEPTION 'Maximum quantity per item is 99'
                USING ERRCODE = '22023';
        END IF;

        IF (v_item->>'quantity')::INTEGER > 99 THEN
            RAISE EXCEPTION 'Maximum quantity per item is 99'
                USING ERRCODE = '22023';
        END IF;

        v_quantity := (v_item->>'quantity')::INTEGER;

        v_normalized_items :=
            v_normalized_items ||
            jsonb_build_array(
                jsonb_build_object(
                    'menu_item_id', v_item->>'menu_item_id',
                    'quantity', v_quantity
                )
            );

    END LOOP;

    -- Sort items to generate a stable fingerprint regardless
    -- of the order in which items were submitted.
    SELECT jsonb_agg(
        value
        ORDER BY
            value->>'menu_item_id',
            (value->>'quantity')::INTEGER
    )
    INTO v_normalized_items
    FROM jsonb_array_elements(v_normalized_items);

    v_fingerprint :=
        md5(
            p_restaurant_id::TEXT
            || ':'
            || v_normalized_items::TEXT
        );

    -- --------------------------------------------------------
    -- 5. Serialize concurrent requests with the same key.
    -- --------------------------------------------------------

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_customer_id::TEXT || ':' || p_idempotency_key::TEXT,
            0
        )
    );

    -- --------------------------------------------------------
    -- 6. Check whether this checkout was already processed.
    -- --------------------------------------------------------

    SELECT id, checkout_fingerprint
    INTO v_existing_order_id, v_existing_fingerprint
    FROM public.orders
    WHERE customer_id = v_customer_id
      AND idempotency_key = p_idempotency_key;

    IF FOUND THEN

        IF v_existing_fingerprint IS DISTINCT FROM v_fingerprint THEN
            RAISE EXCEPTION
                'Idempotency key already used for a different checkout'
                USING ERRCODE = '22023';
        END IF;

        RETURN v_existing_order_id;

    END IF;

    -- --------------------------------------------------------
    -- 7. Validate restaurant availability.
    -- --------------------------------------------------------

    IF NOT EXISTS (
        SELECT 1
        FROM public.restaurants
        WHERE id = p_restaurant_id
          AND is_open = TRUE
    ) THEN

        RAISE EXCEPTION 'Restaurant is unavailable'
            USING ERRCODE = 'P0001';
    END IF;

    -- --------------------------------------------------------
    -- 8. PASS 1: Validate menu items and calculate total.
    -- Lock menu rows so their prices cannot change during
    -- this transaction.
    -- --------------------------------------------------------

    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(v_normalized_items)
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
            RAISE EXCEPTION 'Menu item is unavailable or invalid'
                USING ERRCODE = 'P0001';
        END IF;

        v_total_cents :=
            v_total_cents
            + (v_menu_item.price_cents::BIGINT * v_quantity);

    END LOOP;

    -- --------------------------------------------------------
    -- 9. Validate the calculated order total.
    -- --------------------------------------------------------

    IF v_total_cents <= 0 THEN
        RAISE EXCEPTION 'Order total must be greater than zero'
            USING ERRCODE = '22023';
    END IF;

    -- Prevent overflow of orders.total_cents (INTEGER).
    IF v_total_cents > 2147483647 THEN
        RAISE EXCEPTION
            USING ERRCODE = '22003',
                  MESSAGE = 'Order total exceeds the maximum supported amount.';
    END IF;

    -- --------------------------------------------------------
    -- 10. Create the order and persist idempotency information.
    -- --------------------------------------------------------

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
        'placed'::public.order_status,
        v_total_cents,
        p_idempotency_key,
        v_fingerprint
    )
    RETURNING id INTO v_order_id;

    -- --------------------------------------------------------
    -- 11. PASS 2: Insert order item snapshots.
    -- --------------------------------------------------------

    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(v_normalized_items)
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
            RAISE EXCEPTION 'Menu item became unavailable'
                USING ERRCODE = 'P0001';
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

-- ============================================================
-- 4. Set function ownership.
-- ============================================================

ALTER FUNCTION public.place_order(UUID, JSONB, UUID)
OWNER TO postgres;

-- ============================================================
-- 5. Restrict execution permissions.
-- ============================================================

REVOKE ALL ON FUNCTION public.place_order(UUID, JSONB, UUID)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.place_order(UUID, JSONB, UUID)
TO authenticated, service_role;

-- Keep the existing two-argument place_order function temporarily.
-- Remove it only in a separate cleanup migration after older
-- frontend sessions and clients are no longer using it.

COMMIT;
