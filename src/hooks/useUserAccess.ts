
import { useCallback, useEffect, useState } from 'react'

import { supabase } from '../lib/supabase'

interface UseUserAccessOptions {
  userId: string | undefined
  setAccessError: (message: string) => void
}

export function useUserAccess({
  userId,
  setAccessError,
}: UseUserAccessOptions) {
  const [profileLoading, setProfileLoading] = useState(false)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [riderAuthorized, setRiderAuthorized] = useState(false)

  const [restaurantId, setRestaurantId] = useState<string | null>(null)
  const [restaurantName, setRestaurantName] = useState('')
  const [restaurantIsOpen, setRestaurantIsOpen] = useState(false)
  const [availabilityError, setAvailabilityError] = useState('')

  useEffect(() => {
    if (!userId) return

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
          .eq('id', userId)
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
            .eq('id', userId)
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
              .eq('owner_id', userId)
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
  }, [userId, setAccessError])

  const resetUserAccess = useCallback(() => {
    setProfileLoading(false)
    setUserRole(null)
    setIsAdmin(false)
    setRiderAuthorized(false)
    setRestaurantId(null)
    setRestaurantName('')
    setRestaurantIsOpen(false)
    setAvailabilityError('')
  }, [])

  return {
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
  }
}
