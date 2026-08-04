import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface RestaurantState {
  activeRestaurantId: string | null
  setActiveRestaurant: (id: string) => void
}

export const useRestaurantStore = create<RestaurantState>()(
  persist(
    (set) => ({
      activeRestaurantId: null,
      setActiveRestaurant: (id) => set({ activeRestaurantId: id }),
    }),
    { name: 'tips-active-restaurant' },
  ),
)
