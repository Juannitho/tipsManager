import { useParams, useSearchParams } from 'react-router-dom'
import { ClipboardList, DollarSign, BarChart2 } from 'lucide-react'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { TabList, TabButton } from '@/components/ui/Tabs'
import { PayPeriodStatusBadge } from '@/components/PayPeriodStatusBadge'
import { usePayPeriod } from '@/services/payPeriods'
import { formatDate } from '@/lib/format'
import { isPayPeriodTab, type PayPeriodTab } from '@/lib/constants'
import ShiftLogTable from '@/components/ShiftLogTable'
import TipPoolForm from '@/components/TipPoolForm'
import DistributionPreview from '@/components/DistributionPreview'

export default function PayPeriodDetailPage() {
  const { id = '' } = useParams<{ id: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const activeTab: PayPeriodTab = isPayPeriodTab(tabParam) ? tabParam : 'shifts'

  const { data: payPeriod, isLoading, error } = usePayPeriod(id)

  function setActiveTab(tab: PayPeriodTab) {
    setSearchParams({ tab }, { replace: true })
  }

  if (isLoading) {
    return (
      <PageLayout>
        <LoadingSkeleton rows={4} />
      </PageLayout>
    )
  }

  if (error || !payPeriod) {
    return (
      <PageLayout>
        <PageHeader title="Pay Period" backTo="/pay-periods" backLabel="Back to Pay Periods" />
        <p className="text-sm text-destructive">
          {error ? 'Failed to load pay period.' : 'Pay period not found.'}
        </p>
      </PageLayout>
    )
  }

  const isClosed = payPeriod.status === 'closed'

  return (
    <PageLayout>
      <PageHeader
        title={payPeriod.label}
        description={`${formatDate(payPeriod.start_date)} – ${formatDate(payPeriod.end_date)}`}
        backTo="/pay-periods"
        backLabel="Back to Pay Periods"
        badge={<PayPeriodStatusBadge status={payPeriod.status} />}
      />

      <TabList aria-label="Pay period sections">
        <TabButton
          active={activeTab === 'shifts'}
          onClick={() => setActiveTab('shifts')}
          icon={<ClipboardList className="size-4" />}
          label="Shift Logs"
        />
        <TabButton
          active={activeTab === 'tip-pool'}
          onClick={() => setActiveTab('tip-pool')}
          icon={<DollarSign className="size-4" />}
          label="Tip Pool"
        />
        <TabButton
          active={activeTab === 'distribution'}
          onClick={() => setActiveTab('distribution')}
          icon={<BarChart2 className="size-4" />}
          label="Distribution"
        />
      </TabList>

      <div>
        {activeTab === 'shifts' && (
          <ShiftLogTable payPeriodId={id} isClosed={isClosed} />
        )}
        {activeTab === 'tip-pool' && (
          <TipPoolForm payPeriodId={id} isClosed={isClosed} />
        )}
        {activeTab === 'distribution' && (
          <DistributionPreview payPeriodId={id} isClosed={isClosed} />
        )}
      </div>
    </PageLayout>
  )
}
