
import { useCallback, useEffect, useState } from 'react'

import { supabase } from '../lib/supabase'

import type {
  DatabaseOrder,
  DatabaseOrderStatus,
} from '../types/databaseOrder'

interface RestaurantOrder extends DatabaseOrder {
  customerName: string
}

interface UseRestaurantOrdersOptions {
  restaurantId: string | null
}

export function useRestaurantOrders({
  restaurantId,
}: UseRestaurantOrdersOptions) {
  const [restaurantOrders, setRestaurantOrders] = useState<RestaurantOrder[]>([])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [orderError, setOrderError] = useState('')
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null)

  // Fetch orders belonging to the authenticated restaurant.
  const loadRestaurantOrders = useCallback(async () => {
    if (!restaurantId) {
      setRestaurantOrders([])
      return
    }

    setOrderError('')

    const { data, error } = await supabase
      .from('orders')
      .select(`
        id,
        customer_id,
        restaurant_id,
        rider_id,
        status,
        total_cents,
        created_at,
        order_items (
          id,
          item_name,
          unit_price_cents,
          quantity
        )
      `)
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false })

    if (error) {
      setOrderError(`Unable to load restaurant orders: ${error.message}`)
      return
    }

    const formattedOrders: RestaurantOrder[] = (
      (data ?? []) as unknown as DatabaseOrder[]
    ).map((order) => ({
      ...order,
      customerName: `Customer ${order.customer_id.slice(0, 8)}`,
    }))

    setRestaurantOrders(formattedOrders)
  }, [restaurantId])
  //Load Orders when the restaurant has been verified
    useEffect(() => {
        if (!restaurantId) return

        let isActive = true

        async function initializeOrders() {
            setOrdersLoading(true)

            await loadRestaurantOrders()

            if (isActive) {
            setOrdersLoading(false)
            }
        }

        void initializeOrders()

        return () => {
            isActive = false
        }
    }, [restaurantId, loadRestaurantOrders])

  // Update order status through the secure PostgreSQL RPC.
  const handleStatusChange = useCallback(
    async (
      orderId: string,
      newStatus: DatabaseOrderStatus,
    ): Promise<void> => {
      if (!restaurantId || updatingOrderId !== null) return

      setOrderError('')
      setUpdatingOrderId(orderId)

      try {
        const { data, error } = await supabase.rpc(
          'update_restaurant_order_status',
          {
            p_order_id: orderId,
            p_new_status: newStatus,
          },
        )

        if (error) {
          throw new Error(error.message)
        }

        if (!data) {
          throw new Error('The order status could not be updated.')
        }

        await loadRestaurantOrders()
      } catch (error) {
        setOrderError(
          error instanceof Error
            ? `Unable to update order: ${error.message}`
            : 'An unexpected error occurred while updating the order.',
        )
      } finally {
        setUpdatingOrderId(null)
      }
    },
    [restaurantId, updatingOrderId, loadRestaurantOrders],
  )

  return {
    restaurantOrders,
    ordersLoading,
    orderError,
    updatingOrderId,
    loadRestaurantOrders,
    handleStatusChange,
    setRestaurantOrders,
    setOrderError,
    setUpdatingOrderId,
  }
}
