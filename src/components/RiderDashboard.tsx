
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { DatabaseOrder } from '../types/databaseOrder'

interface RiderDashboardProps {
  onLogout: () => Promise<void>
}

interface RiderOrder extends DatabaseOrder {
  restaurants: {
    name: string
  } | null
}

const ORDER_SELECT = `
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
  ),
  restaurants (
    name
  )
`

const REQUEST_TIMEOUT_MS = 10000
const MAX_ACCEPT_ATTEMPTS = 2

function isTransientError(error: {
  message?: string
  code?: string
  status?: number
  name?: string
}) {
  const message = error.message?.toLowerCase() ?? ''

  if (error.status !== undefined && error.status >= 500) {
    return true
  }

  if (error.name === 'AbortError' || error.code === '57014') {
    return true
  }

  return (
    message.includes('network') ||
    message.includes('fetch') ||
    message.includes('timeout') ||
    message.includes('timed out') ||
    message.includes('connection reset') ||
    message.includes('temporarily unavailable') ||
    message.includes('aborted')
  )
}

function sleep(milliseconds: number) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds)
  })
}

function RiderDashboard({ onLogout }: RiderDashboardProps) {
  const [availableOrders, setAvailableOrders] = useState<RiderOrder[]>([])
  const [activeOrders, setActiveOrders] = useState<RiderOrder[]>([])

  const [loading, setLoading] = useState(true)
  const [acceptingOrderId, setAcceptingOrderId] = useState<string | null>(null)
  const [updatingDeliveryOrderId, setUpdatingDeliveryOrderId] =
    useState<string | null>(null)

  const [isOnline, setIsOnline] = useState<boolean | null>(null)
  const [updatingAvailability, setUpdatingAvailability] = useState(false)

  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const idempotencyKeys = useRef<Record<string, string>>({})

  const loadOrders = useCallback(async () => {
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError || !user) {
        throw new Error('Unable to identify the logged-in rider.')
      }

      const { data: riderData, error: riderError } = await supabase
        .from('riders')
        .select('is_online')
        .eq('id', user.id)
        .single()

      if (riderError) {
        throw new Error(
          `Unable to load rider availability: ${riderError.message}`,
        )
      }

      setIsOnline(riderData.is_online)

      const { data: availableData, error: availableError } =
        await supabase
          .from('orders')
          .select(ORDER_SELECT)
          .eq('status', 'ready_for_pickup')
          .is('rider_id', null)
          .order('created_at', { ascending: true })

      if (availableError) {
        throw new Error(
          `Unable to load available orders: ${availableError.message}`,
        )
      }

      const { data: activeData, error: activeError } = await supabase
        .from('orders')
        .select(ORDER_SELECT)
        .eq('rider_id', user.id)
        .in('status', ['assigned', 'picked_up'])
        .order('created_at', { ascending: false })

      if (activeError) {
        throw new Error(
          `Unable to load your active deliveries: ${activeError.message}`,
        )
      }

      setAvailableOrders((availableData ?? []) as unknown as RiderOrder[])
      setActiveOrders((activeData ?? []) as unknown as RiderOrder[])
      setError('')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while loading dashboard data.',
      )
    }
  }, [])

  useEffect(() => {
    let isActive = true

    async function initialize() {
      setLoading(true)
      await loadOrders()

      if (isActive) {
        setLoading(false)
      }
    }

    void initialize()

    return () => {
      isActive = false
    }
  }, [loadOrders])

  async function handleToggleAvailability() {
    if (isOnline === null || updatingAvailability) {
      return
    }

    setError('')
    setMessage('')
    setUpdatingAvailability(true)

    const nextAvailability = !isOnline

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError || !user) {
        throw new Error('Unable to identify the logged-in rider.')
      }

      const { data, error: updateError } = await supabase
        .from('riders')
        .update({ is_online: nextAvailability })
        .eq('id', user.id)
        .select('is_online')
        .single()

      if (updateError) {
        throw new Error(
          `Unable to update availability: ${updateError.message}`,
        )
      }

      setIsOnline(data.is_online)

      setMessage(
        data.is_online
          ? 'You are now online and can accept new deliveries.'
          : 'You are now offline and will not receive new deliveries.',
      )

      await loadOrders()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while updating availability.',
      )

      await loadOrders()
    } finally {
      setUpdatingAvailability(false)
    }
  }

  async function makeAcceptRequest(
    orderId: string,
    idempotencyKey: string,
  ) {
    const controller = new AbortController()

    const timeoutId = window.setTimeout(() => {
      controller.abort()
    }, REQUEST_TIMEOUT_MS)

    try {
      return await supabase
        .rpc('accept_order', {
          p_order_id: orderId,
          p_idempotency_key: idempotencyKey,
        })
        .abortSignal(controller.signal)
    } finally {
      window.clearTimeout(timeoutId)
    }
  }

  async function handleAcceptOrder(orderId: string) {
    if (
      acceptingOrderId !== null ||
      updatingDeliveryOrderId !== null ||
      updatingAvailability
    ) {
      return
    }

    setError('')
    setMessage('')
    setAcceptingOrderId(orderId)

    if (!idempotencyKeys.current[orderId]) {
      idempotencyKeys.current[orderId] = crypto.randomUUID()
    }

    const idempotencyKey = idempotencyKeys.current[orderId]

    try {
      for (let attempt = 1; attempt <= MAX_ACCEPT_ATTEMPTS; attempt++) {
        try {
          const { data, error: acceptError } = await makeAcceptRequest(
            orderId,
            idempotencyKey,
          )

          if (acceptError) {
            if (acceptError.message.toLowerCase().includes('unavailable')) {
              throw new Error(
                'This order is no longer available. Another rider may have accepted it.',
              )
            }

            if (!isTransientError(acceptError)) {
              throw new Error(
                `Unable to accept order: ${acceptError.message}`,
              )
            }

            if (attempt === MAX_ACCEPT_ATTEMPTS) {
              throw new Error(
                'The server did not respond after retrying. Your request may still have succeeded. Press Accept Order again to safely retry.',
              )
            }
          } else if (data) {
            delete idempotencyKeys.current[orderId]

            setMessage('Order accepted successfully!')
            await loadOrders()
            return
          } else {
            throw new Error(
              'The server returned an unexpected response. Please refresh and try again.',
            )
          }
        } catch (err) {
          if (err instanceof Error && !isTransientError(err)) {
            throw err
          }

          if (attempt === MAX_ACCEPT_ATTEMPTS) {
            throw new Error(
              'Network request failed after retrying. The order may already have been accepted. Press Accept Order again to safely retry.',
              { cause: err },
            )
          }
        }

        await sleep(500 * 2 ** (attempt - 1))
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while accepting the order.',
      )

      await loadOrders()
    } finally {
      setAcceptingOrderId(null)
    }
  }

  async function handleDeliveryStatusUpdate(
    orderId: string,
    newStatus: 'picked_up' | 'delivered',
  ) {
    if (
      updatingDeliveryOrderId !== null ||
      acceptingOrderId !== null
    ) {
      return
    }

    setError('')
    setMessage('')
    setUpdatingDeliveryOrderId(orderId)

    try {
      const { data, error: updateError } = await supabase.rpc(
        'update_delivery_status',
        {
          p_order_id: orderId,
          p_new_status: newStatus,
        },
      )

      if (updateError) {
        throw new Error(updateError.message)
      }

      if (data !== newStatus) {
        throw new Error(
          'The server returned an unexpected delivery status.',
        )
      }

      setMessage(
        newStatus === 'picked_up'
          ? 'Order marked as picked up successfully!'
          : 'Delivery completed successfully!',
      )

      await loadOrders()
    } catch (err) {
      setError(
        err instanceof Error
          ? `Unable to update delivery: ${err.message}`
          : 'An unexpected error occurred while updating delivery status.',
      )

      await loadOrders()
    } finally {
      setUpdatingDeliveryOrderId(null)
    }
  }

  function formatStatus(status: string) {
    return status.replaceAll('_', ' ')
  }

  function renderOrderCard(order: RiderOrder, isActive: boolean) {
    const isUpdating = updatingDeliveryOrderId === order.id

    return (
      <article
        className={`rider-order-card ${isActive ? 'rider-active-order' : 'rider-available-order'}`}
        key={order.id}
      >
        <div className="rider-order-main">
          <div className="rider-order-card-heading">
            <div>
              <span className="rider-order-eyebrow">
                {isActive ? 'YOUR DELIVERY' : 'NEW DELIVERY'}
              </span>
              <h3>{order.restaurants?.name ?? 'Restaurant'}</h3>
              <p className="rider-order-id">
                Order #{order.id.slice(0, 8)}
              </p>
            </div>

            <span
              className={`rider-status-badge rider-status-${order.status.replaceAll('_', '-')}`}
            >
              {formatStatus(order.status)}
            </span>
          </div>

          <div className="rider-order-items">
            <span className="rider-detail-label">ORDER ITEMS</span>
            {order.order_items.map((item) => (
              <p key={item.id}>
                <strong>{item.quantity} ×</strong> {item.item_name}
              </p>
            ))}
          </div>

          <div className="rider-order-meta">
            <div>
              <span className="rider-detail-label">ORDER TOTAL</span>
              <strong className="rider-order-total">
                ₹{(order.total_cents / 100).toFixed(2)}
              </strong>
            </div>

            <div>
              <span className="rider-detail-label">PLACED ON</span>
              <span className="rider-order-date">
                {new Date(order.created_at).toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        <div className="rider-order-actions">
          {isActive ? (
            <>
              {order.status === 'assigned' && (
                <button
                  type="button"
                  className="rider-primary-button"
                  onClick={() =>
                    void handleDeliveryStatusUpdate(order.id, 'picked_up')
                  }
                  disabled={
                    isUpdating ||
                    updatingDeliveryOrderId !== null ||
                    acceptingOrderId !== null
                  }
                >
                  {isUpdating ? 'Updating...' : 'Mark Picked Up'}
                </button>
              )}

              {order.status === 'picked_up' && (
                <button
                  type="button"
                  className="rider-primary-button rider-delivered-button"
                  onClick={() =>
                    void handleDeliveryStatusUpdate(order.id, 'delivered')
                  }
                  disabled={
                    isUpdating ||
                    updatingDeliveryOrderId !== null ||
                    acceptingOrderId !== null
                  }
                >
                  {isUpdating ? 'Updating...' : 'Mark Delivered'}
                </button>
              )}

              <span className="rider-waiting-message">
                {order.status === 'assigned'
                  ? 'Assigned to you'
                  : 'Delivery in progress'}
              </span>
            </>
          ) : (
            <button
              type="button"
              className="rider-primary-button"
              onClick={() => void handleAcceptOrder(order.id)}
              disabled={
                acceptingOrderId !== null ||
                updatingDeliveryOrderId !== null ||
                updatingAvailability ||
                isOnline !== true
              }
            >
              {acceptingOrderId === order.id
                ? 'Accepting...'
                : 'Accept Order'}
            </button>
          )}
        </div>
      </article>
    )
  }

  return (
    <div className="app-container rider-dashboard">
      <header className="app-header rider-app-header">
        <div className="brand">
          <div className="brand-icon">Y</div>
          <div>
            <h1>Yumingo</h1>
            <p>Delivery Partner</p>
          </div>
        </div>

        <div className="rider-header-right">
          <div className="rider-header-info">
            <strong>Rider Workspace</strong>
            <span>Delivery Management</span>
          </div>

          <button
            type="button"
            className="rider-logout-button"
            onClick={() => void onLogout()}
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="dashboard-content rider-main">
        <section className="rider-page-heading">
          <div className="rider-heading-copy">
            <span className="rider-eyebrow">DELIVERY PARTNER</span>
            <h2>Rider Dashboard</h2>
            <p>
              Manage your availability, accept deliveries, and track your
              active orders.
            </p>

            <div className="rider-availability">
              <span
                className={`rider-online-badge ${
                  isOnline === true
                    ? 'rider-online'
                    : isOnline === false
                      ? 'rider-offline'
                      : 'rider-checking'
                }`}
              >
                <span className="rider-online-dot" />
                {isOnline === null
                  ? 'Checking availability...'
                  : isOnline
                    ? 'You are Online'
                    : 'You are Offline'}
              </span>

              <button
                type="button"
                className={`rider-availability-button ${
                  isOnline === true ? 'rider-go-offline' : 'rider-go-online'
                }`}
                onClick={() => void handleToggleAvailability()}
                disabled={
                  isOnline === null || updatingAvailability || loading
                }
              >
                {updatingAvailability
                  ? 'Updating...'
                  : isOnline === true
                    ? 'Go Offline'
                    : 'Go Online'}
              </button>
            </div>
          </div>

          <button
            type="button"
            className="rider-refresh-button"
            onClick={() => void loadOrders()}
            disabled={loading || updatingAvailability}
          >
            <span className="rider-refresh-icon">↻</span>
            Refresh Deliveries
          </button>
        </section>

        {message && (
          <div className="rider-alert rider-alert-success" role="status">
            <span>✓</span>
            {message}
          </div>
        )}

        {error && (
          <div className="rider-alert rider-alert-error" role="alert">
            <span>!</span>
            {error}
          </div>
        )}

        {loading ? (
          <div className="rider-loading-state">
            <span className="rider-loading-spinner" />
            <p>Loading your deliveries...</p>
          </div>
        ) : (
          <>
            <section className="rider-overview">
              <div className="rider-section-heading">
                <div>
                  <h2>Delivery Overview</h2>
                  <p>A quick look at your current delivery activity.</p>
                </div>

                <span className="rider-live-indicator">
                  <span />
                  Live overview
                </span>
              </div>

              <div className="rider-summary-grid">
                <article className="rider-summary-card rider-active-summary">
                  <span className="rider-summary-label">
                    Active Deliveries
                  </span>
                  <strong>{activeOrders.length}</strong>
                  <p>Orders currently assigned to you</p>
                </article>

                <article className="rider-summary-card rider-available-summary">
                  <span className="rider-summary-label">
                    Available Orders
                  </span>
                  <strong>{availableOrders.length}</strong>
                  <p>Orders waiting for a rider</p>
                </article>
              </div>
            </section>

            <section className="rider-orders-section">
              <div className="rider-orders-heading">
                <div>
                  <span className="rider-eyebrow">YOUR WORK</span>
                  <h2>My Active Deliveries</h2>
                  <p>Orders you have accepted and are currently delivering.</p>
                </div>

                <span className="rider-order-count">
                  {activeOrders.length} Orders
                </span>
              </div>

              {activeOrders.length === 0 ? (
                <div className="rider-empty-state">
                  <div className="rider-empty-icon">↗</div>
                  <h3>No active deliveries</h3>
                  <p>
                    Orders you accept will appear here. Check available
                    deliveries below to get started.
                  </p>
                </div>
              ) : (
                <div className="rider-orders-list">
                  {activeOrders.map((order) =>
                    renderOrderCard(order, true),
                  )}
                </div>
              )}
            </section>

            <section className="rider-orders-section rider-available-section">
              <div className="rider-orders-heading">
                <div>
                  <span className="rider-eyebrow">PICK YOUR NEXT ORDER</span>
                  <h2>Available Deliveries</h2>
                  <p>
                    Accept a delivery to start your next pickup and drop-off.
                  </p>
                </div>

                <span className="rider-order-count">
                  {availableOrders.length} Orders
                </span>
              </div>

              {availableOrders.length === 0 ? (
                <div className="rider-empty-state">
                  <div className="rider-empty-icon">⌕</div>
                  <h3>No available orders</h3>
                  <p>
                    New pickup requests will appear here. Check again shortly.
                  </p>
                </div>
              ) : (
                <div className="rider-orders-list">
                  {availableOrders.map((order) =>
                    renderOrderCard(order, false),
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <footer className="app-footer rider-footer">
        Yumingo Rider Application
      </footer>
    </div>
  )
}

export default RiderDashboard
