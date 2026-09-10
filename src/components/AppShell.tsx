import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { supabase } from '@/lib/supabase'
import { usePayPeriods } from '@/services/payPeriods'
import { RestaurantSwitcher } from '@/components/RestaurantSwitcher'
import {
  LayoutDashboard,
  CalendarRange,
  History,
  Users,
  MapPin,
  SlidersHorizontal,
  ClipboardList,
  Store,
  UserCog,
  LogOut,
  Menu,
  X,
  DollarSign,
} from 'lucide-react'

interface NavItem {
  label: string
  to: string
  icon: React.ElementType
  adminOnly?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Pay Periods', to: '/pay-periods', icon: CalendarRange },
  { label: 'History', to: '/history', icon: History },
  { label: 'Employees', to: '/employees', icon: Users, adminOnly: true },
  { label: 'Areas', to: '/areas', icon: MapPin, adminOnly: true },
  { label: 'Rates', to: '/rates', icon: SlidersHorizontal, adminOnly: true },
  { label: 'Restaurants', to: '/restaurants', icon: Store, adminOnly: true },
  { label: 'Team', to: '/team', icon: UserCog, adminOnly: true },
  { label: 'Audit', to: '/audit', icon: ClipboardList, adminOnly: true },
]

interface SidebarContentProps {
  visibleLinks: NavItem[]
  displayName: string
  initials: string
  role: string | null
  openPeriodLabel: string | null
  onNavigate: () => void
  onLogout: () => void
}

function SidebarContent({
  visibleLinks,
  displayName,
  initials,
  role,
  openPeriodLabel,
  onNavigate,
  onLogout,
}: SidebarContentProps) {
  return (
    <>
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="brand-icon-gradient grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] text-white">
          <DollarSign className="h-4 w-4" strokeWidth={2.5} />
        </div>
        <span className="font-display text-[15px] font-bold tracking-tight text-foreground">
          Tips Manager
        </span>
      </div>

      <RestaurantSwitcher />

      {openPeriodLabel && (
        <div className="period-pill">
          <div className="period-pill-label">Open period</div>
          <div className="period-pill-value">{openPeriodLabel}</div>
        </div>
      )}

      <nav className="flex flex-1 flex-col gap-0.5 px-3">
        <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
          Menu
        </p>
        {visibleLinks.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'nav-link-active'
                  : 'text-[var(--fg-2)] hover:bg-[var(--surface-inset)] hover:text-foreground'
              }`
            }
            style={{ transitionDuration: 'var(--motion)' }}
          >
            <item.icon className="h-[18px] w-[18px] shrink-0 opacity-75" strokeWidth={1.75} />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-2 border-t p-3" style={{ borderColor: 'var(--border-soft)' }}>
        <div className="flex items-center gap-3 px-3 py-2">
          <div
            className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full text-sm font-semibold"
            style={{ background: 'var(--secondary)', color: 'var(--primary)' }}
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">{displayName}</p>
            <p className="text-xs text-muted-foreground capitalize">{role ?? 'user'}</p>
          </div>
          <button
            onClick={onLogout}
            className="cursor-pointer rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            aria-label="Logout"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </>
  )
}

export default function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { role, session } = useAuthStore()
  const navigate = useNavigate()
  const { data: payPeriods = [] } = usePayPeriods()

  const displayName =
    (session?.user?.user_metadata?.full_name as string | undefined) ||
    session?.user?.email ||
    'User'

  const initials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)

  const visibleLinks = NAV_ITEMS.filter((item) => !item.adminOnly || role === 'admin')
  const openPeriod = payPeriods.find((pp) => pp.status === 'open')
  const openPeriodLabel = openPeriod?.label ?? null

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/login')
  }

  const sidebarProps = {
    visibleLinks,
    displayName,
    initials,
    role,
    openPeriodLabel,
    onNavigate: () => setSidebarOpen(false),
    onLogout: handleLogout,
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-[260px] shrink-0 flex-col border-r border-border bg-card md:flex">
        <SidebarContent {...sidebarProps} />
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col border-r border-border bg-card transition-transform md:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ transitionDuration: 'var(--motion)' }}
      >
        <SidebarContent {...sidebarProps} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 items-center justify-between border-b border-border bg-card px-4 md:px-8">
          <button
            className="cursor-pointer rounded-lg p-2 text-muted-foreground transition-colors hover:bg-[var(--surface-inset)] hover:text-foreground md:hidden"
            onClick={() => setSidebarOpen((open) => !open)}
            aria-label={sidebarOpen ? 'Close menu' : 'Open menu'}
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <div className="hidden md:block" />

          <button
            onClick={handleLogout}
            className="flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border border-border px-3 py-1.5 text-sm font-medium text-muted-foreground transition-all hover:border-destructive/30 hover:bg-destructive/5 hover:text-destructive"
            style={{ transitionDuration: 'var(--motion)' }}
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1120px] flex-1 overflow-auto p-6 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
