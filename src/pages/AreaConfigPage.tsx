import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Pencil, Trash2, Plus, X, Check } from 'lucide-react'

import { useAreas, useCreateArea, useUpdateArea, useDeleteArea } from '@/services/areas'
import { useEmployees } from '@/services/employees'
import { useToast } from '@/hooks/useToast'
import { PercentageBar } from '@/components/PercentageBar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { Input } from '@/components/ui/Input'
import { remainingAreaPercentage } from '@/lib/validators'
import type { Area } from '@/types/database'

// ── Zod schema ────────────────────────────────────────────────────────────────

const areaSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  percentage: z
    .number({ message: 'Must be a number' })
    .min(0.01, 'Must be greater than 0')
    .max(100, 'Cannot exceed 100'),
})

type AreaFormValues = z.infer<typeof areaSchema>

// ── Helpers ───────────────────────────────────────────────────────────────────

function isForeignKeyError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return msg.toLowerCase().includes('foreign key') || msg.toLowerCase().includes('violates')
}

// ── Add Area Form ─────────────────────────────────────────────────────────────

interface AddAreaFormProps {
  areas: Area[]
  onClose: () => void
}

function AddAreaForm({ areas, onClose }: AddAreaFormProps) {
  const toast = useToast()
  const createArea = useCreateArea()
  const remaining = remainingAreaPercentage(areas.map((a) => a.percentage))

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AreaFormValues>({
    resolver: zodResolver(areaSchema),
  })

  const onSubmit = (values: AreaFormValues) => {
    createArea.mutate(values, {
      onSuccess: () => {
        toast.success('Area created')
        onClose()
      },
      onError: (err) => {
        toast.error(err.message)
      },
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="card-surface p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">New Area</h3>
        <p className="text-xs text-muted-foreground">
          {remaining.toFixed(2)}% available to allocate
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        {/* Name */}
        <div className="flex-1">
          <Input
            {...register('name')}
            placeholder="Area name"
            className="py-1.5"
            aria-invalid={!!errors.name}
          />
          {errors.name && (
            <p className="mt-1 text-xs text-destructive">{errors.name.message}</p>
          )}
        </div>

        {/* Percentage */}
        <div className="w-32">
          <div className="relative">
            <Input
              {...register('percentage', { valueAsNumber: true })}
              type="number"
              step="0.01"
              placeholder="0"
              className="py-1.5 pr-7"
              aria-invalid={!!errors.percentage}
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
              %
            </span>
          </div>
          {errors.percentage && (
            <p className="mt-1 text-xs text-destructive">{errors.percentage.message}</p>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={createArea.isPending}>
            <Check className="size-3.5" />
            Add
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            <X className="size-3.5" />
            Cancel
          </Button>
        </div>
      </div>
    </form>
  )
}

// ── Inline Edit Row ───────────────────────────────────────────────────────────

interface EditRowProps {
  area: Area
  onClose: () => void
}

function EditRow({ area, onClose }: EditRowProps) {
  const toast = useToast()
  const updateArea = useUpdateArea()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AreaFormValues>({
    resolver: zodResolver(areaSchema),
    defaultValues: { name: area.name, percentage: area.percentage },
  })

  const onSubmit = (values: AreaFormValues) => {
    updateArea.mutate(
      { id: area.id, ...values },
      {
        onSuccess: () => {
          toast.success('Area updated')
          onClose()
        },
        onError: (err) => {
          toast.error(err.message)
        },
      },
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="contents">
      {/* Name cell */}
      <td className="py-2 pr-3 pl-4">
        <Input
          {...register('name')}
          className="py-1"
          aria-invalid={!!errors.name}
        />
        {errors.name && (
          <p className="mt-0.5 text-xs text-destructive">{errors.name.message}</p>
        )}
      </td>

      {/* Percentage cell */}
      <td className="py-2 pr-3">
        <div className="relative w-28">
          <Input
            {...register('percentage', { valueAsNumber: true })}
            type="number"
            step="0.01"
            className="py-1 pr-6"
            aria-invalid={!!errors.percentage}
          />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
            %
          </span>
        </div>
        {errors.percentage && (
          <p className="mt-0.5 text-xs text-destructive">{errors.percentage.message}</p>
        )}
      </td>

      {/* Actions cell */}
      <td className="py-2">
        <div className="flex gap-1.5">
          <Button type="submit" size="icon-sm" disabled={updateArea.isPending} title="Save">
            <Check className="size-3.5" />
          </Button>
          <Button type="button" variant="outline" size="icon-sm" onClick={onClose} title="Cancel">
            <X className="size-3.5" />
          </Button>
        </div>
      </td>
    </form>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function AreaConfigPage() {
  const { data: areas = [], isLoading } = useAreas()
  const { data: employees = [] } = useEmployees()
  const deleteArea = useDeleteArea()
  const toast = useToast()

  const [editingId, setEditingId] = useState<string | null>(null)
  const [showAddForm, setShowAddForm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Area | null>(null)

  // Employees per area — an area can't be deleted while staff are assigned to it.
  const employeeCountByArea = useMemo(() => {
    const counts = new Map<string, number>()
    for (const emp of employees) {
      counts.set(emp.area_id, (counts.get(emp.area_id) ?? 0) + 1)
    }
    return counts
  }, [employees])

  const requestDelete = (area: Area) => {
    const assigned = employeeCountByArea.get(area.id) ?? 0
    if (assigned > 0) {
      toast.error(
        `Cannot delete "${area.name}" — ${assigned} employee${assigned === 1 ? ' is' : 's are'} assigned. Reassign or remove them first.`,
      )
      return
    }
    setDeleteTarget(area)
  }

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return
    deleteArea.mutate(deleteTarget.id, {
      onSuccess: () => {
        toast.success(`"${deleteTarget.name}" deleted`)
        setDeleteTarget(null)
      },
      onError: (err) => {
        const name = deleteTarget.name
        setDeleteTarget(null)
        if (isForeignKeyError(err)) {
          toast.error(`Cannot delete "${name}" — employees are assigned to this area`)
        } else {
          toast.error(err.message)
        }
      },
    })
  }

  return (
    <PageLayout maxWidth="3xl">
      <PageHeader
        title="Area Configuration"
        description="Add areas one at a time. Percentages must total 100% before running distributions."
        actions={
          !showAddForm ? (
            <Button size="sm" onClick={() => setShowAddForm(true)}>
              <Plus className="size-3.5" />
              Add Area
            </Button>
          ) : undefined
        }
      />

      <PercentageBar areas={areas} />

      {showAddForm && <AddAreaForm areas={areas} onClose={() => setShowAddForm(false)} />}

      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : areas.length === 0 ? (
        <EmptyState
          message="No areas configured yet."
          ctaLabel="Add your first area"
          onAction={() => setShowAddForm(true)}
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Name</th>
                <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Percentage</th>
                <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {areas.map((area) => {
                const assigned = employeeCountByArea.get(area.id) ?? 0
                return editingId === area.id ? (
                  <tr key={area.id} className="bg-muted/20">
                    <EditRow area={area} onClose={() => setEditingId(null)} />
                  </tr>
                ) : (
                  <tr key={area.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-medium text-foreground">
                      {area.name}
                      {assigned > 0 && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          {assigned} staff
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{area.percentage}%</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            setShowAddForm(false)
                            setEditingId(area.id)
                          }}
                          title="Edit area"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => requestDelete(area)}
                          title={
                            assigned > 0
                              ? `Reassign or remove ${assigned} employee${assigned === 1 ? '' : 's'} before deleting`
                              : 'Delete area'
                          }
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-muted/50">
                <td className="px-4 py-2.5 text-sm font-medium text-foreground">Total</td>
                <td className="px-4 py-2.5 text-sm font-semibold text-foreground">
                  {areas.reduce((s, a) => s + a.percentage, 0).toFixed(2)}%
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Delete confirmation dialog */}
      <ConfirmDialog
        open={!!deleteTarget}
        title={`Delete "${deleteTarget?.name}"?`}
        description="This action cannot be undone. The area will be permanently removed."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />

    </PageLayout>
  )
}
