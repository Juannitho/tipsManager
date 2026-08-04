import { useEffect, useRef } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { useToast } from '@/hooks/useToast'

export default function AdminRoute() {
  const role = useAuthStore((s) => s.role)
  const toast = useToast()
  const hasNotified = useRef(false)

  useEffect(() => {
    if (role === 'manager' && !hasNotified.current) {
      hasNotified.current = true
      toast.error('You do not have permission to access that page.')
    }
  }, [role, toast])

  if (role !== 'admin') {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
