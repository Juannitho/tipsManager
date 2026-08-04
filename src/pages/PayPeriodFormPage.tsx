import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CalendarPlus } from 'lucide-react'
import {
  useCreatePayPeriod,
  usePayPeriods,
  mapPayPeriodCreateError,
} from '@/services/payPeriods'
import { detectsOverlap } from '@/lib/validators'
import { useToast } from '@/hooks/useToast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/Input'
import { FormField } from '@/components/ui/FormField'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'

const payPeriodSchema = z
  .object({
    label: z.string().min(1, 'Label is required'),
    start_date: z.string().min(1, 'Start date is required'),
    end_date: z.string().min(1, 'End date is required'),
  })
  .refine((data) => data.end_date >= data.start_date, {
    message: 'End date must be on or after the start date',
    path: ['end_date'],
  })

type PayPeriodFormValues = z.infer<typeof payPeriodSchema>

export default function PayPeriodFormPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const createPayPeriod = useCreatePayPeriod()
  const { data: existingPeriods = [] } = usePayPeriods()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PayPeriodFormValues>({
    resolver: zodResolver(payPeriodSchema),
  })

  const onSubmit = (values: PayPeriodFormValues) => {
    if (detectsOverlap(existingPeriods, values)) {
      toast.error('The date range overlaps with an existing pay period.')
      return
    }

    createPayPeriod.mutate(values, {
      onSuccess: () => {
        toast.success('Pay period created successfully')
        navigate('/pay-periods')
      },
      onError: (err) => {
        toast.error(mapPayPeriodCreateError(err))
      },
    })
  }

  return (
    <PageLayout maxWidth="lg">
      <PageHeader
        title="New Pay Period"
        description="Define a date range for logging shifts and distributing tips."
        backTo="/pay-periods"
        backLabel="Back to Pay Periods"
      />

      <form onSubmit={handleSubmit(onSubmit)} className="card-surface space-y-5 p-6" noValidate>
        <FormField label="Label" htmlFor="label" required error={errors.label?.message}>
          <Input
            id="label"
            placeholder="e.g. Week 1 – July 2025"
            aria-invalid={!!errors.label}
            {...register('label')}
          />
        </FormField>

        <FormField
          label="Start Date"
          htmlFor="start_date"
          required
          error={errors.start_date?.message}
        >
          <Input
            id="start_date"
            type="date"
            aria-invalid={!!errors.start_date}
            {...register('start_date')}
          />
        </FormField>

        <FormField label="End Date" htmlFor="end_date" required error={errors.end_date?.message}>
          <Input
            id="end_date"
            type="date"
            aria-invalid={!!errors.end_date}
            {...register('end_date')}
          />
        </FormField>

        <div className="flex items-center gap-3 pt-2">
          <Button type="submit" disabled={createPayPeriod.isPending}>
            <CalendarPlus className="size-4" />
            {createPayPeriod.isPending ? 'Creating…' : 'Create Pay Period'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/pay-periods')}
            disabled={createPayPeriod.isPending}
          >
            Cancel
          </Button>
        </div>
      </form>
    </PageLayout>
  )
}
