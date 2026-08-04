import { cn } from '@/lib/utils'

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  danger?: boolean
}

export function IconButton({ className, danger, type = 'button', ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      className={cn('icon-btn', danger && 'icon-btn-danger', className)}
      {...props}
    />
  )
}
