import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/Input'
import { FormField } from '@/components/ui/FormField'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { useTipPool, useUpsertTipPool } from '@/services/tipPool'
import { useToast } from '@/hooks/useToast'

const tipPoolSchema = z.object({
  total_amount: z
    .number({ message: 'Total amount is required' })
    .gt(0, 'Total amount must be greater than 0'),
  notes: z.string().optional(),
  currency: z.string().default('AUD'),
})

type TipPoolFormValues = z.infer<typeof tipPoolSchema>

interface TipPoolFormProps {
  payPeriodId: string
  isClosed: boolean
}

export default function TipPoolForm({ payPeriodId, isClosed }: TipPoolFormProps) {
  const toast = useToast()
  const { data: tipPool, isLoading } = useTipPool(payPeriodId)
  const upsertTipPool = useUpsertTipPool()

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TipPoolFormValues>({
    resolver: zodResolver(tipPoolSchema),
    defaultValues: {
      total_amount: undefined,
      notes: '',
      currency: 'AUD',
    },
  })

  // Populate form when existing tip pool data loads
  useEffect(() => {
    if (tipPool) {
      reset({
        total_amount: tipPool.total_amount,
        notes: tipPool.notes ?? '',
        currency: tipPool.currency ?? 'AUD',
      })
    } else {
      reset({
        total_amount: undefined,
        notes: '',
        currency: 'AUD',
      })
    }
  }, [tipPool, reset])

  async function onSubmit(values: TipPoolFormValues) {
    try {
      await upsertTipPool.mutateAsync({
        pay_period_id: payPeriodId,
        total_amount: values.total_amount,
        notes: values.notes || null,
        currency: values.currency,
      })
      toast.success('Tip pool saved successfully')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  if (isLoading) {
    return <LoadingSkeleton rows={4} />
  }

  if (isClosed) {
    return (
      <div className="card-surface flex flex-col gap-5 p-6">
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium text-muted-foreground">Total Amount</p>
          <p className="text-sm">
            {tipPool
              ? `${tipPool.currency} ${tipPool.total_amount.toFixed(2)}`
              : '—'}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium text-muted-foreground">Notes</p>
          <p className="text-sm whitespace-pre-wrap">
            {tipPool?.notes || '—'}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium text-muted-foreground">Currency</p>
          <p className="text-sm">{tipPool?.currency ?? 'AUD'}</p>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="card-surface flex flex-col gap-5 p-6" noValidate>
      <FormField
        label="Total Amount"
        htmlFor="total_amount"
        required
        error={errors.total_amount?.message}
      >
        <Input
          id="total_amount"
          type="number"
          step="0.01"
          min="0.01"
          aria-invalid={!!errors.total_amount}
          aria-describedby={errors.total_amount ? 'total_amount-error' : undefined}
          {...register('total_amount', { valueAsNumber: true })}
        />
      </FormField>

      <FormField label="Notes" htmlFor="notes">
        <textarea id="notes" rows={3} className="field-textarea" {...register('notes')} />
      </FormField>

      <input type="hidden" {...register('currency')} />

      <div className="flex items-center justify-end">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : tipPool ? 'Update Tip Pool' : 'Save Tip Pool'}
        </Button>
      </div>
    </form>
  )
}
