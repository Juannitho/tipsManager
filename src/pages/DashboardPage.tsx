import { Link } from 'react-router-dom'
import { CardSkeleton } from '@/components/ui/LoadingSkeleton'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { LiveBadge } from '@/components/LiveBadge'
import { WorkflowHero } from '@/components/WorkflowHero'
import { DashboardPeriodStats } from '@/components/DashboardPeriodStats'
import { RecentDistributionsChart } from '@/components/RecentDistributionsChart'
import { QuickActions } from '@/components/QuickActions'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useDashboardSummary, useOpenPeriodWorkflow } from '@/services/dashboard'
import { useAuthStore } from '@/stores/authStore'
import { payPeriodTabUrl } from '@/lib/constants'
import { usePayPeriods } from '@/services/payPeriods'

export default function DashboardPage() {
  const { data: summary, isLoading: summaryLoading } = useDashboardSummary()
  const { data: workflow, isLoading: workflowLoading } = useOpenPeriodWorkflow()
  const { data: payPeriods = [] } = usePayPeriods()
  const role = useAuthStore((s) => s.role)
  const isAdmin = role === 'admin'

  const openPeriod = payPeriods.find((pp) => pp.status === 'open')
  const nextHref = openPeriod
    ? payPeriodTabUrl(openPeriod.id, 'distribution')
    : isAdmin
      ? '/pay-periods/new'
      : '/pay-periods'
  const nextLabel = openPeriod ? 'Review distribution' : 'Create pay period'

  const loading = summaryLoading || workflowLoading || !summary || !workflow

  return (
    <PageLayout>
      <PageHeader
        title="Dashboard"
        description="Track your open pay period, tip pool, and split readiness at a glance."
        actions={
          <>
            <LiveBadge />
            <Link to={nextHref} className={cn(buttonVariants())}>
              {nextLabel} →
            </Link>
          </>
        }
      />

      {loading ? (
        <CardSkeleton className="h-48" />
      ) : (
        <WorkflowHero workflow={workflow} isAdmin={isAdmin} />
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <DashboardPeriodStats summary={summary} workflow={workflow} />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section aria-label="Recent distributions" className="card-elevated p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Recent distributions
              </h2>
              <p className="text-sm text-muted-foreground">Confirmed pay periods</p>
            </div>
            <Link
              to="/history"
              className="text-sm font-semibold text-primary hover:underline"
            >
              History →
            </Link>
          </div>
          <RecentDistributionsChart embedded />
        </section>

        <section aria-label="Quick actions" className="card-surface p-5">
          <h2 className="mb-4 text-lg font-semibold tracking-tight text-foreground">
            Quick actions
          </h2>
          <QuickActions />
        </section>
      </div>
    </PageLayout>
  )
}
