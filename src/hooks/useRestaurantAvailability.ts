
import { useState } from 'react'
import { supabase } from '../lib/supabase'

interface UseRestaurantAvailabilityProps {
  restaurantId: string | null
  userId: string | undefined
  restaurantIsOpen: boolean
  setRestaurantIsOpen: (isOpen: boolean) => void
  setAvailabilityError: (error: string) => void
}

export function useRestaurantAvailability({
  restaurantId,
  userId,
  restaurantIsOpen,
  setRestaurantIsOpen,
  setAvailabilityError,
}: UseRestaurantAvailabilityProps) {
  const [isUpdatingAvailability, setIsUpdatingAvailability] =
    useState(false)

  async function handleToggleAvailability(): Promise<void> {
    if (!restaurantId || !userId || isUpdatingAvailability) {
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
        .eq('owner_id', userId)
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

  function resetAvailabilityState() {
    setIsUpdatingAvailability(false)
  }

  return {
    isUpdatingAvailability,
    handleToggleAvailability,
    resetAvailabilityState,
  }
}
