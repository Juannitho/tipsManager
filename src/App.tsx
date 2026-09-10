import { Suspense, lazy } from 'react'
import { Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/components/AuthProvider'
import ProtectedRoute from '@/components/ProtectedRoute'
import AdminRoute from '@/components/AdminRoute'
import AppShell from '@/components/AppShell'
import LoginPage from '@/pages/LoginPage'
import { Toaster } from '@/components/ui/Toast'

// Lazy-loaded page components
const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const EmployeeListPage = lazy(() => import('@/pages/EmployeeListPage'))
const EmployeeFormPage = lazy(() => import('@/pages/EmployeeFormPage'))
const AreaConfigPage = lazy(() => import('@/pages/AreaConfigPage'))
const RateConfigPage = lazy(() => import('@/pages/RateConfigPage'))
const RestaurantsPage = lazy(() => import('@/pages/RestaurantsPage'))
const TeamPage = lazy(() => import('@/pages/TeamPage'))
const PayPeriodListPage = lazy(() => import('@/pages/PayPeriodListPage'))
const AdminPayPeriodNewPage = lazy(() => import('@/pages/AdminPayPeriodNewPage'))
const PayPeriodDetailPage = lazy(() => import('@/pages/PayPeriodDetailPage'))
const ShiftLogPage = lazy(() => import('@/pages/ShiftLogPage'))
const TipPoolPage = lazy(() => import('@/pages/TipPoolPage'))
const DistributionPage = lazy(() => import('@/pages/DistributionPage'))
const DistributionHistoryPage = lazy(() => import('@/pages/DistributionHistoryPage'))
const DistributionDetailPage = lazy(() => import('@/pages/DistributionDetailPage'))
const AuditLogPage = lazy(() => import('@/pages/AuditLogPage'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

function PageFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" />
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Toaster />
        <Suspense fallback={<PageFallback />}>
          <Routes>
            {/* Public */}
            <Route path="/login" element={<LoginPage />} />

            {/* Protected — requires authenticated session */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppShell />}>
                <Route path="/" element={<DashboardPage />} />

                {/* Pay periods — accessible to all authenticated users */}
                <Route path="/pay-periods" element={<PayPeriodListPage />} />
                {/* Static path must come before /pay-periods/:id */}
                <Route path="/pay-periods/new" element={<AdminPayPeriodNewPage />} />
                <Route path="/pay-periods/:id" element={<PayPeriodDetailPage />} />
                <Route path="/pay-periods/:id/shifts" element={<ShiftLogPage />} />
                <Route path="/pay-periods/:id/tip-pool" element={<TipPoolPage />} />
                <Route path="/pay-periods/:id/distribution" element={<DistributionPage />} />

                {/* History — accessible to all authenticated users */}
                <Route path="/history" element={<DistributionHistoryPage />} />
                <Route path="/history/:payPeriodId" element={<DistributionDetailPage />} />

                {/* Admin-only routes */}
                <Route element={<AdminRoute />}>
                  <Route path="/employees" element={<EmployeeListPage />} />
                  <Route path="/employees/new" element={<EmployeeFormPage />} />
                  <Route path="/employees/:id/edit" element={<EmployeeFormPage />} />
                  <Route path="/areas" element={<AreaConfigPage />} />
                  <Route path="/rates" element={<RateConfigPage />} />
                  <Route path="/restaurants" element={<RestaurantsPage />} />
                  <Route path="/team" element={<TeamPage />} />
                  <Route path="/audit" element={<AuditLogPage />} />
                </Route>
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </AuthProvider>
    </QueryClientProvider>
  )
}
