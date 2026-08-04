import { Link } from 'react-router-dom'
import { Inbox } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  message: string
  ctaLabel?: string
  ctaTo?: string
  onAction?: () => void
  className?: string
}

export function EmptyState({
  message,
  ctaLabel,
  ctaTo,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn('empty-state-card', className)}>
      <div
        className="grid size-12 place-items-center rounded-[var(--radius-md)]"
        style={{ background: 'var(--secondary)', color: 'var(--primary)' }}
      >
        <Inbox className="size-5" aria-hidden="true" />
      </div>
      <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
      {ctaLabel && ctaTo && (
        <Link to={ctaTo} className={cn(buttonVariants({ size: 'sm' }))}>
          {ctaLabel}
        </Link>
      )}
      {ctaLabel && onAction && (
        <Button type="button" size="sm" onClick={onAction}>
          {ctaLabel}
        </Button>
      )}
    </div>
  )
}
