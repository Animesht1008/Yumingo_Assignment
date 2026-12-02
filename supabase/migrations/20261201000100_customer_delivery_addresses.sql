
BEGIN;

-- ============================================================
-- Yumingo: Customer Delivery Address Book
-- Migration: 20261201000100
-- ============================================================

-- 1. Create customer delivery addresses.

CREATE TABLE public.customer_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    customer_id UUID NOT NULL
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    label TEXT NOT NULL
        CHECK (label IN ('Home', 'Office', 'Other')),

    recipient_name TEXT NOT NULL
        CHECK (
            char_length(btrim(recipient_name)) BETWEEN 1 AND 100
        ),

    recipient_phone TEXT NOT NULL
        CHECK (
            char_length(btrim(recipient_phone)) BETWEEN 7 AND 20
        ),

    address_line TEXT NOT NULL
        CHECK (
            char_length(btrim(address_line)) BETWEEN 5 AND 300
        ),

    city TEXT NOT NULL
        CHECK (
            char_length(btrim(city)) BETWEEN 1 AND 100
        ),

    postal_code TEXT NOT NULL
        CHECK (
            char_length(btrim(postal_code)) BETWEEN 3 AND 12
        ),

    delivery_instructions TEXT
        CHECK (
            delivery_instructions IS NULL
            OR char_length(delivery_instructions) <= 500
        ),

    is_default BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Only one default address per customer.

CREATE UNIQUE INDEX idx_customer_addresses_one_default
ON public.customer_addresses (customer_id)
WHERE is_default = TRUE;

-- 3. Customer address lookup index.

CREATE INDEX idx_customer_addresses_customer_created
ON public.customer_addresses (
    customer_id,
    created_at DESC
);

-- 4. Enable RLS.

ALTER TABLE public.customer_addresses
ENABLE ROW LEVEL SECURITY;

-- 5. RLS policies.

CREATE POLICY "Customers can view their own addresses"
ON public.customer_addresses
FOR SELECT
TO authenticated
USING (
    customer_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.role = 'customer'::public.user_role
    )
);

CREATE POLICY "Customers can insert their own addresses"
ON public.customer_addresses
FOR INSERT
TO authenticated
WITH CHECK (
    customer_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.role = 'customer'::public.user_role
    )
);

CREATE POLICY "Customers can update their own addresses"
ON public.customer_addresses
FOR UPDATE
TO authenticated
USING (
    customer_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.role = 'customer'::public.user_role
    )
)
WITH CHECK (
    customer_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.role = 'customer'::public.user_role
    )
);

-- 6. Restrict table privileges.

REVOKE ALL ON TABLE public.customer_addresses
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT
ON TABLE public.customer_addresses
TO authenticated;

-- Customers can insert address details, but cannot choose
-- is_default themselves. The database trigger handles that.

GRANT INSERT (
    customer_id,
    label,
    recipient_name,
    recipient_phone,
    address_line,
    city,
    postal_code,
    delivery_instructions
)
ON public.customer_addresses
TO authenticated;

-- Customers can edit address information, but cannot change
-- customer_id or is_default directly.

GRANT UPDATE (
    label,
    recipient_name,
    recipient_phone,
    address_line,
    city,
    postal_code,
    delivery_instructions
)
ON public.customer_addresses
TO authenticated;

-- 7. Shared lock strategy for address operations.
-- A transaction-level advisory lock serializes operations
-- belonging to the same customer.

-- 8. Automatically assign the first address as default.

CREATE OR REPLACE FUNCTION
public.assign_first_customer_address_default()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_customer_id UUID;
BEGIN
    v_customer_id := auth.uid();

    IF v_customer_id IS NULL
       OR v_customer_id <> NEW.customer_id THEN
        RAISE EXCEPTION 'Invalid customer ownership'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = v_customer_id
          AND role = 'customer'::public.user_role
    ) THEN
        RAISE EXCEPTION 'Only customers can save addresses'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_customer_id::TEXT,
            0
        )
    );

    NEW.is_default := NOT EXISTS (
        SELECT 1
        FROM public.customer_addresses
        WHERE customer_id = v_customer_id
          AND is_default = TRUE
    );

    RETURN NEW;
END;
$function$;

