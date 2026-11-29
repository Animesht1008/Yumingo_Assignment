
import AppHeader from '../AppHeader'
import SummaryCard from '../SummaryCard'
import OrderCard from '../OrderCard'
import RestaurantMenuManager from '../RestaurantMenuManager'

import type {
  DatabaseOrder,
  DatabaseOrderStatus,
} from '../../types/databaseOrder'

interface RestaurantOrder extends DatabaseOrder {
  customerName: string
}

interface RestaurantDashboardProps {
  restaurantId: string
  restaurantName: string
  restaurantIsOpen: boolean
  isUpdatingAvailability: boolean
  availabilityError: string
  restaurantOrders: RestaurantOrder[]
  ordersLoading: boolean
  orderError: string
  updatingOrderId: string | null
  onLogout: () => void
  onToggleAvailability: () => void
  onRefreshOrders: () => void
  onStatusChange: (
    orderId: string,
    newStatus: DatabaseOrderStatus,
  ) => Promise<void>
}

function RestaurantDashboard({
  restaurantId,
  restaurantName,
  restaurantIsOpen,
  isUpdatingAvailability,
  availabilityError,
  restaurantOrders,
  ordersLoading,
  orderError,
  updatingOrderId,
  onLogout,
  onToggleAvailability,
  onRefreshOrders,
  onStatusChange,
}: RestaurantDashboardProps) {
  const newOrders = restaurantOrders.filter(
    (order) => order.status === 'placed',
  ).length

  const preparingOrders = restaurantOrders.filter(
    (order) =>
      order.status === 'accepted' ||
      order.status === 'preparing',
  ).length

  const readyOrders = restaurantOrders.filter(
    (order) => order.status === 'ready_for_pickup',
  ).length

  return (
    <div className="app-container">
      <AppHeader
        onLogout={onLogout}
        restaurantName={restaurantName}
        isOpen={restaurantIsOpen}
        onToggleAvailability={onToggleAvailability}
        isUpdatingAvailability={isUpdatingAvailability}
      />

      <main className="dashboard-content">
        <section className="dashboard-heading">
          <div>
            <h2>Restaurant Dashboard</h2>
            <p>Manage incoming orders and track their progress.</p>
          </div>

          <button
            type="button"
            onClick={onRefreshOrders}
            disabled={ordersLoading}
          >
            {ordersLoading ? 'Refreshing...' : 'Refresh'}
          </button>
        </section>

        {availabilityError && (
          <p className="error-message" role="alert">
            {availabilityError}
          </p>
        )}

        {orderError && (
          <p role="alert">{orderError}</p>
        )}

        <section className="summary-grid">
          <SummaryCard
            title="New Orders"
            value={newOrders}
            description="Orders waiting for acceptance"
            variant="pending"
          />

          <SummaryCard
            title="Preparing"
            value={preparingOrders}
            description="Accepted or being prepared"
            variant="preparing"
          />

          <SummaryCard
            title="Ready for Pickup"
            value={readyOrders}
            description="Orders waiting for a rider"
            variant="ready"
          />
        </section>

        <RestaurantMenuManager restaurantId={restaurantId} />

        <section className="orders-section">
          <h2>Restaurant Orders</h2>

          {ordersLoading ? (
            <p>Loading restaurant orders...</p>
          ) : restaurantOrders.length === 0 ? (
            <div className="empty-state">
              <h3>No orders yet</h3>
              <p>New customer orders will appear here.</p>
            </div>
          ) : (
            <div className="orders-list">
              {restaurantOrders.map((order) => (
                <div
                  key={order.id}
                  className={
                    updatingOrderId === order.id
                      ? 'order-updating'
                      : ''
                  }
                >
                  <OrderCard
                    order={order}
                    onStatusChange={onStatusChange}
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="app-footer">
        Yumingo Restaurant Application
      </footer>
    </div>
  )
}

export default RestaurantDashboard
