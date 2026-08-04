import { Users, CalendarClock, DollarSign } from 'lucide-react'
import { EmptyState } from '@/components/ui/EmptyState'
import type { DashboardSummary } from '@/services/dashboard'

interface SummaryCardsProps {
  summary: DashboardSummary
}

interface CardProps {
  title: string
  value: string | number
  icon: React.ElementType
  description?: string
  iconClass: 'period' | 'pool' | 'team'
}

function StatCard({ title, value, icon: Icon, description, iconClass }: CardProps) {
  return (
    <div className="card-surface hover-lift flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="stat-label">{title}</div>
          <div className="stat-value-display">{value}</div>
          {description && <div className="stat-hint">{description}</div>}
        </div>
        <div className={`stat-icon-wrap ${iconClass}`}>
          <Icon className="h-5 w-5" strokeWidth={1.75} />
        </div>
      </div>
    </div>
  )
}

export function SummaryCards({ summary }: SummaryCardsProps) {
  const { activeEmployeeCount, openPayPeriodCount, lastDistributionTotal } = summary

  const hasAnyData =
    activeEmployeeCount > 0 ||
    openPayPeriodCount > 0 ||
    lastDistributionTotal !== null

  if (!hasAnyData) {
    return (
      <EmptyState
        message="No data available yet. Add employees and create a pay period to get started."
        ctaLabel="Add Employees"
        ctaTo="/employees"
      />
    )
  }

  const lastDistributionDisplay =
    lastDistributionTotal !== null
      ? `$${lastDistributionTotal.toFixed(2)}`
      : '—'

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <StatCard
        title="Active employees"
        value={activeEmployeeCount}
        icon={Users}
        description="Currently active staff"
        iconClass="team"
      />
      <StatCard
        title="Open pay periods"
        value={openPayPeriodCount}
        icon={CalendarClock}
        description="Awaiting distribution"
        iconClass="period"
      />
      <StatCard
        title="Last distribution"
        value={lastDistributionDisplay}
        icon={DollarSign}
        description="Most recent confirmed total"
        iconClass="pool"
      />
    </div>
  )
}
