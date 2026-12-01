
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'

import { supabase } from '../lib/supabase'

interface CustomerDashboardProps {
  customerId: string
  onLogout: () => Promise<void>
}

interface Restaurant {
  id: string
  name: string
  address: string
  is_open: boolean
}

interface MenuItem {
  id: string
  restaurant_id: string
  name: string
  price_cents: number
  is_available: boolean
}

interface CartItem {
  menuItem: MenuItem
  quantity: number
}

interface CustomerOrderItem {
  id: string
  item_name: string
  unit_price_cents: number
  quantity: number
}

interface CustomerOrder {
  id: string
  status: string
  total_cents: number
  created_at: string
  restaurants: { name: string } | null
  order_items: CustomerOrderItem[]
}

type ApplicationType = 'restaurant' | 'rider'
type ApplicationStatus = 'pending' | 'approved' | 'rejected'
type AddressLabel = 'Home' | 'Office' | 'Other'

interface OnboardingApplication {
  id: string
  application_type: ApplicationType
  status: ApplicationStatus
  created_at: string
  reviewed_at: string | null
}

interface CustomerAddress {
  id: string
  customer_id: string
  label: AddressLabel
  recipient_name: string
  recipient_phone: string
  address_line: string
  city: string
  postal_code: string
  delivery_instructions: string | null
  is_default: boolean
  created_at: string
  updated_at: string
}

interface AddressForm {
  label: AddressLabel
  recipient_name: string
  recipient_phone: string
  address_line: string
  city: string
  postal_code: string
  delivery_instructions: string
}

const emptyAddressForm: AddressForm = {
  label: 'Home',
  recipient_name: '',
  recipient_phone: '',
  address_line: '',
  city: '',
  postal_code: '',
  delivery_instructions: '',
}

const styles: Record<string, CSSProperties> = {
  page: {
    minHeight: '100vh',
    background: '#f5f7f8',
    color: '#172b25',
  },
  header: {
    background: '#ffffff',
    padding: '18px 5%',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid #e5e9e7',
    gap: '16px',
  },
  content: {
    maxWidth: '1100px',
    margin: '0 auto',
    padding: '32px 20px',
  },
  heading: {
    marginBottom: '24px',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '16px',
  },
  card: {
    background: '#ffffff',
    border: '1px solid #e5e9e7',
    borderRadius: '12px',
    padding: '18px',
    boxShadow: '0 3px 12px rgba(0,0,0,0.035)',
  },
  button: {
    background: '#08765b',
    color: '#ffffff',
    border: 'none',
    borderRadius: '7px',
    padding: '10px 15px',
    cursor: 'pointer',
    fontWeight: 600,
  },
  secondaryButton: {
    background: '#e7f3ef',
    color: '#08765b',
    border: '1px solid #cce5dc',
    borderRadius: '7px',
    padding: '8px 12px',
    cursor: 'pointer',
    fontWeight: 600,
  },
  dangerButton: {
    background: '#fff0f0',
    color: '#b42318',
    border: '1px solid #f2caca',
    borderRadius: '7px',
    padding: '8px 12px',
    cursor: 'pointer',
    fontWeight: 600,
  },
  section: {
    marginTop: '36px',
  },
  muted: {
    color: '#687872',
    fontSize: '14px',
  },
  error: {
    background: '#feecec',
    color: '#b42318',
    padding: '12px',
    borderRadius: '8px',
    marginBottom: '18px',
  },
  success: {
    background: '#e4f7ed',
    color: '#087443',
    padding: '12px',
    borderRadius: '8px',
    marginBottom: '18px',
  },
  field: {
    display: 'grid',
    gap: '7px',
    marginBottom: '15px',
  },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '11px 12px',
    border: '1px solid #d5dfda',
    borderRadius: '7px',
    fontSize: '14px',
    color: '#172b25',
    background: '#ffffff',
  },
  status: {
    display: 'inline-block',
    padding: '5px 10px',
    borderRadius: '20px',
    fontSize: '12px',
    fontWeight: 700,
    textTransform: 'capitalize',
  },
}

function formatPrice(priceCents: number): string {
  return `₹${(priceCents / 100).toFixed(2)}`
}

