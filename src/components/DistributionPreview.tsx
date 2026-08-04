import { useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { DataTable } from '@/components/ui/DataTable'
import { Alert } from '@/components/ui/Alert'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/hooks/useToast'
import { previewDistribution, confirmDistribution, type DistributionRow } from '@/services/distribution'
import { useDistributionDetail, type DistributionDetailRow } from '@/services/history'
import { formatCurrency, formatAreaShare } from '@/lib/format'

// ── Preview table ─────────────────────────────────────────────────────────────

interface PreviewTableProps {
  rows: DistributionRow[]
  totalAmount: number
}

function PreviewTable({ rows, totalAmount }: PreviewTableProps) {
  const sum = rows.reduce((acc, r) => acc + r.final_amount, 0)
  const mismatch = Math.abs(sum - totalAmount) > 0.01

  return (
    <DataTable aria-label="Distribution preview table">
      <thead>
        <tr>
          <th className="normal-case text-left">Employee</th>
          <th className="normal-case text-right">Area %</th>
          <th className="normal-case text-right">Hours</th>
          <th className="normal-case text-right">Rate ×</th>
          <th className="normal-case text-right">Gross Amount</th>
          <th className="normal-case text-right">Final Amount</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.employee_id}>
            <td className="font-medium text-foreground">{row.employee_name}</td>
            <td className="text-right font-mono text-muted-foreground">
              {formatAreaShare(row.area_share)}
            </td>
            <td className="text-right font-mono text-muted-foreground">
              {row.hours_share.toFixed(2)}h
            </td>
            <td className="text-right font-mono text-muted-foreground">
              {row.rate_multiplier.toFixed(2)}×
            </td>
            <td className="text-right font-mono text-muted-foreground">
              {formatCurrency(row.gross_amount)}
            </td>
            <td className="text-right font-mono font-semibold text-foreground">
              {formatCurrency(row.final_amount)}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t-2 border-border bg-[var(--surface-inset)]">
          <td colSpan={5} className="text-sm font-semibold text-foreground">
            Total
          </td>
          <td
            className={[
              'text-right text-sm font-semibold font-mono',
              mismatch ? 'text-destructive' : 'text-foreground',
            ].join(' ')}
          >
            {formatCurrency(sum)}
          </td>
        </tr>
      </tfoot>
    </DataTable>
  )
}

// ── Read-only confirmed view ───────────────────────────────────────────────────

interface ConfirmedTableProps {
  rows: DistributionDetailRow[]
}

