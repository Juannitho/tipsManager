import { Navigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { useToast } from '@/hooks/useToast'
import { useEffect, useRef } from 'react'
import PayPeriodFormPage from '@/pages/PayPeriodFormPage'

/**
 * Admin-only wrapper for /pay-periods/new.
 * Declared as a static route (before /pay-periods/:id) so "new" is not treated as an ID.
 */
export default function AdminPayPeriodNewPage() {
  const role = useAuthStore((s) => s.role)
  const toast = useToast()
  const hasNotified = useRef(false)

  useEffect(() => {
    if (role === 'manager' && !hasNotified.current) {
      hasNotified.current = true
      toast.error('You do not have permission to create pay periods.')
    }
  }, [role, toast])

  if (role !== 'admin') {
    return <Navigate to="/pay-periods" replace />
  }

  return <PayPeriodFormPage />
}
