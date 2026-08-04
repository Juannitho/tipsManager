import { cn } from '@/lib/utils'

export const fieldInputClassName = 'field-input'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export function Input({ className, type = 'text', ...props }: InputProps) {
  return <input type={type} className={cn(fieldInputClassName, className)} {...props} />
}