function ConfirmedTable({ rows }: ConfirmedTableProps) {
  const sum = rows.reduce((acc, r) => acc + r.final_amount, 0)

  return (
    <DataTable aria-label="Confirmed distribution table">
      <thead>
        <tr>
          <th className="normal-case text-left">Employee</th>
          <th className="normal-case text-left">Area</th>
          <th className="normal-case text-right">Hours</th>
          <th className="normal-case text-right">Rate ×</th>
          <th className="normal-case text-right">Gross Amount</th>
          <th className="normal-case text-right">Final Amount</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <td className="font-medium text-foreground">
              {row.employees?.full_name ?? '—'}
            </td>
            <td className="text-muted-foreground">
              {row.employees?.areas?.name ?? formatAreaShare(row.area_share)}
            </td>
            <td className="text-right font-mono text-muted-foreground">
              {row.hours_share.toFixed(2)}h
            </td>
            <td className="text-right font-mono text-muted-foreground">
              {row.rate_multiplier.toFixed(2)}×
            </td>
            <td className="text-right font-mono text-muted-foreground">
              {formatCurrency(row.gross_amount)}
            </td>
            <td className="text-right font-mono font-semibold text-foreground">
              {formatCurrency(row.final_amount)}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t-2 border-border bg-[var(--surface-inset)]">
          <td colSpan={5} className="text-sm font-semibold text-foreground">
            Total
          </td>
          <td className="text-right text-sm font-semibold font-mono text-foreground">
            {formatCurrency(sum)}
          </td>
        </tr>
      </tfoot>
    </DataTable>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

interface DistributionPreviewProps {
  payPeriodId: string
  isClosed: boolean
}

export default function DistributionPreview({
  payPeriodId,
  isClosed,
}: DistributionPreviewProps) {
  const toast = useToast()
  const queryClient = useQueryClient()

  // Preview state (open pay period)
  const [previewData, setPreviewData] = useState<{
    rows: DistributionRow[]
    totalAmount: number
    warnings: string[]
  } | null>(null)
  const [isPreviewing, setIsPreviewing] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)

  // Confirm dialog state
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)

  // Confirmed distributions (closed pay period)
  const { data: confirmedRows = [], isLoading: confirmedLoading } =
    useDistributionDetail(isClosed ? payPeriodId : '')

  // ── Handlers ────────────────────────────────────────────────────────────────

  async function handlePreview() {
    setIsPreviewing(true)
    setPreviewError(null)
    try {
      const result = await previewDistribution({ payPeriodId })
      setPreviewData(result)
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to preview distribution'
      setPreviewError(message)
      toast.error(message)
    } finally {
      setIsPreviewing(false)
    }
  }

  async function handleConfirm() {
    setIsConfirming(true)
    try {
      await confirmDistribution({ payPeriodId })
      toast.success('Distribution confirmed and pay period closed.')
      setConfirmOpen(false)
      setPreviewData(null)
      // Invalidate pay period query so the parent re-fetches the closed status
      queryClient.invalidateQueries({ queryKey: ['pay_periods', payPeriodId] })
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to confirm distribution',
      )
    } finally {
      setIsConfirming(false)
    }
  }

  // ── Closed (read-only) view ──────────────────────────────────────────────────

  if (isClosed) {
    if (confirmedLoading) {
      return <LoadingSkeleton rows={5} />
    }

    if (confirmedRows.length === 0) {
      return (
        <EmptyState message="No confirmed distribution records found for this pay period." />
      )
    }

    return (
      <div className="flex flex-col gap-4">
        <Alert variant="success" className="flex items-center gap-2">
          <CheckCircle2 className="size-4 shrink-0" />
          Distribution confirmed. This pay period is closed and records are read-only.
        </Alert>
        <ConfirmedTable rows={confirmedRows} />
      </div>
    )
  }

  // ── Open (preview + confirm) view ────────────────────────────────────────────

  const sum = previewData
    ? previewData.rows.reduce((acc, r) => acc + r.final_amount, 0)
    : 0
  const hasMismatch =
    previewData !== null && Math.abs(sum - previewData.totalAmount) > 0.01

  return (
    <div className="flex flex-col gap-4">
      {/* Preview trigger */}
      {!previewData && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Run a preview to see how the tip pool will be distributed before
            confirming.
          </p>
          <Button
            type="button"
            onClick={handlePreview}
            disabled={isPreviewing}
          >
            {isPreviewing ? 'Calculating…' : 'Preview Distribution'}
          </Button>
        </div>
      )}

      {/* Preview error */}
      {previewError && !previewData && (
        <Alert className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {previewError}
        </Alert>
      )}

      {/* Preview results */}
      {previewData && (
        <>
          {/* Edge Function warnings */}
          {previewData.warnings.length > 0 && (
            <Alert variant="warn" className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <ul className="flex flex-col gap-0.5">
                {previewData.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Alert>
          )}

          {hasMismatch && (
            <Alert className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              The sum of all final amounts ({formatCurrency(sum)}) does not match the tip pool
              total ({formatCurrency(previewData.totalAmount)}). Please review the distribution
              before confirming.
            </Alert>
          )}

          <PreviewTable
            rows={previewData.rows}
            totalAmount={previewData.totalAmount}
          />

          {/* Action row */}
          <div className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={handlePreview}
              disabled={isPreviewing}
            >
              {isPreviewing ? 'Recalculating…' : 'Recalculate'}
            </Button>

            <Button
              type="button"
              disabled={hasMismatch || isConfirming}
              onClick={() => setConfirmOpen(true)}
              aria-disabled={hasMismatch}
            >
              Confirm Distribution
            </Button>
          </div>
        </>
      )}

      {/* Confirm dialog */}
      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Distribution"
        description="This will finalise the distribution and close the pay period. This cannot be undone."
        confirmLabel={isConfirming ? 'Confirming…' : 'Confirm'}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  )
}
