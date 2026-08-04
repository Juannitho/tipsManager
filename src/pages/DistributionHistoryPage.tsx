import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart2 } from 'lucide-react'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { FilterBar } from '@/components/ui/FilterBar'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Button } from '@/components/ui/button'
import { useDistributionHistory, useAggregateDistributions } from '@/services/history'
import { formatDate, formatCurrency } from '@/lib/format'

export default function DistributionHistoryPage() {
  const { data: history = [], isLoading } = useDistributionHistory()

  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const dateRange =
    fromDate || toDate ? { from: fromDate || '', to: toDate || '' } : undefined

  const { data: aggregates = [], isLoading: isAggregateLoading } =
    useAggregateDistributions(dateRange)

  return (
    <PageLayout className="gap-8">
      <PageHeader
        title="Distribution History"
        description="View confirmed distributions and aggregate earnings"
      />

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : history.length === 0 ? (
        <EmptyState message="No confirmed distributions yet. Distributions will appear here once a pay period is closed." />
      ) : (
        <DataTable aria-label="Distribution history">
          <thead>
            <tr>
              <th className="normal-case">Pay Period</th>
              <th className="normal-case">Date Range</th>
              <th className="normal-case">Total Distributed</th>
              <th className="normal-case">Confirmed Date</th>
            </tr>
          </thead>
          <tbody>
            {history.map((item) => (
              <tr key={item.pay_period_id}>
                <td className="font-medium">
                  <Link
                    to={`/history/${item.pay_period_id}`}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {item.label}
                  </Link>
                </td>
                <td className="text-muted-foreground">
                  {formatDate(item.start_date)} – {formatDate(item.end_date)}
                </td>
                <td className="tabular-nums">{formatCurrency(item.total_distributed)}</td>
                <td className="text-muted-foreground">
                  {item.confirmed_at ? formatDate(item.confirmed_at) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart2 className="size-5 text-muted-foreground" />
            <h2 className="text-lg font-semibold text-foreground">Aggregate Earnings by Employee</h2>
          </div>

          <FilterBar className="w-auto shrink-0 border-0 bg-transparent p-0 shadow-none">
            <div className="flex items-center gap-2">
              <Label htmlFor="agg-from" className="whitespace-nowrap text-muted-foreground">
                From
              </Label>
              <Input
                id="agg-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-auto py-1.5"
              />
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="agg-to" className="whitespace-nowrap text-muted-foreground">
                To
              </Label>
              <Input
                id="agg-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-auto py-1.5"
              />
            </div>
            {(fromDate || toDate) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFromDate('')
                  setToDate('')
                }}
              >
                Clear
              </Button>
            )}
          </FilterBar>
        </div>

        {isAggregateLoading ? (
          <LoadingSkeleton rows={4} />
        ) : aggregates.length === 0 ? (
          <EmptyState message="No earnings data found for the selected date range." />
        ) : (
          <DataTable aria-label="Aggregate earnings">
            <thead>
              <tr>
                <th className="normal-case">Employee Name</th>
                <th className="normal-case text-right">Total Earned (AUD)</th>
              </tr>
            </thead>
            <tbody>
              {aggregates.map((item) => (
                <tr key={item.employee_id}>
                  <td className="font-medium">{item.full_name}</td>
                  <td className="text-right tabular-nums">{formatCurrency(item.total_earned)}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </section>
    </PageLayout>
  )
}
