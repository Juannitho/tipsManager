import { useEffect } from 'react'
import { Store } from 'lucide-react'
import { useRestaurants } from '@/services/restaurants'
import { useRestaurantStore } from '@/stores/restaurantStore'

export function RestaurantSwitcher() {
  const { data: restaurants = [], isLoading } = useRestaurants()
  const activeRestaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  const setActiveRestaurant = useRestaurantStore((s) => s.setActiveRestaurant)

  // Default to the first restaurant when none is selected or the stored one is gone.
  useEffect(() => {
    if (restaurants.length === 0) return
    const exists = restaurants.some((r) => r.id === activeRestaurantId)
    if (!activeRestaurantId || !exists) {
      setActiveRestaurant(restaurants[0].id)
    }
  }, [restaurants, activeRestaurantId, setActiveRestaurant])

  if (isLoading || restaurants.length === 0) return null

  return (
    <div className="mx-3 mb-4">
      <label
        htmlFor="restaurant-switcher"
        className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
      >
        <Store className="h-3 w-3" />
        Restaurant
      </label>
      <select
        id="restaurant-switcher"
        value={activeRestaurantId ?? ''}
        onChange={(e) => setActiveRestaurant(e.target.value)}
        className="field-select py-2 text-sm"
        aria-label="Active restaurant"
      >
        {restaurants.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </div>
  )
}
