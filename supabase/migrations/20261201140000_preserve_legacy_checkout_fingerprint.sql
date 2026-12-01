BEGIN;

-- Preserve legacy checkout idempotency fingerprints while keeping
-- canonical cart handling for new checkouts.

CREATE OR REPLACE FUNCTION public.place_order(
    p_restaurant_id uuid,
    p_items jsonb,
    p_idempotency_key uuid,
    p_address_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_customer_id uuid;
    v_order_id uuid;

    v_existing_order_id uuid;
    v_existing_fingerprint text;
    v_existing_restaurant_id uuid;
    v_existing_address_id uuid;
    v_existing_items jsonb;
    v_requested_items jsonb;

    v_item jsonb;
    v_normalized_items jsonb := '[]'::jsonb;
    v_legacy_normalized_items jsonb := '[]'::jsonb;
    v_fingerprint text;
    v_address_snapshot jsonb;

    v_address record;
    v_menu_item record;
    v_quantity integer;
    v_total_cents bigint := 0;
BEGIN
    -- 1. Validate authentication and customer role.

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

    -- 2. Validate required parameters.

    IF p_idempotency_key IS NULL
       OR p_restaurant_id IS NULL
       OR p_address_id IS NULL THEN
        RAISE EXCEPTION 'Restaurant, address and idempotency key are required'
            USING ERRCODE = '22023';
    END IF;

    -- 3. Validate cart structure.

    IF p_items IS NULL
       OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Order must contain at least one item'
            USING ERRCODE = '22023';
    END IF;

    -- 4. Normalize and validate individual cart entries.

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

        IF (v_item->>'menu_item_id') !~*
           '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            RAISE EXCEPTION 'Invalid menu item ID'
                USING ERRCODE = '22023';
        END IF;

        IF length(v_item->>'quantity') > 2
           OR (v_item->>'quantity')::integer > 99 THEN
            RAISE EXCEPTION 'Maximum quantity per item is 99'
                USING ERRCODE = '22023';
        END IF;

        v_quantity := (v_item->>'quantity')::integer;

        -- Preserve the old representation for legacy idempotency checks.
        v_legacy_normalized_items :=
            v_legacy_normalized_items ||
            jsonb_build_array(
                jsonb_build_object(
                    'menu_item_id', v_item->>'menu_item_id',
                    'quantity', v_quantity
                )
            );

        -- Keep normalized lowercase UUIDs for canonical processing.
        v_normalized_items :=
            v_normalized_items ||
            jsonb_build_array(
                jsonb_build_object(
                    'menu_item_id', lower(v_item->>'menu_item_id'),
                    'quantity', v_quantity
                )
            );
    END LOOP;

    -- Preserve the exact sorting behavior used by the previous checkout RPC.
    SELECT jsonb_agg(
        value
        ORDER BY
            value->>'menu_item_id',
            (value->>'quantity')::integer
    )
    INTO v_legacy_normalized_items
    FROM jsonb_array_elements(v_legacy_normalized_items);

    -- 5. Canonicalize the cart.
    -- Sort and group duplicate menu item IDs into one entry.
    -- Enforce the maximum combined quantity of 99.

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'menu_item_id', grouped.menu_item_id::text,
                'quantity', grouped.quantity
            )
            ORDER BY grouped.menu_item_id
        ),
        '[]'::jsonb
    )
    INTO v_requested_items
    FROM (
        SELECT
            (value->>'menu_item_id')::uuid AS menu_item_id,
            SUM((value->>'quantity')::integer)::integer AS quantity
        FROM jsonb_array_elements(v_normalized_items)
        GROUP BY (value->>'menu_item_id')::uuid
    ) AS grouped;

    IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(v_requested_items) AS item(value)
        WHERE (item.value->>'quantity')::integer > 99
    ) THEN
        RAISE EXCEPTION 'Maximum combined quantity per item is 99'
            USING ERRCODE = '22023';
    END IF;

    -- Keep a stable canonical representation for checkout fingerprints.
    v_normalized_items := v_requested_items;

    -- 6. Serialize requests using the same customer and idempotency key.

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_customer_id::text || ':' || p_idempotency_key::text,
            0
        )
    );

    -- 7. Check for an existing order BEFORE looking up the saved address.
    -- This permits safe retry if the original saved address was edited/deleted
    -- after the original checkout committed but its response was lost.

    SELECT
        o.id,
        o.checkout_fingerprint,
        o.restaurant_id,
        odd.address_id
    INTO
        v_existing_order_id,
        v_existing_fingerprint,
        v_existing_restaurant_id,
        v_existing_address_id
    FROM public.orders AS o
    LEFT JOIN public.order_delivery_details AS odd
        ON odd.order_id = o.id
    WHERE o.customer_id = v_customer_id
      AND o.idempotency_key = p_idempotency_key;

    IF FOUND THEN

        IF v_existing_restaurant_id IS DISTINCT FROM p_restaurant_id THEN
            RAISE EXCEPTION
                'Idempotency key already used for a different checkout'
                USING ERRCODE = '22023';
        END IF;

        -- New orders: compare stored original address ID and canonical cart.

        IF v_existing_address_id IS NOT NULL THEN

            IF v_existing_address_id IS DISTINCT FROM p_address_id THEN
                RAISE EXCEPTION
                    'Idempotency key already used for a different checkout'
                    USING ERRCODE = '22023';
            END IF;

            SELECT COALESCE(
                jsonb_agg(
                    jsonb_build_object(
                        'menu_item_id', grouped.menu_item_id::text,
                        'quantity', grouped.quantity
                    )
                    ORDER BY grouped.menu_item_id
                ),
                '[]'::jsonb
            )
            INTO v_existing_items
            FROM (
                SELECT
                    oi.menu_item_id,
                    SUM(oi.quantity)::integer AS quantity
                FROM public.order_items AS oi
                WHERE oi.order_id = v_existing_order_id
                GROUP BY oi.menu_item_id
            ) AS grouped;

            IF v_existing_items IS DISTINCT FROM v_requested_items THEN
                RAISE EXCEPTION
                    'Idempotency key already used for a different checkout'
                    USING ERRCODE = '22023';
            END IF;

            RETURN v_existing_order_id;
        END IF;

        -- Legacy order fallback: old orders have no stored address_id.

        SELECT
            id,
            recipient_name,
            recipient_phone,
            address_line,
            city,
            postal_code,
            delivery_instructions
        INTO v_address
        FROM public.customer_addresses
        WHERE id = p_address_id
          AND customer_id = v_customer_id
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION
                'Saved delivery address not found for this earlier checkout'
                USING ERRCODE = '22023';
        END IF;

        v_address_snapshot := jsonb_build_object(
            'address_id', v_address.id,
            'recipient_name', v_address.recipient_name,
            'recipient_phone', v_address.recipient_phone,
            'address_line', v_address.address_line,
            'city', v_address.city,
            'postal_code', v_address.postal_code,
            'delivery_instructions', v_address.delivery_instructions
        );

        v_fingerprint := md5(
            p_restaurant_id::text
            || ':'
            || v_legacy_normalized_items::text
            || ':'
            || v_address_snapshot::text
        );

        IF v_existing_fingerprint IS DISTINCT FROM v_fingerprint THEN
            RAISE EXCEPTION
                'Idempotency key already used for a different checkout'
                USING ERRCODE = '22023';
        END IF;

        RETURN v_existing_order_id;
    END IF;

    -- 8. No existing order: lock and validate the current saved address.

    SELECT
        id,
        recipient_name,
        recipient_phone,
        address_line,
        city,
        postal_code,
        delivery_instructions
    INTO v_address
    FROM public.customer_addresses
    WHERE id = p_address_id
      AND customer_id = v_customer_id
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Saved delivery address not found'
            USING ERRCODE = '22023';
    END IF;

    v_address_snapshot := jsonb_build_object(
        'address_id', v_address.id,
        'recipient_name', v_address.recipient_name,
        'recipient_phone', v_address.recipient_phone,
        'address_line', v_address.address_line,
        'city', v_address.city,
        'postal_code', v_address.postal_code,
        'delivery_instructions', v_address.delivery_instructions
    );

    v_fingerprint := md5(
        p_restaurant_id::text
        || ':'
        || v_normalized_items::text
        || ':'
        || v_address_snapshot::text
    );

    -- 9. Validate restaurant availability.

    IF NOT EXISTS (
        SELECT 1
        FROM public.restaurants
        WHERE id = p_restaurant_id
          AND is_open = true
    ) THEN
        RAISE EXCEPTION 'Restaurant is unavailable'
            USING ERRCODE = 'P0001';
    END IF;

    -- 10. Validate menu items and calculate total using canonical quantities.

    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(v_requested_items)
    LOOP
        v_quantity := (v_item->>'quantity')::integer;

        SELECT
            id,
            name,
            price_cents
        INTO v_menu_item
        FROM public.menu_items
        WHERE id = (v_item->>'menu_item_id')::uuid
          AND restaurant_id = p_restaurant_id
          AND is_available = true
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Menu item is unavailable or invalid'
                USING ERRCODE = 'P0001';
        END IF;

        v_total_cents :=
            v_total_cents
            + (v_menu_item.price_cents::bigint * v_quantity);
    END LOOP;

    IF v_total_cents <= 0 THEN
        RAISE EXCEPTION 'Order total must be greater than zero'
            USING ERRCODE = '22023';
    END IF;

    IF v_total_cents > 2147483647 THEN
        RAISE EXCEPTION 'Order total exceeds the maximum supported amount'
            USING ERRCODE = '22003';
    END IF;

    -- 11. Create the order.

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

    -- 12. Insert exactly one order_items row per menu item.

    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(v_requested_items)
    LOOP
        v_quantity := (v_item->>'quantity')::integer;

        SELECT
            id,
            name,
            price_cents
        INTO v_menu_item
        FROM public.menu_items
        WHERE id = (v_item->>'menu_item_id')::uuid
          AND restaurant_id = p_restaurant_id
          AND is_available = true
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

    -- 13. Persist immutable delivery snapshot and original address ID.

    INSERT INTO public.order_delivery_details (
        order_id,
        address_id,
        recipient_name,
        recipient_phone,
        address_line,
        city,
        postal_code,
        delivery_instructions
    )
    VALUES (
        v_order_id,
        v_address.id,
        v_address.recipient_name,
        v_address.recipient_phone,
        v_address.address_line,
        v_address.city,
        v_address.postal_code,
        v_address.delivery_instructions
    );

    RETURN v_order_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.place_order(uuid, jsonb, uuid, uuid)
    FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.place_order(uuid, jsonb, uuid, uuid)
    TO authenticated;

COMMIT;
