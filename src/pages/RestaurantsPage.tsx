import { useState } from 'react'
import { Plus, Pencil, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { IconButton } from '@/components/ui/IconButton'
import {
  useRestaurants,
  useCreateRestaurant,
  useUpdateRestaurant,
} from '@/services/restaurants'
import { useRestaurantStore } from '@/stores/restaurantStore'
import { useToast } from '@/hooks/useToast'
import { formatDate } from '@/lib/format'
import type { Restaurant } from '@/types/database'

export default function RestaurantsPage() {
  const toast = useToast()
  const { data: restaurants = [], isLoading } = useRestaurants()
  const createRestaurant = useCreateRestaurant()
  const updateRestaurant = useUpdateRestaurant()

  const activeRestaurantId = useRestaurantStore((s) => s.activeRestaurantId)
  const setActiveRestaurant = useRestaurantStore((s) => s.setActiveRestaurant)

  const [newName, setNewName] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    try {
      const created = await createRestaurant.mutateAsync({ name })
      toast.success(`${created.name} created`)
      setNewName('')
      setActiveRestaurant(created.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create restaurant')
    }
  }

  function startEdit(restaurant: Restaurant) {
    setEditId(restaurant.id)
    setEditName(restaurant.name)
  }

  function cancelEdit() {
    setEditId(null)
    setEditName('')
  }

  async function saveEdit(id: string) {
    const name = editName.trim()
    if (!name) return
    try {
      await updateRestaurant.mutateAsync({ id, name })
      toast.success('Restaurant renamed')
      cancelEdit()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to rename restaurant')
    }
  }

  return (
    <PageLayout>
      <PageHeader
        title="Restaurants"
        description="Each restaurant keeps its own employees, areas, pay periods, and rates. Use the sidebar switcher to choose which one you're working in."
      />

      <form onSubmit={handleCreate} className="card-surface flex flex-wrap items-end gap-3 p-4">
        <div className="flex min-w-[16rem] flex-1 flex-col gap-1.5">
          <label htmlFor="new-restaurant" className="field-label">
            New restaurant
          </label>
          <Input
            id="new-restaurant"
            placeholder="e.g. Harbourside Bistro"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={createRestaurant.isPending || !newName.trim()}>
          <Plus className="size-4" />
          {createRestaurant.isPending ? 'Adding…' : 'Add Restaurant'}
        </Button>
      </form>

      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <DataTable aria-label="Restaurants">
          <thead>
            <tr>
              <th>Name</th>
              <th>Created</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {restaurants.map((restaurant) => {
              const isActive = restaurant.id === activeRestaurantId
              const isEditing = editId === restaurant.id
              return (
                <tr key={restaurant.id}>
                  <td className="font-medium">
                    {isEditing ? (
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="max-w-xs py-1.5"
                        aria-label={`Rename ${restaurant.name}`}
                        autoFocus
                      />
                    ) : (
                      <span className="flex items-center gap-2">
                        {restaurant.name}
                        {isActive && <Badge variant="success">Active</Badge>}
                      </span>
                    )}
                  </td>
                  <td className="text-muted-foreground">{formatDate(restaurant.created_at)}</td>
                  <td>
                    <div className="flex items-center justify-end gap-1">
                      {isEditing ? (
                        <>
                          <IconButton
                            aria-label="Save name"
                            onClick={() => saveEdit(restaurant.id)}
                            disabled={updateRestaurant.isPending || !editName.trim()}
                          >
                            <Check className="size-4" />
                          </IconButton>
                          <IconButton aria-label="Cancel" onClick={cancelEdit}>
                            <X className="size-4" />
                          </IconButton>
                        </>
                      ) : (
                        <>
                          {!isActive && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setActiveRestaurant(restaurant.id)}
                            >
                              Switch
                            </Button>
                          )}
                          <IconButton
                            aria-label={`Rename ${restaurant.name}`}
                            onClick={() => startEdit(restaurant)}
                          >
                            <Pencil className="size-4" />
                          </IconButton>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </DataTable>
      )}
    </PageLayout>
  )
}
