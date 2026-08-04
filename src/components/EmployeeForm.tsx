import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { FormField } from '@/components/ui/FormField'
import { IconButton } from '@/components/ui/IconButton'
import { useAreas } from '@/services/areas'
import { useCreateEmployee, useUpdateEmployee } from '@/services/employees'
import { useToast } from '@/hooks/useToast'
import type { Employee } from '@/types/database'

const employeeSchema = z.object({
  full_name: z.string().min(1, 'Full name is required'),
  email: z.string().email('Invalid email address').or(z.literal('')).optional(),
  phone: z.string().optional(),
  employment_type: z.enum(['full_time', 'part_time', 'casual'], {
    required_error: 'Employment type is required',
  }),
  area_id: z.string().min(1, 'Area is required'),
  is_leader: z.boolean(),
})

type EmployeeFormValues = z.infer<typeof employeeSchema>

interface EmployeeFormProps {
  open: boolean
  onClose: () => void
  employee?: Employee
}

export default function EmployeeForm({ open, onClose, employee }: EmployeeFormProps) {
  const isEdit = !!employee
  const toast = useToast()
  const { data: areas = [] } = useAreas()
  const createEmployee = useCreateEmployee()
  const updateEmployee = useUpdateEmployee()

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      full_name: '',
      email: '',
      phone: '',
      employment_type: 'full_time',
      area_id: '',
      is_leader: false,
    },
  })

  // Populate form when editing
  useEffect(() => {
    if (employee) {
      reset({
        full_name: employee.full_name,
        email: employee.email ?? '',
        phone: employee.phone ?? '',
        employment_type: employee.employment_type,
        area_id: employee.area_id,
        is_leader: employee.is_leader,
      })
    } else {
      reset({
        full_name: '',
        email: '',
        phone: '',
        employment_type: 'full_time',
        area_id: '',
        is_leader: false,
      })
    }
  }, [employee, reset, open])

  const isLeader = watch('is_leader')

  async function onSubmit(values: EmployeeFormValues) {
    try {
      const payload = {
        full_name: values.full_name,
        email: values.email || null,
        phone: values.phone || null,
        employment_type: values.employment_type,
        area_id: values.area_id,
        is_leader: values.is_leader,
        is_active: employee?.is_active ?? true,
      }

      if (isEdit) {
        await updateEmployee.mutateAsync({ id: employee.id, ...payload })
        toast.success('Employee updated successfully')
      } else {
        await createEmployee.mutateAsync(payload)
        toast.success('Employee created successfully')
      }
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  if (!open) return null

  return (
    <>
      {/* Backdrop */}
      <div className="modal-backdrop z-40" onClick={onClose} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? 'Edit employee' : 'Add employee'}
        className="sheet-panel"
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="font-display text-base font-semibold">
            {isEdit ? 'Edit Employee' : 'Add Employee'}
          </h2>
          <IconButton onClick={onClose} aria-label="Close panel">
            <X className="size-5" />
          </IconButton>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-1 flex-col overflow-y-auto"
          noValidate
        >
          <div className="flex flex-col gap-5 px-6 py-6">
            <FormField
              label="Full Name"
              htmlFor="full_name"
              required
              error={errors.full_name?.message}
            >
              <Input
                id="full_name"
                type="text"
                autoComplete="name"
                aria-invalid={!!errors.full_name}
                aria-describedby={errors.full_name ? 'full_name-error' : undefined}
                {...register('full_name')}
              />
            </FormField>

            <FormField label="Email" htmlFor="email" error={errors.email?.message}>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? 'email-error' : undefined}
                {...register('email')}
              />
            </FormField>

            <FormField label="Phone" htmlFor="phone">
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                {...register('phone')}
              />
            </FormField>

            <FormField
              label="Employment Type"
              htmlFor="employment_type"
              required
              error={errors.employment_type?.message}
            >
              <Select
                id="employment_type"
                aria-invalid={!!errors.employment_type}
                aria-describedby={errors.employment_type ? 'employment_type-error' : undefined}
                {...register('employment_type')}
              >
                <option value="full_time">Full Time</option>
                <option value="part_time">Part Time</option>
                <option value="casual">Casual</option>
              </Select>
            </FormField>

            <FormField label="Area" htmlFor="area_id" required error={errors.area_id?.message}>
              <Select
                id="area_id"
                aria-invalid={!!errors.area_id}
                aria-describedby={errors.area_id ? 'area_id-error' : undefined}
                {...register('area_id')}
              >
                <option value="">Select an area</option>
                {areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-border bg-[var(--surface-inset)]/50 px-4 py-3">
              <div>
                <p className="text-sm font-medium">Team Leader</p>
                <p className="text-xs text-muted-foreground">
                  Leaders receive a bonus multiplier on distributions
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isLeader}
                onClick={() => setValue('is_leader', !isLeader, { shouldValidate: true })}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
                  isLeader ? 'bg-primary' : 'bg-muted'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block size-5 rounded-full bg-white shadow-sm transition-transform ${
                    isLeader ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-auto flex items-center justify-end gap-3 border-t px-6 py-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Employee'}
            </Button>
          </div>
        </form>
      </div>
    </>
  )
}
