import { Navigate, useParams } from 'react-router-dom'
import { payPeriodTabUrl } from '@/lib/constants'

export default function ShiftLogPage() {
  const { id = '' } = useParams<{ id: string }>()
  return <Navigate to={payPeriodTabUrl(id, 'shifts')} replace />
}
