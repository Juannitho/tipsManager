import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { useDistributionHistory } from '@/services/history'

interface RecentDistributionsChartProps {
  /** When true, skip outer card wrapper (parent provides layout) */
  embedded?: boolean
}

/**
 * Displays a bar chart of total distributed amounts for the last 3 confirmed pay periods.
 * Shows EmptyState when fewer than 1 confirmed period exists.
 * Validates: Requirements 10.2, 10.4
 */
export function RecentDistributionsChart({ embedded = false }: RecentDistributionsChartProps) {
  const { data: history = [], isLoading } = useDistributionHistory()

  if (isLoading) {
    return <LoadingSkeleton rows={4} className="h-48" />
  }

  const recent = history.slice(0, 3)

  if (recent.length < 1) {
    return (
      <EmptyState
        message="No confirmed distributions yet. Confirm a distribution to see the chart."
        ctaLabel="View Pay Periods"
        ctaTo="/pay-periods"
      />
    )
  }

  const chartData = [...recent].reverse().map((item) => ({
    label: item.label.split(' – ')[0] ?? item.label,
    total: parseFloat(item.total_distributed.toFixed(2)),
  }))

  const chart = (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: 'oklch(52% 0.015 275)' }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: 'oklch(52% 0.015 275)' }}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v: number) => `$${v}`}
        />
        <Tooltip
          formatter={(value) => [
            `$${Number(value ?? 0).toFixed(2)}`,
            'Total distributed',
          ]}
          cursor={{ fill: 'var(--surface-inset)' }}
          contentStyle={{
            borderRadius: '10px',
            border: '1px solid var(--border)',
            fontSize: '13px',
          }}
        />
        <Bar dataKey="total" fill="var(--primary)" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )

  if (embedded) {
    return chart
  }

  return (
    <div className="card-surface p-5">
      <h2 className="mb-4 text-sm font-semibold text-muted-foreground">
        Recent distributions (last {recent.length})
      </h2>
      {chart}
    </div>
  )
}
