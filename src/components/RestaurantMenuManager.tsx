
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'

interface RestaurantMenuItem {
  id: string
  restaurant_id: string
  name: string
  price_cents: number
  is_available: boolean
  created_at: string
}

interface RestaurantMenuManagerProps {
  restaurantId: string
}

export default function RestaurantMenuManager({
  restaurantId,
}: RestaurantMenuManagerProps) {
  const [items, setItems] = useState<RestaurantMenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)

  const loadMenuItems = useCallback(async () => {
    setLoading(true)
    setError('')

    const { data, error: fetchError } = await supabase
      .from('menu_items')
      .select(
        'id, restaurant_id, name, price_cents, is_available, created_at',
      )
      .eq('restaurant_id', restaurantId)
      .order('name')

    if (fetchError) {
      setError(fetchError.message)
      setItems([])
    } else {
      setItems((data ?? []) as RestaurantMenuItem[])
    }

    setLoading(false)
  }, [restaurantId])

  useEffect(() => {
    let isActive = true

    const fetchInitialMenu = async () => {
      const { data, error: fetchError } = await supabase
        .from('menu_items')
        .select(
          'id, restaurant_id, name, price_cents, is_available, created_at',
        )
        .eq('restaurant_id', restaurantId)
        .order('name')

      if (!isActive) return

      if (fetchError) {
        setError(fetchError.message)
        setItems([])
      } else {
        setItems((data ?? []) as RestaurantMenuItem[])
      }

      setLoading(false)
    }

    void fetchInitialMenu()

    return () => {
      isActive = false
    }
  }, [restaurantId])

  const resetForm = () => {
    setName('')
    setPrice('')
    setEditingId(null)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    const trimmedName = name.trim()
    const numericPrice = Number(price)

    if (!trimmedName) {
      setError('Please enter a menu item name.')
      return
    }

    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setError('Please enter a valid price greater than zero.')
      return
    }

    const priceInPaise = Math.round(numericPrice * 100)

    if (!Number.isSafeInteger(priceInPaise) || priceInPaise <= 0) {
      setError('Please enter a valid price.')
      return
    }

    setSaving(true)

    try {
      if (editingId) {
        const { error: updateError } = await supabase
          .from('menu_items')
          .update({
            name: trimmedName,
            price_cents: priceInPaise,
          })
          .eq('id', editingId)
          .eq('restaurant_id', restaurantId)

        if (updateError) {
          setError(updateError.message)
        } else {
          setSuccess('Menu item updated successfully.')
          resetForm()
          await loadMenuItems()
        }
      } else {
        const { error: insertError } = await supabase
          .from('menu_items')
          .insert({
            restaurant_id: restaurantId,
            name: trimmedName,
            price_cents: priceInPaise,
            is_available: true,
          })

        if (insertError) {
          setError(insertError.message)
        } else {
          setSuccess('Menu item added successfully.')
          resetForm()
          await loadMenuItems()
        }
      }
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = (item: RestaurantMenuItem) => {
    setEditingId(item.id)
    setName(item.name)
    setPrice((item.price_cents / 100).toFixed(2))
    setError('')
    setSuccess('')
  }

  const handleToggleAvailability = async (
    item: RestaurantMenuItem,
  ) => {
    setError('')
    setSuccess('')
    setSaving(true)

    try {
      const { error: updateError } = await supabase
        .from('menu_items')
        .update({ is_available: !item.is_available })
        .eq('id', item.id)
        .eq('restaurant_id', restaurantId)

      if (updateError) {
        setError(updateError.message)
      } else {
        setSuccess(
          `${item.name} is now ${
            item.is_available ? 'unavailable' : 'available'
          }.`,
        )
        await loadMenuItems()
      }
    } catch {
      setError('Unable to update availability. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (item: RestaurantMenuItem) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${item.name}"?`,
    )

    if (!confirmed) return

    setError('')
    setSuccess('')
    setSaving(true)

    try {
      const { error: deleteError } = await supabase
        .from('menu_items')
        .delete()
        .eq('id', item.id)
        .eq('restaurant_id', restaurantId)

      if (deleteError) {
        setError(deleteError.message)
      } else {
        setSuccess('Menu item deleted successfully.')

        if (editingId === item.id) {
          resetForm()
        }

        await loadMenuItems()
      }
    } catch {
      setError('Unable to delete the menu item. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="menu-manager">
      <div className="menu-manager-heading">
        <div>
          <span className="menu-section-eyebrow">YOUR RESTAURANT</span>
          <h2>Menu Management</h2>
          <p>
            Add, update, and manage the availability of your menu items.
          </p>
        </div>

        <span className="menu-item-count">
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      <form className="menu-form" onSubmit={handleSubmit}>
        <div className="menu-form-heading">
          <div className="menu-form-icon" aria-hidden="true">
            +
          </div>
          <div>
            <h3>{editingId ? 'Edit Menu Item' : 'Add New Menu Item'}</h3>
            <p>
              {editingId
                ? 'Update the details of this menu item.'
                : 'Add a new dish to your restaurant menu.'}
            </p>
          </div>
        </div>

        <div className="menu-form-fields">
          <div className="form-group">
            <label htmlFor="menu-item-name">Item Name</label>
            <input
              id="menu-item-name"
              type="text"
              placeholder="e.g. Paneer Butter Masala"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="menu-item-price">Price (₹)</label>
            <input
              id="menu-item-price"
              type="number"
              placeholder="e.g. 149"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              min="0.01"
              step="0.01"
              required
            />
          </div>

          <div className="menu-form-actions">
            <button
              type="submit"
              className="primary-button"
              disabled={saving}
            >
              {saving
                ? 'Saving...'
                : editingId
                  ? 'Update Item'
                  : 'Add Item'}
            </button>

            {editingId && (
              <button
                type="button"
                className="secondary-button"
                onClick={resetForm}
                disabled={saving}
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </form>

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      {success && (
        <p className="menu-success" role="status">
          {success}
        </p>
      )}

      <div className="menu-items-list">
        <div className="menu-items-heading">
          <div>
            <h3>Your Menu Items</h3>
            <p>Manage the dishes currently listed by your restaurant.</p>
          </div>
        </div>

        {loading ? (
          <div className="menu-loading-state">
            <span className="menu-loading-spinner" />
            <p>Loading menu items...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <div className="menu-empty-icon" aria-hidden="true">
              🍽️
            </div>
            <h3>No menu items yet</h3>
            <p>Add your first menu item using the form above.</p>
          </div>
        ) : (
          <div className="menu-items-grid">
            {items.map((item) => (
              <article className="menu-item-card" key={item.id}>
                <div className="menu-item-details">
                  <div className="menu-item-title-row">
                    <h4>{item.name}</h4>

                    <span
                      className={
                        item.is_available
                          ? 'menu-availability available'
                          : 'menu-availability unavailable'
                      }
                    >
                      <span className="menu-availability-dot" />
                      {item.is_available ? 'Available' : 'Unavailable'}
                    </span>
                  </div>

                  <strong>
                    ₹{(item.price_cents / 100).toFixed(2)}
                  </strong>
                </div>

                <div className="menu-item-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => handleEdit(item)}
                    disabled={saving}
                  >
                    Edit
                  </button>

                  <button
                    type="button"
                    className="availability-button"
                    onClick={() => handleToggleAvailability(item)}
                    disabled={saving}
                  >
                    {item.is_available ? 'Disable' : 'Enable'}
                  </button>

                  <button
                    type="button"
                    className="delete-button"
                    onClick={() => handleDelete(item)}
                    disabled={saving}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
