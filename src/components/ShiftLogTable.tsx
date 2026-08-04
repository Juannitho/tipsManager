import { useState, useEffect } from 'react'
import { Check, X, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { Alert } from '@/components/ui/Alert'
import { useShiftLogs } from '@/services/shiftLogs'
import { useUpsertShiftLog } from '@/services/shiftLogs'
import { useEmployees } from '@/services/employees'
import { useAreas } from '@/services/areas'
import { useShiftLogRealtime } from '@/hooks/useShiftLogRealtime'
import { useToast } from '@/hooks/useToast'
import type { Area, Employee } from '@/types/database'
import type { ShiftLogWithEmployee } from '@/services/shiftLogs'

interface ShiftLogTableProps {
  payPeriodId: string
  isClosed: boolean
}

// ── Per-row editing state ─────────────────────────────────────────────────────

interface RowEditState {
  value: string
  error: string | null
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getHoursForEmployee(
  shiftLogs: ShiftLogWithEmployee[],
  employeeId: string,
): number | null {
  const log = shiftLogs.find((l) => l.employee_id === employeeId)
  return log ? log.hours_worked : null
}

function validateHours(raw: string): string | null {
  const num = parseFloat(raw)
  if (raw.trim() === '' || isNaN(num)) return 'Hours worked is required'
  if (num <= 0) return 'Hours worked must be greater than 0'
  return null
}

// ── Area group row ────────────────────────────────────────────────────────────

interface AreaGroupProps {
  area: Area
  employees: Employee[]
  shiftLogs: ShiftLogWithEmployee[]
  payPeriodId: string
  isClosed: boolean
}

function AreaGroup({ area, employees, shiftLogs, payPeriodId, isClosed }: AreaGroupProps) {
  const toast = useToast()
  const upsertShiftLog = useUpsertShiftLog()

  // Per-employee edit state: employeeId → RowEditState
  const [editStates, setEditStates] = useState<Record<string, RowEditState>>({})
  // Which employee row is currently being edited
  const [editingId, setEditingId] = useState<string | null>(null)

  // When shift logs change externally (realtime), reset any stale edit state
  useEffect(() => {
    setEditingId(null)
    setEditStates({})
  }, [shiftLogs])

  function startEdit(employee: Employee) {
    const currentHours = getHoursForEmployee(shiftLogs, employee.id)
    setEditingId(employee.id)
    setEditStates((prev) => ({
      ...prev,
      [employee.id]: {
        value: currentHours !== null ? String(currentHours) : '',
        error: null,
      },
    }))
  }

  function cancelEdit() {
    setEditingId(null)
    setEditStates((prev) => {
      const next = { ...prev }
      if (editingId) delete next[editingId]
      return next
    })
  }

  function handleChange(employeeId: string, raw: string) {
    const error = validateHours(raw)
    setEditStates((prev) => ({
      ...prev,
      [employeeId]: { value: raw, error },
    }))
  }

  async function handleSave(employee: Employee) {
    const state = editStates[employee.id]
    if (!state) return

    const error = validateHours(state.value)
    if (error) {
      setEditStates((prev) => ({
        ...prev,
        [employee.id]: { ...prev[employee.id], error },
      }))
      return
    }

    const hours = parseFloat(state.value)
    try {
      await upsertShiftLog.mutateAsync({
        employee_id: employee.id,
        pay_period_id: payPeriodId,
        hours_worked: hours,
      })
      toast.success(`Saved ${hours}h for ${employee.full_name}`)
      setEditingId(null)
      setEditStates((prev) => {
        const next = { ...prev }
        delete next[employee.id]
        return next
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save shift log')
    }
  }

  // Area running total: sum of hours for employees in this area
  const areaTotal = employees.reduce((sum, emp) => {
    const hours = getHoursForEmployee(shiftLogs, emp.id)
    return sum + (hours ?? 0)
  }, 0)

  if (employees.length === 0) return null

  return (
    <>
      {/* Area header row */}
      <tr className="bg-muted/50">
        <td
          colSpan={isClosed ? 2 : 3}
          className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          {area.name}
          <span className="ml-2 text-muted-foreground/60">({area.percentage}%)</span>
        </td>
        <td className="px-4 py-2 text-right text-xs font-semibold text-muted-foreground">
          {areaTotal > 0 ? `${areaTotal}h` : '—'}
        </td>
      </tr>

      {/* Employee rows */}
      {employees.map((employee) => {
        const savedHours = getHoursForEmployee(shiftLogs, employee.id)
        const isEditing = editingId === employee.id
        const editState = editStates[employee.id]
        const isSaving = upsertShiftLog.isPending && editingId === employee.id

        return (
          <tr
            key={employee.id}
            className="border-t border-border/50 hover:bg-muted/20 transition-colors"
          >
            {/* Employee name */}
            <td className="px-4 py-3 text-sm font-medium text-foreground">
              {employee.full_name}
            </td>

            {/* Hours worked */}
            <td className="px-4 py-3">
              {isClosed ? (
                // Read-only when pay period is closed
                <span className="text-sm text-foreground">
                  {savedHours !== null ? `${savedHours}h` : <span className="text-muted-foreground">—</span>}
                </span>
              ) : isEditing ? (
                // Inline editable input
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1.5">
                    <div className="relative w-28">
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        value={editState?.value ?? ''}
                        onChange={(e) => handleChange(employee.id, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSave(employee)
                          if (e.key === 'Escape') cancelEdit()
                        }}
                        aria-label={`Hours worked for ${employee.full_name}`}
                        aria-invalid={!!editState?.error}
                        aria-describedby={
                          editState?.error ? `hours-error-${employee.id}` : undefined
                        }
                        autoFocus
                        className="field-input w-28 px-2 py-1 pr-6 text-sm"
                      />
                      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        h
                      </span>
                    </div>
                  </div>
                  {editState?.error && (
                    <p
                      id={`hours-error-${employee.id}`}
                      role="alert"
                      className="text-xs text-destructive"
                    >
                      {editState.error}
                    </p>
                  )}
                </div>
              ) : (
                // Display value (not editing)
                <span
                  className="cursor-pointer text-sm text-foreground hover:text-primary transition-colors"
                  onClick={() => startEdit(employee)}
                  title="Click to edit"
                >
                  {savedHours !== null ? (
                    `${savedHours}h`
                  ) : (
                    <span className="text-muted-foreground italic">Not logged</span>
                  )}
                </span>
              )}
            </td>

            {/* Save / Edit actions — hidden when closed */}
            {!isClosed && (
              <td className="px-4 py-3">
                <div className="flex items-center gap-1">
                  {isEditing ? (
                    <>
                      <Button
                        type="button"
                        size="icon-sm"
                        disabled={isSaving}
                        onClick={() => handleSave(employee)}
                        title="Save"
                        aria-label={`Save hours for ${employee.full_name}`}
                      >
                        <Check className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        disabled={isSaving}
                        onClick={cancelEdit}
                        title="Cancel"
                        aria-label="Cancel edit"
                      >
                        <X className="size-3.5" />
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => startEdit(employee)}
                      title="Edit hours"
                      aria-label={`Edit hours for ${employee.full_name}`}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                  )}
                </div>
              </td>
            )}

            {/* Area subtotal placeholder cell (aligned with area total column) */}
            <td className="px-4 py-3 text-right text-sm text-muted-foreground">
              {savedHours !== null ? `${savedHours}h` : '—'}
            </td>
          </tr>
        )
      })}
    </>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export default function ShiftLogTable({ payPeriodId, isClosed }: ShiftLogTableProps) {
  const { data: shiftLogs = [], isLoading: logsLoading } = useShiftLogs(payPeriodId)
  const { data: employees = [], isLoading: employeesLoading } = useEmployees({ is_active: true })
  const { data: areas = [], isLoading: areasLoading } = useAreas()

  // Subscribe to realtime updates
  useShiftLogRealtime(payPeriodId)

  const isLoading = logsLoading || employeesLoading || areasLoading

  // Group active employees by area
  const employeesByArea: Record<string, Employee[]> = {}
  for (const emp of employees) {
    if (!employeesByArea[emp.area_id]) {
      employeesByArea[emp.area_id] = []
    }
    employeesByArea[emp.area_id].push(emp)
  }

  // Overall total hours
  const overallTotal = shiftLogs.reduce((sum, log) => sum + log.hours_worked, 0)

  // Column count depends on closed state
  const colCount = isClosed ? 3 : 4

  if (isLoading) {
    return <LoadingSkeleton rows={6} />
  }

  if (areas.length === 0 || employees.length === 0) {
    return (
      <div className="empty-state-card py-12">
        <p className="text-sm text-muted-foreground">
          {areas.length === 0
            ? 'No areas configured. Add areas before logging shifts.'
            : 'No active employees found. Add employees before logging shifts.'}
        </p>
      </div>
    )
  }

  return (
    <div className="table-shell overflow-hidden">
      <table className="data-table" aria-label="Shift log table">
        <thead>
          <tr>
            <th className="text-left normal-case">Employee</th>
            <th className="text-left normal-case">Hours Worked</th>
            {!isClosed && (
              <th className="text-left normal-case">
                <span className="sr-only">Actions</span>
              </th>
            )}
            <th className="text-right normal-case">Total</th>
          </tr>
        </thead>
        <tbody>
          {areas.map((area) => {
            const areaEmployees = employeesByArea[area.id] ?? []
            return (
              <AreaGroup
                key={area.id}
                area={area}
                employees={areaEmployees}
                shiftLogs={shiftLogs}
                payPeriodId={payPeriodId}
                isClosed={isClosed}
              />
            )
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-border bg-[var(--surface-inset)]">
            <td colSpan={colCount - 1} className="text-sm font-semibold text-foreground">
              Overall Total
            </td>
            <td className="text-right text-sm font-semibold text-foreground">
              {overallTotal > 0 ? `${overallTotal}h` : '—'}
            </td>
          </tr>
        </tfoot>
      </table>

      {isClosed && (
        <div className="border-t border-border px-4 py-2.5">
          <Alert variant="warn" className="border-0 bg-transparent p-0 text-xs">
            This pay period is closed. Shift logs are read-only.
          </Alert>
        </div>
      )}
    </div>
  )
}
