import { useParams } from 'react-router-dom'
import { Download, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { useDistributionDetail } from '@/services/history'
import { usePayPeriod } from '@/services/payPeriods'
import { exportDistributionCSV, exportDistributionPDF } from '@/services/export'
import { formatCurrency, formatDate } from '@/lib/format'

export default function DistributionDetailPage() {
  const { payPeriodId = '' } = useParams<{ payPeriodId: string }>()
  const { data: rows = [], isLoading: rowsLoading, error: rowsError } =
    useDistributionDetail(payPeriodId)
  const { data: payPeriod, isLoading: ppLoading } = usePayPeriod(payPeriodId)

  const isLoading = rowsLoading || ppLoading
  const label = payPeriod?.label ?? payPeriodId
  const totalAmount = rows.reduce((sum, r) => sum + r.final_amount, 0)

  function handleExportCSV() {
    const safeLabel = label.replace(/[^a-z0-9_-]/gi, '-').toLowerCase()
    exportDistributionCSV(rows, `distribution-${safeLabel}.csv`)
  }

  function handleExportPDF() {
    const safeLabel = label.replace(/[^a-z0-9_-]/gi, '-').toLowerCase()
    const date = payPeriod?.end_date
      ? formatDate(payPeriod.end_date)
      : new Date().toLocaleDateString('en-AU')
    exportDistributionPDF(rows, { label, totalAmount, date }, `distribution-${safeLabel}.pdf`)
  }

  if (isLoading) {
    return (
      <PageLayout>
        <LoadingSkeleton rows={6} />
      </PageLayout>
    )
  }

  if (rowsError) {
    return (
      <PageLayout>
        <PageHeader title="Distribution" backTo="/history" backLabel="Back to History" />
        <p className="text-sm text-destructive">Failed to load distribution details.</p>
      </PageLayout>
    )
  }

  return (
    <PageLayout>
      <PageHeader
        title={label}
        description={
          payPeriod
            ? `${formatDate(payPeriod.start_date)} – ${formatDate(payPeriod.end_date)}`
            : undefined
        }
        backTo="/history"
        backLabel="Back to History"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              disabled={rows.length === 0}
            >
              <Download className="size-4" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportPDF}
              disabled={rows.length === 0}
            >
              <FileText className="size-4" />
              Export PDF
            </Button>
          </>
        }
      />

      {rows.length === 0 ? (
        <EmptyState message="No distribution records found for this pay period." />
      ) : (
        <DataTable aria-label="Distribution details">
          <thead>
            <tr>
              <th className="normal-case">Employee Name</th>
              <th className="normal-case">Area</th>
              <th className="normal-case text-right">Hours</th>
              <th className="normal-case text-right">Rate Multiplier</th>
              <th className="normal-case text-right">Gross Amount</th>
              <th className="normal-case text-right">Final Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="font-medium">{row.employees?.full_name ?? '—'}</td>
                <td className="text-muted-foreground">{row.employees?.areas?.name ?? '—'}</td>
                <td className="text-right tabular-nums">{row.hours_share.toFixed(2)}</td>
                <td className="text-right tabular-nums">{row.rate_multiplier.toFixed(2)}</td>
                <td className="text-right tabular-nums">{formatCurrency(row.gross_amount)}</td>
                <td className="text-right tabular-nums font-medium">
                  {formatCurrency(row.final_amount)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t bg-[var(--surface-inset)] font-medium">
              <td colSpan={5}>Total</td>
              <td className="text-right tabular-nums">{formatCurrency(totalAmount)}</td>
            </tr>
          </tfoot>
        </DataTable>
      )}
    </PageLayout>
  )
}
