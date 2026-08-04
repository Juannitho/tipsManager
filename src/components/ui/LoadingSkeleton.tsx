import { cn } from '@/lib/utils'

interface LoadingSkeletonProps {
  rows?: number
  className?: string
}

export function LoadingSkeleton({ rows = 3, className }: LoadingSkeletonProps) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn('space-y-3', className)}
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-10 w-full animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-inset)]"
        />
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  )
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn(
        'rounded-[var(--radius-lg)] border border-border bg-card p-5 space-y-3 animate-pulse',
        className,
      )}
    >
      <div className="h-4 w-1/3 rounded bg-muted" />
      <div className="h-8 w-1/2 rounded bg-muted" />
      <div className="h-3 w-2/3 rounded bg-muted" />
      <span className="sr-only">Loading…</span>
    </div>
  )
}