function formatDate(date: string): string {
  return new Date(date).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function getStatusStyle(status: ApplicationStatus): CSSProperties {
  if (status === 'approved') {
    return { background: '#e4f7ed', color: '#087443' }
  }

  if (status === 'rejected') {
    return { background: '#feecec', color: '#b42318' }
  }

  return { background: '#fff4d6', color: '#8a5b00' }
}

function CustomerDashboard({
  customerId,
  onLogout,
}: CustomerDashboardProps) {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [selectedRestaurantId, setSelectedRestaurantId] = useState('')
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [cart, setCart] = useState<Record<string, CartItem>>({})
  const [orders, setOrders] = useState<CustomerOrder[]>([])

  const [loadingRestaurants, setLoadingRestaurants] = useState(true)
  const [loadingMenu, setLoadingMenu] = useState(false)
  const [loadingOrders, setLoadingOrders] = useState(false)
  const [placingOrder, setPlacingOrder] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [showApplicationModal, setShowApplicationModal] = useState(false)

  // Saved delivery addresses
  const [addresses, setAddresses] = useState<CustomerAddress[]>([])
  const [loadingAddresses, setLoadingAddresses] = useState(true)
  const [savingAddress, setSavingAddress] = useState(false)
  const [deletingAddressId, setDeletingAddressId] = useState('')
  const [settingDefaultId, setSettingDefaultId] = useState('')
  const [selectedAddressId, setSelectedAddressId] = useState('')
  const [showAddressForm, setShowAddressForm] = useState(false)
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null)
  const [addressForm, setAddressForm] =
    useState<AddressForm>(emptyAddressForm)
  const [addressError, setAddressError] = useState('')
  const [addressSuccess, setAddressSuccess] = useState('')

  // Onboarding state
  const [application, setApplication] =
    useState<OnboardingApplication | null>(null)
  const [loadingApplication, setLoadingApplication] = useState(true)
  const [submittingApplication, setSubmittingApplication] = useState(false)
  const [applicationType, setApplicationType] =
    useState<ApplicationType>('restaurant')
  const [restaurantName, setRestaurantName] = useState('')
  const [restaurantAddress, setRestaurantAddress] = useState('')
  const [vehicleType, setVehicleType] = useState('')
  const [applicationError, setApplicationError] = useState('')
  const [applicationSuccess, setApplicationSuccess] = useState('')

  const selectedRestaurant = restaurants.find(
    (restaurant) => restaurant.id === selectedRestaurantId,
  )

  const selectedAddress = addresses.find(
    (address) => address.id === selectedAddressId,
  )

  const cartItems = useMemo(() => Object.values(cart), [cart])

  const cartTotal = useMemo(
    () =>
      cartItems.reduce(
        (total, item) =>
          total + item.menuItem.price_cents * item.quantity,
        0,
      ),
    [cartItems],
  )

  const cartQuantity = useMemo(
    () => cartItems.reduce((total, item) => total + item.quantity, 0),
    [cartItems],
  )

  const loadRestaurants = useCallback(async () => {
    setError('')
    setLoadingRestaurants(true)

    try {
      const { data, error: fetchError } = await supabase
        .from('restaurants')
        .select('id, name, address, is_open')
        .order('name')

      if (fetchError) throw fetchError

      const availableRestaurants = (data ?? []) as Restaurant[]
      setRestaurants(availableRestaurants)

      setSelectedRestaurantId((current) => {
        if (
          current &&
          availableRestaurants.some(
            (restaurant) => restaurant.id === current,
          )
        ) {
          return current
        }

        return availableRestaurants[0]?.id ?? ''
      })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load restaurants.',
      )
    } finally {
      setLoadingRestaurants(false)
    }
  }, [])

  const loadMenu = useCallback(async () => {
    if (!selectedRestaurantId) {
      setMenuItems([])
      return
    }

    setLoadingMenu(true)
    setError('')

    try {
      const { data, error: fetchError } = await supabase
        .from('menu_items')
        .select('id, restaurant_id, name, price_cents, is_available')
        .eq('restaurant_id', selectedRestaurantId)
        .eq('is_available', true)
        .order('name')

      if (fetchError) throw fetchError

      setMenuItems((data ?? []) as MenuItem[])
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load the menu.',
      )
    } finally {
      setLoadingMenu(false)
    }
  }, [selectedRestaurantId])

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true)

    try {
      const { data, error: fetchError } = await supabase
        .from('orders')
        .select(`
          id,
          status,
          total_cents,
          created_at,
          restaurants ( name ),
          order_items (
            id,
            item_name,
            unit_price_cents,
            quantity
          )
        `)
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false })

      if (fetchError) throw fetchError

      setOrders((data ?? []) as unknown as CustomerOrder[])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load your orders.',
      )
    } finally {
      setLoadingOrders(false)
    }
  }, [customerId])

  const loadAddresses = useCallback(async () => {
    setLoadingAddresses(true)
    setAddressError('')

    try {
      const { data, error: fetchError } = await supabase
        .from('customer_addresses')
        .select(`
          id,
          customer_id,
          label,
          recipient_name,
          recipient_phone,
          address_line,
          city,
          postal_code,
          delivery_instructions,
          is_default,
          created_at,
          updated_at
        `)
        .eq('customer_id', customerId)
        .order('created_at', { ascending: true })

      if (fetchError) throw fetchError

      const loadedAddresses = (data ?? []) as CustomerAddress[]
      setAddresses(loadedAddresses)

      setSelectedAddressId((current) => {
        if (
          current &&
          loadedAddresses.some((address) => address.id === current)
        ) {
          return current
        }

        return (
          loadedAddresses.find((address) => address.is_default)?.id ??
          loadedAddresses[0]?.id ??
          ''
        )
      })
    } catch (err) {
      setAddressError(
        err instanceof Error
          ? err.message
          : 'Unable to load your saved addresses.',
      )
    } finally {
      setLoadingAddresses(false)
    }
  }, [customerId])

  const loadApplication = useCallback(async () => {
    setLoadingApplication(true)
    setApplicationError('')

    try {
      const { data, error: fetchError } = await supabase
        .from('onboarding_applications')
        .select(
          'id, application_type, status, created_at, reviewed_at',
        )
        .eq('user_id', customerId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (fetchError) throw fetchError

      setApplication(data as OnboardingApplication | null)
    } catch (err) {
      setApplicationError(
        err instanceof Error
          ? err.message
          : 'Unable to load your application status.',
      )
    } finally {
      setLoadingApplication(false)
    }
  }, [customerId])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadRestaurants()
      void loadOrders()
      void loadAddresses()
      void loadApplication()
    }, 0)

    return () => window.clearTimeout(timer)
  }, [loadRestaurants, loadOrders, loadAddresses, loadApplication])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadMenu()
    }, 0)

    return () => window.clearTimeout(timer)
  }, [loadMenu])

  function addToCart(menuItem: MenuItem) {
    setError('')
    setSuccess('')

    setCart((current) => ({
      ...current,
      [menuItem.id]: {
        menuItem,
        quantity: (current[menuItem.id]?.quantity ?? 0) + 1,
      },
    }))
  }

  function updateQuantity(menuItemId: string, change: number) {
    setCart((current) => {
      const existing = current[menuItemId]

      if (!existing) return current

      const nextQuantity = existing.quantity + change
      const updated = { ...current }

      if (nextQuantity <= 0) {
        delete updated[menuItemId]
      } else {
        updated[menuItemId] = {
          ...existing,
          quantity: nextQuantity,
        }
      }

      return updated
    })
  }

  function startAddAddress() {
    setEditingAddressId(null)
    setAddressForm(emptyAddressForm)
    setAddressError('')
    setAddressSuccess('')
    setShowAddressForm(true)
  }

  function startEditAddress(address: CustomerAddress) {
    setEditingAddressId(address.id)
    setAddressForm({
      label: address.label,
      recipient_name: address.recipient_name,
      recipient_phone: address.recipient_phone,
      address_line: address.address_line,
      city: address.city,
      postal_code: address.postal_code,
      delivery_instructions: address.delivery_instructions ?? '',
    })
    setAddressError('')
    setAddressSuccess('')
    setShowAddressForm(true)
  }

  function updateAddressField<K extends keyof AddressForm>(
    field: K,
    value: AddressForm[K],
  ) {
    setAddressForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  async function handleAddressSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAddressError('')
    setAddressSuccess('')

    const payload = {
      label: addressForm.label,
      recipient_name: addressForm.recipient_name.trim(),
      recipient_phone: addressForm.recipient_phone.trim(),
      address_line: addressForm.address_line.trim(),
      city: addressForm.city.trim(),
      postal_code: addressForm.postal_code.trim(),
      delivery_instructions:
        addressForm.delivery_instructions.trim() || null,
    }

    if (
      !payload.recipient_name ||
      !payload.recipient_phone ||
      !payload.address_line ||
      !payload.city ||
      !payload.postal_code
    ) {
      setAddressError('Please complete all required address fields.')
      return
    }

    if (!/^[0-9+\-\s()]{7,20}$/.test(payload.recipient_phone)) {
      setAddressError('Please enter a valid contact phone number.')
      return
    }

    setSavingAddress(true)

    try {
      if (editingAddressId) {
        const { error: updateError } = await supabase
          .from('customer_addresses')
          .update(payload)
          .eq('id', editingAddressId)
          .eq('customer_id', customerId)

        if (updateError) throw updateError

        setSelectedAddressId(editingAddressId)
        setAddressSuccess('Address updated successfully.')
      } else {
        const { data, error: insertError } = await supabase
          .from('customer_addresses')
          .insert({
            customer_id: customerId,
            ...payload,
          })
          .select('id')
          .single()

        if (insertError) throw insertError

        if (data?.id) setSelectedAddressId(data.id)
        setAddressSuccess('Address saved successfully.')
      }

      setShowAddressForm(false)
      setEditingAddressId(null)
      setAddressForm(emptyAddressForm)
      await loadAddresses()
    } catch (err) {
      setAddressError(
        err instanceof Error
          ? err.message
          : 'Unable to save the address.',
      )
    } finally {
      setSavingAddress(false)
    }
  }

  async function handleSetDefaultAddress(addressId: string) {
    setAddressError('')
    setAddressSuccess('')
    setSettingDefaultId(addressId)

    try {
      const { error: rpcError } = await supabase.rpc(
        'set_default_customer_address',
        { p_address_id: addressId },
      )

      if (rpcError) throw rpcError

      setSelectedAddressId(addressId)
      await loadAddresses()
      setAddressSuccess('Default address updated.')
    } catch (err) {
      setAddressError(
        err instanceof Error
          ? err.message
          : 'Unable to update the default address.',
      )
    } finally {
      setSettingDefaultId('')
    }
  }

  async function handleDeleteAddress(addressId: string) {
    const address = addresses.find((item) => item.id === addressId)
    if (!address) return

    const confirmed = window.confirm(
      `Delete your ${address.label} address? This will not change delivery details on orders you have already placed.`,
    )

    if (!confirmed) return

    setAddressError('')
    setAddressSuccess('')
    setDeletingAddressId(addressId)

    try {
      const { error: rpcError } = await supabase.rpc(
        'delete_customer_address',
        { p_address_id: addressId },
      )

      if (rpcError) throw rpcError

      if (selectedAddressId === addressId) {
        setSelectedAddressId('')
      }

      await loadAddresses()
      setAddressSuccess('Address deleted successfully.')
    } catch (err) {
      setAddressError(
        err instanceof Error
          ? err.message
          : 'Unable to delete the address.',
      )
    } finally {
      setDeletingAddressId('')
    }
  }

  async function handlePlaceOrder() {
    if (!selectedRestaurantId || cartItems.length === 0) return

    if (!selectedAddressId || !selectedAddress) {
      setError('Please select or add a delivery address before checkout.')
      return
    }

    setPlacingOrder(true)
    setError('')
    setSuccess('')

    const items = cartItems
      .map(({ menuItem, quantity }) => ({
        menu_item_id: menuItem.id,
        quantity,
      }))
      .sort((a, b) => a.menu_item_id.localeCompare(b.menu_item_id))

    // The address ID is part of the checkout identity. Selecting a
    // different address creates a different checkout attempt.
    const checkoutSignature = JSON.stringify({
      restaurantId: selectedRestaurantId,
      items,
      addressId: selectedAddressId,
    })

    const storageKey =
      `yumingo:checkout:${customerId}:${checkoutSignature}`

    try {
      let idempotencyKey = sessionStorage.getItem(storageKey)

      if (!idempotencyKey) {
        idempotencyKey = crypto.randomUUID()
        sessionStorage.setItem(storageKey, idempotencyKey)
      }

      const { data, error: orderError } = await supabase.rpc(
        'place_order',
        {
          p_restaurant_id: selectedRestaurantId,
          p_items: items,
          p_idempotency_key: idempotencyKey,
          p_address_id: selectedAddressId,
        },
      )

      if (orderError) throw orderError

      if (!data) {
        throw new Error('The order was not created. Please try again.')
      }

      sessionStorage.removeItem(storageKey)

      setCart({})
      setSuccess(
        `Your order has been placed successfully! Order ID: ${data}`,
      )

      await loadOrders()
    } catch (err) {
      setError(
        err instanceof Error
          ? `Unable to place order: ${err.message}`
          : 'An unexpected error occurred while placing your order.',
      )
    } finally {
      setPlacingOrder(false)
    }
  }

  async function handleApplicationSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setApplicationError('')
    setApplicationSuccess('')

    if (application?.status === 'pending' || application?.status === 'approved') {
      setApplicationError(
        'You already have an active or approved application.',
      )
      return
    }

    if (applicationType === 'restaurant') {
      if (!restaurantName.trim() || !restaurantAddress.trim()) {
        setApplicationError('Please enter the restaurant name and address.')
        return
      }
    } else if (!vehicleType.trim()) {
      setApplicationError('Please enter your vehicle type.')
      return
    }

    setSubmittingApplication(true)

    try {
      const applicationPayload = {
        user_id: customerId,
        application_type: applicationType,
        restaurant_name:
          applicationType === 'restaurant' ? restaurantName.trim() : null,
        restaurant_address:
          applicationType === 'restaurant' ? restaurantAddress.trim() : null,
        vehicle_type:
          applicationType === 'rider' ? vehicleType.trim() : null,
      }

      const { error: insertError } = await supabase
        .from('onboarding_applications')
        .insert(applicationPayload)

      if (insertError) {
        if (
          insertError.code === '23505' ||
          insertError.message.toLowerCase().includes('idx_one_pending')
        ) {
          throw new Error(
            'You already have a pending application. Please refresh your application status.',
          )
        }

        if (
          insertError.message.toLowerCase().includes('verified') ||
          insertError.message.toLowerCase().includes('email')
        ) {
          throw new Error(
            'Please verify your email address before submitting an application.',
          )
        }

        throw insertError
      }

      setApplicationSuccess(
        'Your application has been submitted successfully. You can track its status below.',
      )
      setRestaurantName('')
      setRestaurantAddress('')
      setVehicleType('')

      await loadApplication()
    } catch (err) {
      setApplicationError(
        err instanceof Error
          ? err.message
          : 'Unable to submit your application. Please try again.',
      )
    } finally {
      setSubmittingApplication(false)
    }
  }

  async function handleSignOut() {
    setLoggingOut(true)

    try {
      await onLogout()
    } finally {
      setLoggingOut(false)
    }
  }

  const canSubmitApplication =
    !loadingApplication &&
    application?.status !== 'pending' &&
    application?.status !== 'approved'

  return (
    <div className="customer-dashboard" style={styles.page}>
      <header className="customer-header" style={styles.header}>
        <div className="customer-brand">
          <span className="customer-brand-mark">Y</span>
          <div>
            <h2>Yumingo</h2>
            <span>FOOD, MADE BETTER.</span>
          </div>
        </div>

        <div
          className="customer-header-actions"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            style={styles.button}
            onClick={() => {
              setApplicationError('')
              setApplicationSuccess('')
              setShowApplicationModal(true)
              void loadApplication()
            }}
          >
            Join Yumingo
          </button>

          <button
            type="button"
            style={styles.secondaryButton}
            onClick={() => void handleSignOut()}
            disabled={loggingOut}
          >
            {loggingOut ? 'Signing out...' : 'Sign Out'}
          </button>
        </div>
      </header>

      <main className="customer-main" style={styles.content}>
        <section className="customer-hero" style={styles.heading}>
          <div className="customer-hero-copy">
            <span className="customer-eyebrow">YOUR NEXT FAVOURITE MEAL</span>
            <h1>Discover restaurants</h1>
            <p style={styles.muted}>
              Browse menus, place orders, and track your deliveries.
            </p>
          </div>
          <div className="customer-hero-art" aria-hidden="true">
            <span className="hero-art-circle hero-art-circle-one" />
            <span className="hero-art-circle hero-art-circle-two" />
            <span className="hero-art-emoji">🍽️</span>
            <span className="hero-art-caption">Good food. Good mood.</span>
          </div>
        </section>

        {error && (
          <div style={styles.error} role="alert">
            {error}
          </div>
        )}

        {success && (
          <div style={styles.success} role="status">
            {success}
          </div>
        )}

        {/* Saved delivery addresses */}
        <section
          className="customer-section customer-addresses"
          style={styles.section}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ marginBottom: '5px' }}>Your Delivery Addresses</h2>
              <p style={styles.muted}>
                Save addresses for faster checkout. Your past orders keep their
                original delivery details.
              </p>
            </div>

            <button
              type="button"
              style={styles.button}
              onClick={startAddAddress}
              disabled={savingAddress}
            >
              + Add Address
            </button>
          </div>

          {addressError && (
            <div style={styles.error} role="alert">
              {addressError}
            </div>
          )}

          {addressSuccess && (
            <div style={styles.success} role="status">
              {addressSuccess}
            </div>
          )}

          {loadingAddresses ? (
            <p style={styles.muted}>Loading your saved addresses...</p>
          ) : addresses.length === 0 ? (
            <div style={styles.card}>
              <h3>No saved addresses yet</h3>
              <p style={styles.muted}>
                Add your first delivery address before placing an order.
              </p>
              <button
                type="button"
                style={styles.button}
                onClick={startAddAddress}
              >
                Add your first address
              </button>
            </div>
          ) : (
            <div style={styles.grid}>
              {addresses.map((address) => {
                const isSelected = address.id === selectedAddressId

                return (
                  <article
                    key={address.id}
                    style={{
                      ...styles.card,
                      border: isSelected
                        ? '2px solid #08765b'
                        : '1px solid #e5e9e7',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <strong>{address.label}</strong>
                      {address.is_default && (
                        <span
                          style={{
                            ...styles.status,
                            background: '#e4f7ed',
                            color: '#087443',
                          }}
                        >
                          Default
                        </span>
                      )}
                    </div>

                    <p style={{ marginBottom: '5px' }}>
                      {address.recipient_name}
                    </p>
                    <p style={styles.muted}>{address.recipient_phone}</p>
                    <p style={styles.muted}>{address.address_line}</p>
                    <p style={styles.muted}>
                      {address.city} — {address.postal_code}
                    </p>

                    {address.delivery_instructions && (
                      <p style={styles.muted}>
                        Instructions: {address.delivery_instructions}
                      </p>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        gap: '8px',
                        flexWrap: 'wrap',
                        marginTop: '14px',
                      }}
                    >
                      <button
                        type="button"
                        style={
                          isSelected
                            ? styles.button
                            : styles.secondaryButton
                        }
                        onClick={() => setSelectedAddressId(address.id)}
                      >
                        {isSelected ? 'Selected' : 'Deliver here'}
                      </button>

                      {!address.is_default && (
                        <button
                          type="button"
                          style={styles.secondaryButton}
                          onClick={() =>
                            void handleSetDefaultAddress(address.id)
                          }
                          disabled={settingDefaultId === address.id}
                        >
                          {settingDefaultId === address.id
                            ? 'Updating...'
                            : 'Set default'}
                        </button>
                      )}

                      <button
                        type="button"
                        style={styles.secondaryButton}
                        onClick={() => startEditAddress(address)}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        style={styles.dangerButton}
                        onClick={() => void handleDeleteAddress(address.id)}
                        disabled={deletingAddressId === address.id}
                      >
                        {deletingAddressId === address.id
                          ? 'Deleting...'
                          : 'Delete'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {showAddressForm && (
            <div
              style={{
                ...styles.card,
                marginTop: '18px',
                maxWidth: '680px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <h3>
                  {editingAddressId ? 'Edit address' : 'Add a delivery address'}
                </h3>
                <button
                  type="button"
                  style={styles.secondaryButton}
                  onClick={() => {
                    setShowAddressForm(false)
                    setEditingAddressId(null)
                    setAddressError('')
                  }}
                  disabled={savingAddress}
                >
                  Cancel
                </button>
              </div>

              <form onSubmit={(event) => void handleAddressSubmit(event)}>
                <div style={styles.field}>
                  <label htmlFor="address-label">Address label</label>
                  <select
                    id="address-label"
                    style={styles.input}
                    value={addressForm.label}
                    onChange={(event) =>
                      updateAddressField(
                        'label',
                        event.target.value as AddressLabel,
                      )
                    }
                    disabled={savingAddress}
                  >
                    <option value="Home">Home</option>
                    <option value="Office">Office</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div style={styles.field}>
                  <label htmlFor="address-recipient">Recipient name</label>
                  <input
                    id="address-recipient"
                    style={styles.input}
                    value={addressForm.recipient_name}
                    onChange={(event) =>
                      updateAddressField('recipient_name', event.target.value)
                    }
                    placeholder="Name of the person receiving the order"
                    maxLength={150}
                    required
                    disabled={savingAddress}
                  />
                </div>

                <div style={styles.field}>
                  <label htmlFor="address-phone">Contact phone number</label>
                  <input
                    id="address-phone"
                    style={styles.input}
                    type="tel"
                    value={addressForm.recipient_phone}
                    onChange={(event) =>
                      updateAddressField('recipient_phone', event.target.value)
                    }
                    placeholder="Enter contact number"
                    maxLength={20}
                    required
                    disabled={savingAddress}
                  />
                </div>

                <div style={styles.field}>
                  <label htmlFor="address-line">Complete address</label>
                  <textarea
                    id="address-line"
                    style={{
                      ...styles.input,
                      minHeight: '85px',
                      resize: 'vertical',
                    }}
                    value={addressForm.address_line}
                    onChange={(event) =>
                      updateAddressField('address_line', event.target.value)
                    }
                    placeholder="House/flat number, street, area, landmark"
                    maxLength={500}
                    required
                    disabled={savingAddress}
                  />
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: '12px',
                  }}
                >
                  <div style={styles.field}>
                    <label htmlFor="address-city">City</label>
                    <input
                      id="address-city"
                      style={styles.input}
                      value={addressForm.city}
                      onChange={(event) =>
                        updateAddressField('city', event.target.value)
                      }
                      maxLength={100}
                      required
                      disabled={savingAddress}
                    />
                  </div>

                  <div style={styles.field}>
                    <label htmlFor="address-postal">Postal code</label>
                    <input
                      id="address-postal"
                      style={styles.input}
                      value={addressForm.postal_code}
                      onChange={(event) =>
                        updateAddressField('postal_code', event.target.value)
                      }
                      maxLength={20}
                      required
                      disabled={savingAddress}
                    />
                  </div>
                </div>

                <div style={styles.field}>
                  <label htmlFor="address-instructions">
                    Delivery instructions (optional)
                  </label>
                  <textarea
                    id="address-instructions"
                    style={{
                      ...styles.input,
                      minHeight: '70px',
                      resize: 'vertical',
                    }}
                    value={addressForm.delivery_instructions}
                    onChange={(event) =>
                      updateAddressField(
                        'delivery_instructions',
                        event.target.value,
                      )
                    }
                    placeholder="Landmark, gate number, preferred instructions..."
                    maxLength={500}
                    disabled={savingAddress}
                  />
                </div>

                <button
                  type="submit"
                  style={{
                    ...styles.button,
                    opacity: savingAddress ? 0.6 : 1,
                  }}
                  disabled={savingAddress}
                >
                  {savingAddress
                    ? 'Saving address...'
                    : editingAddressId
                      ? 'Save changes'
                      : 'Save address'}
                </button>
              </form>
            </div>
          )}
        </section>

        {/* Join Yumingo application modal */}
        {showApplicationModal && (
          <div
            className="customer-modal-overlay"
            onClick={() => {
              if (!submittingApplication) setShowApplicationModal(false)
            }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1000,
              background: 'rgba(15, 23, 42, 0.55)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              padding: '20px',
              overflowY: 'auto',
            }}
          >
            <section
              className="customer-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="join-yumingo-title"
              onClick={(event) => event.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '700px',
                maxHeight: '90vh',
                overflowY: 'auto',
                background: '#ffffff',
                borderRadius: '16px',
                padding: '24px',
                boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
              }}
            >
              <div
                className="customer-modal-heading"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '16px',
                  marginBottom: '18px',
                }}
              >
                <h2 id="join-yumingo-title" style={{ margin: 0 }}>
                  Join Yumingo
                </h2>
                <button
                  type="button"
                  aria-label="Close Join Yumingo application"
                  onClick={() => setShowApplicationModal(false)}
                  disabled={submittingApplication}
                  style={{
                    border: 'none',
                    background: '#e7f3ef',
                    color: '#08765b',
                    borderRadius: '8px',
                    width: '36px',
                    height: '36px',
                    fontSize: '22px',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  ×
                </button>
              </div>

              <h3 style={{ marginTop: 0 }}>Become a Yumingo partner</h3>
              <p style={styles.muted}>
                Apply to register your restaurant or become a delivery rider.
                Applications are reviewed by the Yumingo administration team.
              </p>

              {applicationError && (
                <div style={styles.error} role="alert">
                  {applicationError}
                </div>
              )}

              {applicationSuccess && (
                <div style={styles.success} role="status">
                  {applicationSuccess}
                </div>
              )}

              {loadingApplication ? (
                <div style={styles.card}>
                  <p style={styles.muted}>
                    Loading your application status...
                  </p>
                </div>
              ) : (
                <>
                  {application && (
                    <div style={{ ...styles.card, marginBottom: '16px' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '12px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <strong>
                          {application.application_type === 'restaurant'
                            ? 'Restaurant Owner Application'
                            : 'Delivery Rider Application'}
                        </strong>

                        <span
                          style={{
                            ...styles.status,
                            ...getStatusStyle(application.status),
                          }}
                        >
                          {application.status}
                        </span>
                      </div>

                      <p style={styles.muted}>
                        Submitted: {formatDate(application.created_at)}
                      </p>

                      {application.reviewed_at && (
                        <p style={styles.muted}>
                          Reviewed: {formatDate(application.reviewed_at)}
                        </p>
                      )}

                      {application.status === 'pending' && (
                        <p style={styles.muted}>
                          Your application is awaiting review. You can
                          continue using your customer account while it is
                          being reviewed.
                        </p>
                      )}

                      {application.status === 'approved' && (
                        <p style={styles.muted}>
                          Your application has been approved. Sign out and
                          sign back in if your account dashboard has not
                          updated yet.
                        </p>
                      )}

                      {application.status === 'rejected' && (
                        <p style={styles.muted}>
                          Your previous application was rejected. You may
                          submit a new application below.
                        </p>
                      )}
                    </div>
                  )}

                  {canSubmitApplication ? (
                    <form
                      style={styles.card}
                      onSubmit={(event) =>
                        void handleApplicationSubmit(event)
                      }
                    >
                      <h3 style={{ marginTop: 0 }}>New application</h3>

                      <div style={styles.field}>
                        <label htmlFor="application-type">
                          I want to join as
                        </label>
                        <select
                          id="application-type"
                          value={applicationType}
                          onChange={(event) =>
                            setApplicationType(
                              event.target.value as ApplicationType,
                            )
                          }
                          style={styles.input}
                          disabled={submittingApplication}
                        >
                          <option value="restaurant">Restaurant Owner</option>
                          <option value="rider">Delivery Rider</option>
                        </select>
                      </div>

                      {applicationType === 'restaurant' ? (
                        <>
                          <div style={styles.field}>
                            <label htmlFor="restaurant-name">
                              Restaurant name
                            </label>
                            <input
                              id="restaurant-name"
                              type="text"
                              value={restaurantName}
                              onChange={(event) =>
                                setRestaurantName(event.target.value)
                              }
                              placeholder="Enter your restaurant name"
                              style={styles.input}
                              maxLength={150}
                              required
                              disabled={submittingApplication}
                            />
                          </div>

                          <div style={styles.field}>
                            <label htmlFor="restaurant-address">
                              Restaurant address
                            </label>
                            <textarea
                              id="restaurant-address"
                              value={restaurantAddress}
                              onChange={(event) =>
                                setRestaurantAddress(event.target.value)
                              }
                              placeholder="Enter the complete restaurant address"
                              style={{
                                ...styles.input,
                                minHeight: '90px',
                                resize: 'vertical',
                              }}
                              maxLength={500}
                              required
                              disabled={submittingApplication}
                            />
                          </div>
                        </>
                      ) : (
                        <div style={styles.field}>
                          <label htmlFor="vehicle-type">Vehicle type</label>
                          <select
                            id="vehicle-type"
                            value={vehicleType}
                            onChange={(event) =>
                              setVehicleType(event.target.value)
                            }
                            style={styles.input}
                            required
                            disabled={submittingApplication}
                          >
                            <option value="">Select your vehicle</option>
                            <option value="Bicycle">Bicycle</option>
                            <option value="Motorcycle">Motorcycle</option>
                            <option value="Scooter">Scooter</option>
                            <option value="Electric Vehicle">
                              Electric Vehicle
                            </option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                      )}

                      <p style={styles.muted}>
                        Your application will be reviewed by an administrator.
                        Your account permissions will only change after
                        approval.
                      </p>

                      <button
                        type="submit"
                        style={{
                          ...styles.button,
                          opacity: submittingApplication ? 0.6 : 1,
                        }}
                        disabled={submittingApplication}
                      >
                        {submittingApplication
                          ? 'Submitting application...'
                          : 'Submit application'}
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      style={styles.secondaryButton}
                      onClick={() => void loadApplication()}
                      disabled={loadingApplication}
                    >
                      Refresh application status
                    </button>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {/* Restaurants */}
        <section
          className="customer-section customer-restaurants"
          style={styles.section}
        >
          <h2>Restaurants</h2>

          {loadingRestaurants ? (
            <p>Loading restaurants...</p>
          ) : restaurants.length === 0 ? (
            <div style={styles.card}>
              <p>No restaurants are available yet. Please check back later.</p>
              <button
                type="button"
                style={styles.secondaryButton}
                onClick={() => void loadRestaurants()}
              >
                Try again
              </button>
            </div>
          ) : (
            <div style={styles.grid}>
              {restaurants.map((restaurant) => {
                const isSelected =
                  restaurant.id === selectedRestaurantId

                return (
                  <article
                    className="customer-card"
                    key={restaurant.id}
                    style={{
                      ...styles.card,
                      border: isSelected
                        ? '2px solid #08765b'
                        : '1px solid #e5e9e7',
                    }}
                  >
                    <h3>{restaurant.name}</h3>
                    <p style={styles.muted}>{restaurant.address}</p>

                    <button
                      type="button"
                      style={
                        isSelected
                          ? styles.button
                          : styles.secondaryButton
                      }
                      onClick={() => {
                        setSelectedRestaurantId(restaurant.id)
                        setCart({})
                        setSuccess('')
                        setError('')
                      }}
                    >
                      {isSelected ? 'Selected' : 'View Menu'}
                    </button>
                  </article>
                )
              })}
            </div>
          )}
        </section>

        {/* Menu */}
        {selectedRestaurant && (
          <section
            className="customer-section customer-menu"
            style={styles.section}
          >
            <h2>Menu — {selectedRestaurant.name}</h2>

            {loadingMenu ? (
              <p>Loading menu...</p>
            ) : menuItems.length === 0 ? (
              <div style={styles.card}>
                <p>No available menu items at this restaurant.</p>
              </div>
            ) : (
              <div style={styles.grid}>
                {menuItems.map((item) => (
                  <article
                    className="customer-card"
                    key={item.id}
                    style={styles.card}
                  >
                    <h3>{item.name}</h3>
                    <p style={{ fontWeight: 700 }}>
                      {formatPrice(item.price_cents)}
                    </p>

                    <button
                      type="button"
                      style={styles.button}
                      onClick={() => addToCart(item)}
                    >
                      Add to Cart
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Cart and checkout */}
        <section
          className="customer-section customer-cart"
          style={styles.section}
        >
          <h2>Your Cart ({cartQuantity} items)</h2>

          {cartItems.length === 0 ? (
            <div style={styles.card}>
              <p style={styles.muted}>
                Your cart is empty. Add items from a menu.
              </p>
            </div>
          ) : (
            <div style={styles.card}>
              {cartItems.map(({ menuItem, quantity }) => (
                <div
                  key={menuItem.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 0',
                    borderBottom: '1px solid #edf0ef',
                  }}
                >
                  <div>
                    <strong>{menuItem.name}</strong>
                    <p style={styles.muted}>
                      {formatPrice(menuItem.price_cents)} each
                    </p>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                    }}
                  >
                    <button
                      type="button"
                      style={styles.secondaryButton}
                      onClick={() => updateQuantity(menuItem.id, -1)}
                      aria-label={`Remove one ${menuItem.name}`}
                    >
                      −
                    </button>

                    <strong>{quantity}</strong>

                    <button
                      type="button"
                      style={styles.secondaryButton}
                      onClick={() => updateQuantity(menuItem.id, 1)}
                      aria-label={`Add one ${menuItem.name}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: '18px',
                  fontSize: '18px',
                  fontWeight: 700,
                }}
              >
                <span>Total</span>
                <span>{formatPrice(cartTotal)}</span>
              </div>

              <div
                style={{
                  marginTop: '18px',
                  padding: '14px',
                  borderRadius: '8px',
                  background: '#f5f7f8',
                }}
              >
                <strong>Delivering to</strong>

                {selectedAddress ? (
                  <>
                    <p style={{ marginBottom: '4px' }}>
                      {selectedAddress.label} — {selectedAddress.recipient_name}
                    </p>
                    <p style={styles.muted}>
                      {selectedAddress.address_line}, {selectedAddress.city},{' '}
                      {selectedAddress.postal_code}
                    </p>
                    <button
                      type="button"
                      style={styles.secondaryButton}
                      onClick={() => {
                        document
                          .querySelector('.customer-addresses')
                          ?.scrollIntoView({ behavior: 'smooth' })
                      }}
                    >
                      Change address
                    </button>
                  </>
                ) : (
                  <>
                    <p style={styles.muted}>
                      Select a saved address or add a new one to continue.
                    </p>
                    <button
                      type="button"
                      style={styles.secondaryButton}
                      onClick={() => {
                        if (addresses.length === 0) {
                          startAddAddress()
                        } else {
                          document
                            .querySelector('.customer-addresses')
                            ?.scrollIntoView({ behavior: 'smooth' })
                        }
                      }}
                    >
                      {addresses.length === 0
                        ? 'Add delivery address'
                        : 'Select delivery address'}
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                style={{
                  ...styles.button,
                  width: '100%',
                  marginTop: '18px',
                  opacity: placingOrder ? 0.6 : 1,
                }}
                onClick={() => void handlePlaceOrder()}
                disabled={
                  placingOrder ||
                  cartItems.length === 0 ||
                  !selectedAddressId ||
                  loadingAddresses
                }
              >
                {placingOrder ? 'Placing Order...' : 'Place Order'}
              </button>
            </div>
          )}
        </section>

        {/* Order history */}
        <section
          className="customer-section customer-orders"
          style={styles.section}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <h2>My Orders</h2>

            <button
              type="button"
              style={styles.secondaryButton}
              onClick={() => void loadOrders()}
              disabled={loadingOrders}
            >
              {loadingOrders ? 'Refreshing...' : 'Refresh Orders'}
            </button>
          </div>

          {loadingOrders ? (
            <p>Loading your orders...</p>
          ) : orders.length === 0 ? (
            <div style={styles.card}>
              <p style={styles.muted}>
                You haven't placed any orders yet.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '14px' }}>
              {orders.map((order) => (
                <article
                  className="customer-card"
                  key={order.id}
                  style={styles.card}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <strong>
                      {order.restaurants?.name ?? 'Restaurant'}
                    </strong>

                    <span
                      style={{
                        color: '#08765b',
                        fontWeight: 700,
                        textTransform: 'capitalize',
                      }}
                    >
                      {order.status.replaceAll('_', ' ')}
                    </span>
                  </div>

                  <p style={styles.muted}>
                    Order ID: {order.id.slice(0, 8)}
                  </p>

                  {order.order_items?.map((item) => (
                    <p key={item.id} style={styles.muted}>
                      {item.quantity} × {item.item_name} —{' '}
                      {formatPrice(
                        item.unit_price_cents * item.quantity,
                      )}
                    </p>
                  ))}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      marginTop: '12px',
                    }}
                  >
                    <strong>{formatPrice(order.total_cents)}</strong>
                    <span style={styles.muted}>
                      {formatDate(order.created_at)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer
        className="customer-footer"
        style={{
          textAlign: 'center',
          padding: '20px',
          color: '#687872',
          fontSize: '13px',
        }}
      >
        Yumingo Customer Application
      </footer>
    </div>
  )
}

export default CustomerDashboard
