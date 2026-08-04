import { cn } from '@/lib/utils'

export const fieldSelectClassName = 'field-select'

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {}

export function Select({ className, children, ...props }: SelectProps) {
  return (
    <select className={cn(fieldSelectClassName, className)} {...props}>
      {children}
    </select>
  )
}
