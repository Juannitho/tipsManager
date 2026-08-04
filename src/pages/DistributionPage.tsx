import { Navigate, useParams } from 'react-router-dom'
import { payPeriodTabUrl } from '@/lib/constants'

export default function DistributionPage() {
  const { id = '' } = useParams<{ id: string }>()
  return <Navigate to={payPeriodTabUrl(id, 'distribution')} replace />
}
