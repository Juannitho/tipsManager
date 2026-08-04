import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, Trash2 } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { IconButton } from '@/components/ui/IconButton'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PayPeriodStatusBadge } from '@/components/PayPeriodStatusBadge'
import { usePayPeriods, useDeletePayPeriod } from '@/services/payPeriods'
import { useAuthStore } from '@/stores/authStore'
import { useToast } from '@/hooks/useToast'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { PayPeriod } from '@/types/database'

export default function PayPeriodListPage() {
  const { data: payPeriods = [], isLoading } = usePayPeriods()
  const role = useAuthStore((s) => s.role)
  const isAdmin = role === 'admin'
  const toast = useToast()
  const deletePayPeriod = useDeletePayPeriod()
  const [deleteTarget, setDeleteTarget] = useState<PayPeriod | null>(null)

  async function handleDeleteConfirm() {
    if (!deleteTarget) return
    try {
      await deletePayPeriod.mutateAsync(deleteTarget.id)
      toast.success(`${deleteTarget.label} deleted`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete pay period')
    } finally {
      setDeleteTarget(null)
    }
  }

  return (
    <PageLayout>
      <PageHeader
        title="Pay Periods"
        description="Manage pay periods and run tip distributions"
        actions={
          isAdmin ? (
            <Link
              to="/pay-periods/new"
              className={cn(buttonVariants({ size: 'sm' }))}
            >
              <CalendarPlus className="mr-1.5 size-4" />
              New Pay Period
            </Link>
          ) : undefined
        }
      />

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : payPeriods.length === 0 ? (
        <EmptyState
          message="No pay periods found. Create your first pay period to get started."
          ctaLabel={isAdmin ? 'New Pay Period' : undefined}
          ctaTo={isAdmin ? '/pay-periods/new' : undefined}
        />
      ) : (
        <DataTable aria-label="Pay periods">
          <thead>
            <tr>
              <th>Label</th>
              <th>Date Range</th>
              <th>Status</th>
              {isAdmin && <th className="text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {payPeriods.map((period) => (
              <tr key={period.id}>
                <td className="font-medium">
                  <Link
                    to={`/pay-periods/${period.id}`}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {period.label}
                  </Link>
                </td>
                <td className="text-muted-foreground">
                  {formatDate(period.start_date)} – {formatDate(period.end_date)}
                </td>
                <td>
                  <PayPeriodStatusBadge status={period.status} />
                </td>
                {isAdmin && (
                  <td>
                    <div className="flex items-center justify-end">
                      <IconButton
                        aria-label={`Delete ${period.label}`}
                        danger
                        onClick={() => setDeleteTarget(period)}
                      >
                        <Trash2 className="size-4" />
                      </IconButton>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Delete ${deleteTarget?.label ?? 'pay period'}?`}
        description="This permanently removes the pay period along with its shift logs, tip pool, and any confirmed distribution. This cannot be undone."
        confirmLabel={deletePayPeriod.isPending ? 'Deleting…' : 'Delete'}
        cancelLabel="Cancel"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageLayout>
  )
}
