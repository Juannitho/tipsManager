import { cn } from '@/lib/utils'

interface DataTableProps {
  children: React.ReactNode
  className?: string
  'aria-label'?: string
}

export function DataTable({ children, className, 'aria-label': ariaLabel }: DataTableProps) {
  return (
    <div className={cn('table-shell', className)}>
      <table className="data-table" aria-label={ariaLabel}>
        {children}
      </table>
    </div>
  )
}
