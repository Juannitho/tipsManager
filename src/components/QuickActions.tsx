import { Link } from 'react-router-dom'
import { CalendarPlus, ClipboardList, Banknote, GitBranch } from 'lucide-react'
import { usePayPeriods } from '@/services/payPeriods'
import { payPeriodTabUrl } from '@/lib/constants'
import { useAuthStore } from '@/stores/authStore'
import { formatCurrency } from '@/lib/format'
import { useOpenPeriodWorkflow } from '@/services/dashboard'

export function QuickActions() {
  const { data: payPeriods = [] } = usePayPeriods()
  const { data: workflow } = useOpenPeriodWorkflow()
  const role = useAuthStore((s) => s.role)
  const isAdmin = role === 'admin'
  const openPeriod = payPeriods.find((pp) => pp.status === 'open')

  const shiftLogTo = openPeriod ? payPeriodTabUrl(openPeriod.id, 'shifts') : '/pay-periods'
  const tipPoolTo = openPeriod ? payPeriodTabUrl(openPeriod.id, 'tip-pool') : '/pay-periods'
  const distributeTo = openPeriod
    ? payPeriodTabUrl(openPeriod.id, 'distribution')
    : '/pay-periods'

  const shiftCount = workflow?.shiftCount ?? 0
  const totalHours = workflow?.totalHours ?? 0
  const poolTotal = workflow?.poolTotal ?? 0
  const canDistribute = shiftCount > 0 && poolTotal > 0

  return (
    <div className="flex flex-col gap-1">
      {isAdmin && (
        <Link to="/pay-periods/new" className="action-row">
          <div className="action-icon purple">
            <CalendarPlus className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">New pay period</p>
            <p className="text-xs text-muted-foreground">
              {openPeriod ? 'One period already open' : 'Create a period to start'}
            </p>
          </div>
          <span className="action-chevron">›</span>
        </Link>
      )}
      <Link
        to={shiftLogTo}
        className={`action-row ${openPeriod ? '' : 'action-row-disabled'}`}
      >
        <div className="action-icon amber">
          <ClipboardList className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">Log shifts</p>
          <p className="text-xs text-muted-foreground">
            {openPeriod
              ? `${shiftCount} shifts · ${totalHours}h`
              : 'Requires open period'}
          </p>
        </div>
        <span className="action-chevron">›</span>
      </Link>
      <Link
        to={tipPoolTo}
        className={`action-row ${openPeriod ? '' : 'action-row-disabled'}`}
      >
        <div className="action-icon green">
          <Banknote className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">Enter tip pool</p>
          <p className="text-xs text-muted-foreground">
            {poolTotal > 0 ? `${formatCurrency(poolTotal)} total` : 'Enter pool total'}
          </p>
        </div>
        <span className="action-chevron">›</span>
      </Link>
      <Link
        to={distributeTo}
        className={`action-row ${canDistribute ? '' : 'action-row-disabled'}`}
      >
        <div className="action-icon purple">
          <GitBranch className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">Confirm distribution</p>
          <p className="text-xs text-muted-foreground">
            {canDistribute ? 'Review and lock splits' : 'Complete prior steps first'}
          </p>
        </div>
        <span className="action-chevron">›</span>
      </Link>
    </div>
  )
}