ALTER FUNCTION
public.assign_first_customer_address_default()
OWNER TO postgres;

REVOKE ALL ON FUNCTION
public.assign_first_customer_address_default()
FROM PUBLIC, anon, authenticated;

CREATE TRIGGER customer_addresses_first_default
BEFORE INSERT ON public.customer_addresses
FOR EACH ROW
EXECUTE FUNCTION
public.assign_first_customer_address_default();

-- 9. Automatically update updated_at.

CREATE OR REPLACE FUNCTION
public.update_customer_address_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
    NEW.updated_at := pg_catalog.now();
    RETURN NEW;
END;
$function$;

ALTER FUNCTION
public.update_customer_address_timestamp()
OWNER TO postgres;

CREATE TRIGGER customer_addresses_updated_at
BEFORE UPDATE ON public.customer_addresses
FOR EACH ROW
EXECUTE FUNCTION
public.update_customer_address_timestamp();

-- 10. Securely change the default address.

CREATE OR REPLACE FUNCTION
public.set_default_customer_address(
    p_address_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_customer_id UUID;
BEGIN
    v_customer_id := auth.uid();

    IF v_customer_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required'
            USING ERRCODE = '28000';
    END IF;

    IF p_address_id IS NULL THEN
        RAISE EXCEPTION 'Address ID is required'
            USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = v_customer_id
          AND role = 'customer'::public.user_role
    ) THEN
        RAISE EXCEPTION 'Only customers can change default addresses'
            USING ERRCODE = '42501';
    END IF;

    -- Serialize all default-address operations for this customer.

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_customer_id::TEXT,
            0
        )
    );

    PERFORM 1
    FROM public.customer_addresses
    WHERE id = p_address_id
      AND customer_id = v_customer_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Address not found or access denied'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.customer_addresses
    SET is_default = FALSE
    WHERE customer_id = v_customer_id
      AND is_default = TRUE;

    UPDATE public.customer_addresses
    SET is_default = TRUE
    WHERE id = p_address_id
      AND customer_id = v_customer_id;

END;
$function$;

ALTER FUNCTION
public.set_default_customer_address(UUID)
OWNER TO postgres;

REVOKE ALL ON FUNCTION
public.set_default_customer_address(UUID)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.set_default_customer_address(UUID)
TO authenticated;

-- 11. Securely delete an address.
-- If the deleted address was the default, promote the oldest
-- remaining address automatically.

CREATE OR REPLACE FUNCTION
public.delete_customer_address(
    p_address_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_customer_id UUID;
    v_was_default BOOLEAN;
    v_next_address_id UUID;
BEGIN
    v_customer_id := auth.uid();

    IF v_customer_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required'
            USING ERRCODE = '28000';
    END IF;

    IF p_address_id IS NULL THEN
        RAISE EXCEPTION 'Address ID is required'
            USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = v_customer_id
          AND role = 'customer'::public.user_role
    ) THEN
        RAISE EXCEPTION 'Only customers can delete addresses'
            USING ERRCODE = '42501';
    END IF;

    -- Same lock used by insertion and default changes.

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_customer_id::TEXT,
            0
        )
    );

    SELECT is_default
    INTO v_was_default
    FROM public.customer_addresses
    WHERE id = p_address_id
      AND customer_id = v_customer_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Address not found or access denied'
            USING ERRCODE = '42501';
    END IF;

    DELETE FROM public.customer_addresses
    WHERE id = p_address_id
      AND customer_id = v_customer_id;

    -- Promote the oldest remaining address if necessary.

    IF v_was_default THEN

        SELECT id
        INTO v_next_address_id
        FROM public.customer_addresses
        WHERE customer_id = v_customer_id
        ORDER BY created_at ASC, id ASC
        LIMIT 1;

        IF v_next_address_id IS NOT NULL THEN
            UPDATE public.customer_addresses
            SET is_default = TRUE
            WHERE id = v_next_address_id
              AND customer_id = v_customer_id;
        END IF;

    END IF;

END;
$function$;

ALTER FUNCTION
public.delete_customer_address(UUID)
OWNER TO postgres;

REVOKE ALL ON FUNCTION
public.delete_customer_address(UUID)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.delete_customer_address(UUID)
TO authenticated;

COMMIT;
