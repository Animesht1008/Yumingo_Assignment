
import { useState } from 'react'
import type {
  DatabaseOrder,
  DatabaseOrderStatus,
} from '../types/databaseOrder'

interface RestaurantOrder extends DatabaseOrder {
  customerName: string
}

interface OrderCardProps {
  order: RestaurantOrder
  onStatusChange: (
    orderId: string,
    newStatus: DatabaseOrderStatus,
  ) => Promise<void>
}

const nextAction: Partial<
  Record<
    DatabaseOrderStatus,
    {
      label: string
      nextStatus: DatabaseOrderStatus
    }
  >
> = {
  placed: {
    label: 'Accept Order',
    nextStatus: 'accepted',
  },
  accepted: {
    label: 'Start Preparing',
    nextStatus: 'preparing',
  },
  preparing: {
    label: 'Mark Ready for Pickup',
    nextStatus: 'ready_for_pickup',
  },
}

const statusLabels: Record<DatabaseOrderStatus, string> = {
  placed: 'New Order',
  accepted: 'Accepted',
  preparing: 'Preparing',
  ready_for_pickup: 'Ready for Pickup',
  assigned: 'Assigned to Rider',
  picked_up: 'Picked Up',
  delivered: 'Delivered',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}

function OrderCard({ order, onStatusChange }: OrderCardProps) {
  const [updating, setUpdating] = useState(false)

  const action = nextAction[order.status]

  async function handleStatusUpdate() {
    if (!action || updating) return

    setUpdating(true)

    try {
      await onStatusChange(order.id, action.nextStatus)
    } finally {
      setUpdating(false)
    }
  }

  return (
    <article className="order-card restaurant-order-card">
      <div className="restaurant-order-main">
        <div className="restaurant-order-identity">
          <div className="restaurant-order-title-row">
            <h3>Order #{order.id.slice(0, 8)}</h3>

            <span
              className={`order-status restaurant-order-status status-${order.status.replaceAll('_', '-')}`}
            >
              {statusLabels[order.status]}
            </span>
          </div>

          <p className="restaurant-order-customer">
            <span className="restaurant-order-customer-label">
              Customer
            </span>
            {order.customerName}
          </p>
        </div>

        <div className="restaurant-order-items">
          <span className="restaurant-order-label">Order items</span>

          <div className="restaurant-order-item-list">
            {order.order_items.map((item) => (
              <p key={item.id}>
                <span className="restaurant-item-quantity">
                  {item.quantity} ×
                </span>
                {item.item_name}
              </p>
            ))}
          </div>
        </div>

        <div className="restaurant-order-total">
          <span className="restaurant-order-label">Order total</span>
          <strong>₹{(order.total_cents / 100).toFixed(2)}</strong>
        </div>

        <div className="restaurant-order-date">
          <span className="restaurant-order-label">Placed on</span>
          <span>{new Date(order.created_at).toLocaleString()}</span>
        </div>
      </div>

      <div className="restaurant-order-actions">
        {action ? (
          <button
            type="button"
            className="restaurant-order-action-button"
            onClick={() => void handleStatusUpdate()}
            disabled={updating}
          >
            {updating ? 'Updating...' : action.label}
          </button>
        ) : order.status === 'ready_for_pickup' ? (
          <span className="restaurant-order-waiting">
            Waiting for rider assignment
          </span>
        ) : (
          <span className="restaurant-order-waiting">
            {statusLabels[order.status]}
          </span>
        )}
      </div>
    </article>
  )
}

export default OrderCard
