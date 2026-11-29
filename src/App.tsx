import RiderDashboard from './components/RiderDashboard'
import CustomerDashboard from './components/CustomerDashboard'
import AdminDashboard from './components/AdminDashboard'
import AuthScreen from './components/auth/AuthScreen'
import RestaurantDashboard from './components/restaurant/RestaurantDashboard'
import AppStatusScreen from './components/AppStatusScreen'

import { useAuth } from './hooks/useAuth'
import { useUserAccess } from './hooks/useUserAccess'
import { useRestaurantOrders } from './hooks/useRestaurantOrders'
import { useRestaurantAvailability } from './hooks/useRestaurantAvailability'

function App() {
  const {
    session,
    email,
    setEmail,
    password,
    setPassword,
    authMode,
    setAuthMode,
    authLoading,
    confirmationSent,
    setConfirmationSent,
    passwordResetSent,
    setPasswordResetSent,
    passwordResetComplete,
    setPasswordResetComplete,
    passwordConfirmation,
    setPasswordConfirmation,
    accessError,
    setAccessError,
    handleLogin,
    handleSignup,
    handleForgotPassword,
    handlePasswordUpdate,
    handleLogout: signOut,
  } = useAuth()

  const authenticatedUserId = session?.user.id

  const {
    profileLoading,
    userRole,
    isAdmin,
    riderAuthorized,
    restaurantId,
    restaurantName,
    restaurantIsOpen,
    setRestaurantIsOpen,
    availabilityError,
    setAvailabilityError,
    resetUserAccess,
  } = useUserAccess({
    userId: authenticatedUserId,
    setAccessError,
  })

  const {
    restaurantOrders,
    ordersLoading,
    orderError,
    updatingOrderId,
    loadRestaurantOrders,
    handleStatusChange,
    setRestaurantOrders,
    setOrderError,
    setUpdatingOrderId,
  } = useRestaurantOrders({
    restaurantId,
  })

  const {
    isUpdatingAvailability,
    handleToggleAvailability,
    resetAvailabilityState,
  } = useRestaurantAvailability({
    restaurantId,
    userId: authenticatedUserId,
    restaurantIsOpen,
    setRestaurantIsOpen,
    setAvailabilityError,
  })

  // Sign out and reset application-specific state.
  async function handleLogout() {
    const signedOut = await signOut()

    if (!signedOut) return

    resetUserAccess()
    resetAvailabilityState()
    setRestaurantOrders([])
    setOrderError('')
    setUpdatingOrderId(null)
  }

  // Authentication and password-recovery screens.
  if (!session || authMode === 'reset-password') {
    const handleAuthSubmit =
      authMode === 'login'
        ? handleLogin
        : authMode === 'signup'
          ? handleSignup
          : authMode === 'forgot-password'
            ? handleForgotPassword
            : handlePasswordUpdate

    return (
      <AuthScreen
        authMode={authMode}
        email={email}
        password={password}
        passwordConfirmation={passwordConfirmation}
        authLoading={authLoading}
        accessError={accessError}
        confirmationSent={confirmationSent}
        passwordResetSent={passwordResetSent}
        passwordResetComplete={passwordResetComplete}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onPasswordConfirmationChange={setPasswordConfirmation}
        onSubmit={handleAuthSubmit}
        onForgotPassword={() => {
          setAuthMode('forgot-password')
          setAccessError('')
          setPasswordResetSent(false)
          setPasswordResetComplete(false)
          setPassword('')
        }}
        onToggleAuthMode={() => {
          setAuthMode(authMode === 'login' ? 'signup' : 'login')
          setEmail('')
          setPassword('')
          setPasswordConfirmation('')
          setConfirmationSent(false)
          setPasswordResetComplete(false)
          setAccessError('')
        }}
        onBackToLogin={() => {
          setAuthMode('login')
          setEmail('')
          setPassword('')
          setPasswordConfirmation('')
          setPasswordResetSent(false)
          setAccessError('')
        }}
      />
    )
  }

  // Wait for role and ownership verification.
  if (profileLoading) {
    return (
      <AppStatusScreen
        status="loading"
        message="Verifying your account permissions..."
      />
    )
  }

  // Authorization errors.
  if (accessError) {
    return (
      <AppStatusScreen
        status="error"
        message={accessError}
        onLogout={() => void handleLogout()}
      />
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
      <AppStatusScreen
        status="denied"
        message="Your account is not authorized for this dashboard."
        onLogout={() => void handleLogout()}
      />
    )
  }

  return (
    <RestaurantDashboard
      restaurantId={restaurantId}
      restaurantName={restaurantName}
      restaurantIsOpen={restaurantIsOpen}
      isUpdatingAvailability={isUpdatingAvailability}
      availabilityError={availabilityError}
      restaurantOrders={restaurantOrders}
      ordersLoading={ordersLoading}
      orderError={orderError}
      updatingOrderId={updatingOrderId}
      onLogout={handleLogout}
      onToggleAvailability={handleToggleAvailability}
      onRefreshOrders={() => {
        void loadRestaurantOrders()
      }}
      onStatusChange={handleStatusChange}
    />
  )
}

export default App
