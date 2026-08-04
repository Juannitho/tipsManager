import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
  {
    variants: {
      variant: {
        default: 'bg-secondary text-primary',
        success: 'text-[var(--success)]',
        warning: 'text-[var(--warn)]',
        muted: 'bg-muted text-muted-foreground',
        destructive: 'text-destructive',
        info: 'text-[var(--info)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

const badgeBackground: Record<NonNullable<VariantProps<typeof badgeVariants>['variant']>, string> = {
  default: '',
  success: 'var(--success-soft)',
  warning: 'var(--warn-soft)',
  muted: '',
  destructive: 'var(--danger-soft)',
  info: 'var(--info-soft)',
}

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant = 'default', style, ...props }: BadgeProps) {
  const bg = badgeBackground[variant ?? 'default']
  return (
    <span
      className={cn(badgeVariants({ variant }), className)}
      style={bg ? { background: bg, ...style } : style}
      {...props}
    />
  )
}
