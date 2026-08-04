import { Badge } from '@/components/ui/Badge'
import type { PayPeriodStatus } from '@/types/database'

export function PayPeriodStatusBadge({ status }: { status: PayPeriodStatus }) {
  return (
    <Badge variant={status === 'open' ? 'success' : 'muted'}>
      {status === 'open' ? 'Open' : 'Closed'}
    </Badge>
  )
}
