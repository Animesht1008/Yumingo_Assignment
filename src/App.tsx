
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'

import { supabase } from './lib/supabase'

import AppHeader from './components/AppHeader'
import SummaryCard from './components/SummaryCard'
import OrderCard from './components/OrderCard'
import RiderDashboard from './components/RiderDashboard'
import CustomerDashboard from './components/CustomerDashboard'
import AdminDashboard from './components/AdminDashboard'

import type {
  DatabaseOrder,
  DatabaseOrderStatus,
} from './types/databaseOrder'

interface RestaurantOrder extends DatabaseOrder {
  customerName: string
}

type AuthMode = 'login' | 'signup' | 'forgot-password' | 'reset-password'

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const authenticatedUserId = session?.user.id

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMode, setAuthMode] = useState<AuthMode>('login')
  const [authLoading, setAuthLoading] = useState(false)
  const [confirmationSent, setConfirmationSent] = useState(false)
  const [passwordResetSent, setPasswordResetSent] = useState(false)
  const [passwordResetComplete, setPasswordResetComplete] = useState(false)
  const [passwordConfirmation, setPasswordConfirmation] = useState('')

  const [profileLoading, setProfileLoading] = useState(false)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [riderAuthorized, setRiderAuthorized] = useState(false)

  const [restaurantId, setRestaurantId] = useState<string | null>(null)
  const [restaurantName, setRestaurantName] = useState('')
  const [restaurantIsOpen, setRestaurantIsOpen] = useState(false)
  const [isUpdatingAvailability, setIsUpdatingAvailability] = useState(false)
  const [availabilityError, setAvailabilityError] = useState('')
  const [restaurantOrders, setRestaurantOrders] = useState<RestaurantOrder[]>([])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [orderError, setOrderError] = useState('')
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null)

  const [accessError, setAccessError] = useState('')

  // Listen for Supabase authentication changes.
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, currentSession) => {
      if (event === 'PASSWORD_RECOVERY') {
        setEmail(currentSession?.user.email ?? '')
        setAuthMode('reset-password')
        setPasswordResetSent(false)
        setPasswordResetComplete(false)
      }

      setSession(currentSession)
    })

    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  // Verify the authenticated user's role and permissions.
  useEffect(() => {
    if (!authenticatedUserId) {
      return
    }

    let isActive = true

    async function verifyUserAccess() {
      setProfileLoading(true)
      setAccessError('')
      setUserRole(null)
      setIsAdmin(false)
      setRiderAuthorized(false)
      setRestaurantId(null)
      setRestaurantName('')
      setRestaurantIsOpen(false)
      setAvailabilityError('')

      try {
        // Admin authorization is checked independently of the profile role.
        const { data: adminResult, error: adminError } = await supabase.rpc(
          'is_yumingo_admin',
        )

        if (adminError) {
          throw new Error(
            `Unable to verify administrator access: ${adminError.message}`,
          )
        }

        if (!isActive) return

        if (adminResult === true) {
          setIsAdmin(true)
          return
        }

        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', authenticatedUserId)
          .single()

        if (profileError || !profile) {
          throw new Error('Unable to verify your user profile.')
        }

        if (!isActive) return

        setUserRole(profile.role)

        // Verify rider profile.
        if (profile.role === 'rider') {
          const { data: rider, error: riderError } = await supabase
            .from('riders')
            .select('id')
            .eq('id', authenticatedUserId)
            .maybeSingle()

          if (riderError) {
            throw new Error(
              `Unable to verify rider access: ${riderError.message}`,
            )
          }

          if (!rider) {
            throw new Error('Rider profile not found.')
          }

          if (!isActive) return

          setRiderAuthorized(true)
          return
        }

        // Verify restaurant ownership.
        if (profile.role === 'restaurant_owner') {
          const { data: restaurant, error: restaurantError } =
            await supabase
              .from('restaurants')
              .select('id, name, is_open')
              .eq('owner_id', authenticatedUserId)
              .maybeSingle()

          if (restaurantError) {
            throw new Error(
              `Unable to verify restaurant access: ${restaurantError.message}`,
            )
          }

          if (!restaurant) {
            throw new Error(
              'No restaurant is associated with this account.',
            )
          }

          if (!isActive) return

          setRestaurantId(restaurant.id)
          setRestaurantName(restaurant.name)
          setRestaurantIsOpen(restaurant.is_open)
          return
        }

        // Customers are authorized through their authenticated profile.
        if (profile.role === 'customer') {
          return
        }

        throw new Error(
          'Your account does not have permission to access this application.',
        )
      } catch (error) {
        if (!isActive) return

        setAccessError(
          error instanceof Error
            ? error.message
            : 'An unexpected authorization error occurred.',
        )
      } finally {
        if (isActive) {
          setProfileLoading(false)
        }
      }
    }

    void verifyUserAccess()

    return () => {
      isActive = false
    }
  }, [authenticatedUserId])

  // Fetch orders belonging to the authenticated restaurant.
  const loadRestaurantOrders = useCallback(async () => {
    if (!restaurantId) return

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

  // Load orders after restaurant ownership is verified.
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

  // Authenticate an existing user.
  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setAuthLoading(true)
    setAccessError('')
    setConfirmationSent(false)

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (error) {
        setAccessError(error.message)
      }
    } catch {
      setAccessError('Unable to sign in. Please try again.')
    } finally {
      setAuthLoading(false)
    }
  }

  // Send a password-reset email to the user.
  async function handleForgotPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setAuthLoading(true)
    setAccessError('')
    setPasswordResetSent(false)

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: window.location.origin },
      )

      if (error) throw error

      setPasswordResetSent(true)
    } catch (error) {
      setAccessError(
        error instanceof Error
          ? error.message
          : 'Unable to send the password-reset email. Please try again.',
      )
    } finally {
      setAuthLoading(false)
    }
  }

  // Save the new password after the user opens the recovery link.
  async function handlePasswordUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (password.length < 6) {
      setAccessError('Your new password must contain at least 6 characters.')
      return
    }

    if (password !== passwordConfirmation) {
      setAccessError('The password fields do not match.')
      return
    }

    setAuthLoading(true)
    setAccessError('')

    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error

      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) throw signOutError

      setPassword('')
      setPasswordConfirmation('')
      setAuthMode('login')
      setPasswordResetComplete(true)
    } catch (error) {
      setAccessError(
        error instanceof Error
          ? error.message
          : 'Unable to update your password. Please try again.',
      )
    } finally {
      setAuthLoading(false)
    }
  }

  // Register a new customer account.
  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setAuthLoading(true)
    setAccessError('')
    setConfirmationSent(false)

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
        },
      })

      if (error) {
        throw error
      }

      if (data.user && !data.session) {
        setConfirmationSent(true)
      } else if (data.session) {
        setAuthMode('login')
        setConfirmationSent(false)
      } else {
        throw new Error(
          'Account registration could not be completed. Please try again.',
        )
      }
    } catch (error) {
      setAccessError(
        error instanceof Error
          ? error.message
          : 'Unable to create your account. Please try again.',
      )
    } finally {
      setAuthLoading(false)
    }
  }

  // Sign out the current user.
  async function handleLogout() {
    const { error } = await supabase.auth.signOut()

    if (error) {
      setAccessError(`Unable to sign out: ${error.message}`)
      return
    }

    setEmail('')
    setPassword('')
    setAuthMode('login')
    setConfirmationSent(false)
    setPasswordResetSent(false)
    setPasswordResetComplete(false)
    setPasswordConfirmation('')
    setUserRole(null)
    setIsAdmin(false)
    setRiderAuthorized(false)
    setRestaurantId(null)
    setRestaurantName('')
    setRestaurantIsOpen(false)
    setIsUpdatingAvailability(false)
    setAvailabilityError('')
    setRestaurantOrders([])
    setProfileLoading(false)
    setAccessError('')
    setOrderError('')
  }

  // Update the authenticated restaurant owner's availability in PostgreSQL.
  async function handleToggleAvailability(): Promise<void> {
    if (!restaurantId || !authenticatedUserId || isUpdatingAvailability) {
      return
    }

    const nextIsOpen = !restaurantIsOpen
    setIsUpdatingAvailability(true)
    setAvailabilityError('')

    try {
      const { data, error } = await supabase
        .from('restaurants')
        .update({ is_open: nextIsOpen })
        .eq('id', restaurantId)
        .eq('owner_id', authenticatedUserId)
        .select('id, is_open')
        .single()

      if (error) {
        throw new Error(error.message)
      }

      if (!data) {
        throw new Error('The restaurant availability could not be updated.')
      }

      setRestaurantIsOpen(data.is_open)
    } catch (error) {
      setAvailabilityError(
        error instanceof Error
          ? `Unable to update restaurant availability: ${error.message}`
          : 'An unexpected error occurred while updating availability.',
      )
    } finally {
      setIsUpdatingAvailability(false)
    }
  }
  // Update the order status through the secure PostgreSQL RPC.
  async function handleStatusChange(
    orderId: string,
    newStatus: DatabaseOrderStatus,
  ): Promise<void> {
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
  }


  // Authentication and password-recovery screens.
  if (!session || authMode === 'reset-password') {
    const isLogin = authMode === 'login'
    const isSignup = authMode === 'signup'
    const isForgotPassword = authMode === 'forgot-password'
    const isResetPassword = authMode === 'reset-password'

    const handleAuthSubmit = isLogin
      ? handleLogin
      : isSignup
        ? handleSignup
        : isForgotPassword
          ? handleForgotPassword
          : handlePasswordUpdate

    return (
      <div className="app-container">
        <main className="login-container">
          <div className="login-card">
            <h1>Yumingo</h1>
            <p>
              {isLogin
                ? 'Sign in to access your dashboard.'
                : isSignup
                  ? 'Create your Yumingo customer account.'
                  : isForgotPassword
                    ? 'Enter your email address and we will send you a password-reset link.'
                    : 'Choose a new password for your Yumingo account.'}
            </p>

            <form onSubmit={handleAuthSubmit}>
              <div className="form-group">
                <label htmlFor="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Enter your email"
                  autoComplete="email"
                  required
                  disabled={isResetPassword}
                />
              </div>

              {!isForgotPassword && (
                <div className="form-group">
                  <label htmlFor="password">
                    {isResetPassword ? 'New password' : 'Password'}
                  </label>
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={isResetPassword ? 'Enter your new password' : 'Enter your password'}
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    minLength={6}
                    required
                  />
                </div>
              )}

              {isResetPassword && (
                <div className="form-group">
                  <label htmlFor="passwordConfirmation">Confirm new password</label>
                  <input
                    id="passwordConfirmation"
                    type="password"
                    value={passwordConfirmation}
                    onChange={(event) => setPasswordConfirmation(event.target.value)}
                    placeholder="Re-enter your new password"
                    autoComplete="new-password"
                    minLength={6}
                    required
                  />
                </div>
              )}

              {accessError && (
                <p className="error-message" role="alert">
                  {accessError}
                </p>
              )}

              {confirmationSent && (
                <p role="status">
                  Account created successfully! Please check your email inbox and click the confirmation link before signing in.
                </p>
              )}

              {passwordResetSent && (
                <p role="status">
                  If an account exists for this email, a password-reset link has been sent. Check your inbox.
                </p>
              )}

              {passwordResetComplete && (
                <p role="status">
                  Your password has been updated successfully. Please sign in with your new password.
                </p>
              )}

              <button type="submit" disabled={authLoading}>
                {authLoading
                  ? isLogin
                    ? 'Signing in...'
                    : isSignup
                      ? 'Creating account...'
                      : isForgotPassword
                        ? 'Sending link...'
                        : 'Updating password...'
                  : isLogin
                    ? 'Sign In'
                    : isSignup
                      ? 'Create Account'
                      : isForgotPassword
                        ? 'Send Reset Link'
                        : 'Update Password'}
              </button>
            </form>

            {isLogin && (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('forgot-password')
                  setAccessError('')
                  setPasswordResetSent(false)
                  setPasswordResetComplete(false)
                  setPassword('')
                }}
                disabled={authLoading}
              >
                Forgot password?
              </button>
            )}

            {!isForgotPassword && !isResetPassword && (
              <button
                type="button"
                onClick={() => {
                  setAuthMode(isLogin ? 'signup' : 'login')
                  setConfirmationSent(false)
                  setPasswordResetComplete(false)
                  setAccessError('')
                  setPassword('')
                }}
                disabled={authLoading}
              >
                {isLogin ? 'Create a new account' : 'Already have an account? Sign in'}
              </button>
            )}

            {(isForgotPassword || isResetPassword) && (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login')
                  setAccessError('')
                  setPassword('')
                  setPasswordConfirmation('')
                  setPasswordResetSent(false)
                }}
                disabled={authLoading}
              >
                Back to sign in
              </button>
            )}
          </div>
        </main>
      </div>
    )
  }

  // Wait for role and ownership verification.
  if (profileLoading) {
    return (
      <div className="app-container">
        <main className="dashboard-content">
          <p>Verifying your account permissions...</p>
        </main>
      </div>
    )
  }

  // Authorization errors.
  if (accessError) {
    return (
      <div className="app-container">
        <main className="dashboard-content">
          <section className="login-card">
            <h2>Access Denied</h2>
            <p className="error-message" role="alert">
              {accessError}
            </p>

            <button type="button" onClick={() => void handleLogout()}>
              Sign Out
            </button>
          </section>
        </main>
      </div>
    )
  }

  // Administrator dashboard.
  if (isAdmin) {
    return <AdminDashboard onLogout={handleLogout} />
  }

  // Rider dashboard.
  if (userRole === 'rider' && riderAuthorized) {
    return <RiderDashboard onLogout={handleLogout} />
  }

  // Customer dashboard.
  if (userRole === 'customer') {
    return (
      <CustomerDashboard
        customerId={session.user.id}
        onLogout={handleLogout}
      />
    )
  }

  // Restaurant owner dashboard.
  if (userRole !== 'restaurant_owner' || !restaurantId) {
    return (
      <div className="app-container">
        <main className="dashboard-content">
          <section className="login-card">
            <h2>Access Denied</h2>
            <p>Your account is not authorized for this dashboard.</p>

            <button type="button" onClick={() => void handleLogout()}>
              Sign Out
            </button>
          </section>
        </main>
      </div>
    )
  }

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
        onLogout={handleLogout}
        restaurantName={restaurantName}
        isOpen={restaurantIsOpen}
        onToggleAvailability={handleToggleAvailability}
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
            onClick={() => void loadRestaurantOrders()}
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
                    onStatusChange={handleStatusChange}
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

export default App
