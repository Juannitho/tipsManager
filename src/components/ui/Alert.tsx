import { cn } from '@/lib/utils'

const variantClass = {
  error: 'alert-error',
  warn: 'alert-warn',
  info: 'alert-info',
  success: 'alert-success',
} as const

interface AlertProps {
  variant?: keyof typeof variantClass
  children: React.ReactNode
  className?: string
}

export function Alert({ variant = 'error', children, className }: AlertProps) {
  return (
    <div className={cn('alert', variantClass[variant], className)} role="alert">
      {children}
    </div>
  )
}
