import { cn } from '@/lib/utils'

interface TabListProps {
  children: React.ReactNode
  'aria-label': string
  className?: string
}

export function TabList({ children, 'aria-label': ariaLabel, className }: TabListProps) {
  return (
    <nav className={cn('tab-nav', className)} aria-label={ariaLabel}>
      {children}
    </nav>
  )
}

interface TabButtonProps {
  active: boolean
  onClick: () => void
  icon?: React.ReactNode
  label: string
}

export function TabButton({ active, onClick, icon, label }: TabButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('tab-btn', active ? 'tab-btn-active' : 'tab-btn-inactive')}
      aria-current={active ? 'page' : undefined}
    >
      {icon}
      {label}
    </button>
  )
}
