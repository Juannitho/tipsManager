import { useMutation, type UseMutationOptions } from '@tanstack/react-query'
import { useToast } from '@/hooks/useToast'

export function getErrorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  if (err instanceof Error) return err.message
  if (
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof (err as { message: unknown }).message === 'string'
  ) {
    return (err as { message: string }).message
  }
  return fallback
}

export function useMutationWithToast<TData, TError = Error, TVariables = void, TContext = unknown>(
  options: UseMutationOptions<TData, TError, TVariables, TContext> & {
    successMessage?: string | ((data: TData, variables: TVariables) => string)
    errorMessage?: string | ((err: TError) => string)
  },
) {
  const toast = useToast()
  const { successMessage, errorMessage, onSuccess, onError, ...rest } = options

  return useMutation({
    ...rest,
    onSuccess: (data, variables, onMutateResult, context) => {
      if (successMessage) {
        const message =
          typeof successMessage === 'function'
            ? successMessage(data, variables)
            : successMessage
        toast.success(message)
      }
      onSuccess?.(data, variables, onMutateResult, context)
    },
    onError: (err, variables, onMutateResult, context) => {
      const message =
        typeof errorMessage === 'function'
          ? errorMessage(err)
          : errorMessage ?? getErrorMessage(err)
      toast.error(message)
      onError?.(err, variables, onMutateResult, context)
    },
  })
}
