import { cn } from '@/lib/utils'

interface PageLayoutProps {
  children: React.ReactNode
  className?: string
  maxWidth?: 'none' | 'lg' | '3xl'
}

const maxWidthClass = {
  none: '',
  lg: 'mx-auto max-w-lg',
  '3xl': 'mx-auto max-w-3xl',
} as const

export function PageLayout({
  children,
  className,
  maxWidth = 'none',
}: PageLayoutProps) {
  return (
    <div className={cn('flex flex-col gap-6', maxWidthClass[maxWidth], className)}>
      {children}
    </div>
  )
}
