import { X, CheckCircle, AlertCircle } from 'lucide-react'
import { useToastStore, type ToastItem } from '@/stores/toastStore'
import { cn } from '@/lib/utils'

function Toast({ toast }: { toast: ToastItem }) {
  const removeToast = useToastStore((s) => s.removeToast)

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={cn(
        'flex items-start gap-3 rounded-lg border px-4 py-3 shadow-lg text-sm w-80 bg-background',
        toast.variant === 'success'
          ? 'border-green-200 dark:border-green-800'
          : 'border-destructive/30',
      )}
    >
      {toast.variant === 'success' ? (
        <CheckCircle className="mt-0.5 size-4 shrink-0 text-green-600 dark:text-green-400" />
      ) : (
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
      )}
      <p className="flex-1 text-foreground">{toast.message}</p>
      <button
        onClick={() => removeToast(toast.id)}
        aria-label="Dismiss notification"
        className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts)

  if (toasts.length === 0) return null

  return (
    <div
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2"
    >
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} />
      ))}
    </div>
  )
}
