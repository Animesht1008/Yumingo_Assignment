CREATE POLICY "Owners can read their menu items"
ON public.menu_items
FOR SELECT
TO authenticated
USING (
    public.owns_restaurant(restaurant_id)
    AND public.get_my_role() = 'restaurant_owner'::public.user_role
);
