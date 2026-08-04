import { CalendarRange, Clock, DollarSign, Users } from 'lucide-react'
import { formatCurrency } from '@/lib/format'
import type { DashboardSummary, OpenPeriodWorkflow } from '@/services/dashboard'

interface DashboardPeriodStatsProps {
  summary: DashboardSummary
  workflow: OpenPeriodWorkflow
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  iconClass,
}: {
  label: string
  value: string
  hint: string
  icon: React.ElementType
  iconClass: 'period' | 'pool' | 'team' | 'hours'
}) {
  return (
    <div className="card-surface hover-lift flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="stat-label">{label}</div>
          <div className="stat-value-display">{value}</div>
          <div className="stat-hint">{hint}</div>
        </div>
        <div className={`stat-icon-wrap ${iconClass}`}>
          <Icon className="h-5 w-5" strokeWidth={1.75} />
        </div>
      </div>
    </div>
  )
}

export function DashboardPeriodStats({ summary, workflow }: DashboardPeriodStatsProps) {
  const { open, shiftCount, totalHours, poolTotal } = workflow
  const periodLabel = open?.label.split(' – ')[0] ?? open?.label

  return (
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Open period"
        value={periodLabel ?? '—'}
        hint={open ? open.label : 'Not started'}
        icon={CalendarRange}
        iconClass="period"
      />
      <StatCard
        label="Tip pool"
        value={poolTotal > 0 ? formatCurrency(poolTotal) : '—'}
        hint={poolTotal > 0 ? 'Total entered for open period' : 'Enter tip pool total'}
        icon={DollarSign}
        iconClass="pool"
      />
      <StatCard
        label="Team"
        value={String(summary.activeEmployeeCount)}
        hint={`${summary.openPayPeriodCount} open period${summary.openPayPeriodCount === 1 ? '' : 's'}`}
        icon={Users}
        iconClass="team"
      />
      <StatCard
        label="Hours logged"
        value={totalHours > 0 ? `${totalHours}h` : '—'}
        hint={`${shiftCount} shift${shiftCount === 1 ? '' : 's'} recorded`}
        icon={Clock}
        iconClass="hours"
      />
    </div>
  )
}
