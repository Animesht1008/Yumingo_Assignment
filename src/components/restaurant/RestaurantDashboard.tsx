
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
  onToggleAvailability: () => Promise<void>
  onRefreshOrders: () => void
  onStatusChange: (
    orderId: string,
    status: DatabaseOrderStatus,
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
    <div className="app-container restaurant-dashboard">
      <AppHeader
        onLogout={onLogout}
        restaurantName={restaurantName}
        isOpen={restaurantIsOpen}
        onToggleAvailability={onToggleAvailability}
        isUpdatingAvailability={isUpdatingAvailability}
      />

      <main className="restaurant-main">
        <section className="restaurant-page-heading">
          <div className="restaurant-heading-copy">
            <span className="restaurant-eyebrow">
              RESTAURANT MANAGEMENT
            </span>

            <h1>Restaurant Dashboard</h1>

            <p>
              Manage your menu, handle incoming orders, and
              keep track of your restaurant's activity.
            </p>
          </div>

          <button
            type="button"
            className="restaurant-refresh-button"
            onClick={() => void onRefreshOrders()}
            disabled={ordersLoading}
          >
            <span className="restaurant-refresh-icon" aria-hidden="true">
              ↻
            </span>
            {ordersLoading ? 'Refreshing...' : 'Refresh Orders'}
          </button>
        </section>

        {availabilityError && (
          <div
            className="restaurant-alert restaurant-alert-error"
            role="alert"
          >
            {availabilityError}
          </div>
        )}

        {orderError && (
          <div
            className="restaurant-alert restaurant-alert-error"
            role="alert"
          >
            {orderError}
          </div>
        )}

        <section className="restaurant-overview">
          <div className="restaurant-section-heading">
            <div>
              <h2>Order Overview</h2>
              <p>A quick look at your current orders.</p>
            </div>

            <div className="restaurant-live-indicator">
              <span className="restaurant-live-dot" />
              Live overview
            </div>
          </div>

          <div className="restaurant-summary-grid">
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
          </div>
        </section>

        <section className="restaurant-menu-section">
          <RestaurantMenuManager restaurantId={restaurantId} />
        </section>

        <section className="restaurant-orders-section">
          <div className="restaurant-orders-heading">
            <div>
              <span className="restaurant-eyebrow">
                ORDER MANAGEMENT
              </span>

              <h2>Restaurant Orders</h2>

              <p>
                Review customer orders and update their progress.
              </p>
            </div>

            <span className="restaurant-order-count">
              {restaurantOrders.length}{' '}
              {restaurantOrders.length === 1 ? 'Order' : 'Orders'}
            </span>
          </div>

          {ordersLoading ? (
            <div className="restaurant-empty-state">
              <div
                className="restaurant-loading-spinner"
                aria-hidden="true"
              />
              <h3>Loading orders</h3>
              <p>Please wait while we fetch your latest orders.</p>
            </div>
          ) : restaurantOrders.length === 0 ? (
            <div className="restaurant-empty-state">
              <div
                className="restaurant-empty-icon"
                aria-hidden="true"
              >
                🍽️
              </div>

              <h3>No orders yet</h3>

              <p>
                New customer orders will appear here once
                someone places an order.
              </p>

              <button
                type="button"
                className="restaurant-empty-refresh"
                onClick={() => void onRefreshOrders()}
              >
                Refresh Orders
              </button>
            </div>
          ) : (
            <div className="restaurant-orders-list">
              {restaurantOrders.map((order) => (
                <div
                  key={order.id}
                  className={
                    updatingOrderId === order.id
                      ? 'restaurant-order-updating'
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

      <footer className="restaurant-footer">
        <span>Yumingo</span>
        <span>Restaurant Management</span>
      </footer>
    </div>
  )
}

export default RestaurantDashboard
