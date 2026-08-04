import { useState, useMemo, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { UserPlus, Upload, Pencil, Archive } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/Badge'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import { Pagination } from '@/components/ui/Pagination'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { FilterBar } from '@/components/ui/FilterBar'
import { Select } from '@/components/ui/Select'
import { IconButton } from '@/components/ui/IconButton'
import EmployeeForm from '@/components/EmployeeForm'
import CSVImportDialog from '@/components/CSVImportDialog'
import { useEmployees, useUpdateEmployee } from '@/services/employees'
import { useAreas } from '@/services/areas'
import { useToast } from '@/hooks/useToast'
import { EMPLOYMENT_TYPE_LABELS } from '@/lib/constants'
import type { Employee, EmploymentType } from '@/types/database'

const PAGE_SIZE = 10

interface Filters {
  area_id: string
  employment_type: string
  is_active: string
}

interface LocationState {
  openCreateForm?: boolean
  editEmployeeId?: string
}

export default function EmployeeListPage() {
  const toast = useToast()
  const location = useLocation()
  const locationState = location.state as LocationState | null

  const [filters, setFilters] = useState<Filters>({
    area_id: '',
    employment_type: '',
    is_active: 'true',
  })
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editEmployee, setEditEmployee] = useState<Employee | undefined>(undefined)
  const [csvOpen, setCsvOpen] = useState(false)
  const [archiveTarget, setArchiveTarget] = useState<Employee | null>(null)

  const { data: areas = [] } = useAreas()
  const queryFilters = useMemo(() => {
    const f: { area_id?: string; employment_type?: EmploymentType; is_active?: boolean } = {}
    if (filters.area_id) f.area_id = filters.area_id
    if (filters.employment_type) f.employment_type = filters.employment_type as EmploymentType
    if (filters.is_active !== 'all') f.is_active = filters.is_active === 'true'
    return f
  }, [filters])

  const { data: employees = [], isLoading } = useEmployees(queryFilters)
  const updateEmployee = useUpdateEmployee()

  const totalPages = Math.max(1, Math.ceil(employees.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginatedEmployees = employees.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )

  function openCreate() {
    setEditEmployee(undefined)
    setFormOpen(true)
  }

  function openEdit(emp: Employee) {
    setEditEmployee(emp)
    setFormOpen(true)
  }

  function closeForm() {
    setFormOpen(false)
    setEditEmployee(undefined)
  }

  useEffect(() => {
    if (locationState?.openCreateForm) {
      openCreate()
      window.history.replaceState({}, document.title)
    }
  }, [locationState?.openCreateForm])

  useEffect(() => {
    if (locationState?.editEmployeeId && employees.length > 0) {
      const emp = employees.find((e) => e.id === locationState.editEmployeeId)
      if (emp) openEdit(emp)
      window.history.replaceState({}, document.title)
    }
  }, [locationState?.editEmployeeId, employees])

  function handleFilterChange(key: keyof Filters, value: string) {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setPage(1)
  }

  async function handleArchiveConfirm() {
    if (!archiveTarget) return
    try {
      await updateEmployee.mutateAsync({ id: archiveTarget.id, is_active: false })
      toast.success(`${archiveTarget.full_name} archived`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to archive employee')
    } finally {
      setArchiveTarget(null)
    }
  }

  function getAreaName(area_id: string) {
    return areas.find((a) => a.id === area_id)?.name ?? '—'
  }

  const filterSelectClassName =
    'field-select w-auto min-w-[10rem]'

  return (
    <PageLayout>
      <PageHeader
        title="Employees"
        description="Manage staff, areas, and employment types"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setCsvOpen(true)}>
              <Upload className="mr-1.5 size-4" />
              Import CSV
            </Button>
            <Button size="sm" onClick={openCreate}>
              <UserPlus className="mr-1.5 size-4" />
              Add Employee
            </Button>
          </>
        }
      />

      <FilterBar>
        <Select
          aria-label="Filter by area"
          value={filters.area_id}
          onChange={(e) => handleFilterChange('area_id', e.target.value)}
          className={filterSelectClassName}
        >
          <option value="">All Areas</option>
          {areas.map((area) => (
            <option key={area.id} value={area.id}>
              {area.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by employment type"
          value={filters.employment_type}
          onChange={(e) => handleFilterChange('employment_type', e.target.value)}
          className={filterSelectClassName}
        >
          <option value="">All Types</option>
          {Object.entries(EMPLOYMENT_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by status"
          value={filters.is_active}
          onChange={(e) => handleFilterChange('is_active', e.target.value)}
          className={filterSelectClassName}
        >
          <option value="all">All Statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </Select>
      </FilterBar>

      {isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : employees.length === 0 ? (
        <EmptyState
          message="No employees found. Add your first employee to get started."
          ctaLabel="Add Employee"
          onAction={openCreate}
        />
      ) : (
        <>
          <DataTable aria-label="Employees">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Area</th>
                <th>Type</th>
                <th>Leader</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedEmployees.map((emp) => (
                <tr key={emp.id}>
                  <td className="font-medium">{emp.full_name}</td>
                  <td className="text-muted-foreground">{emp.email ?? '—'}</td>
                  <td>{getAreaName(emp.area_id)}</td>
                  <td>{EMPLOYMENT_TYPE_LABELS[emp.employment_type]}</td>
                  <td>
                    {emp.is_leader ? (
                      <Badge variant="warning">Leader</Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td>
                    <Badge variant={emp.is_active ? 'success' : 'muted'}>
                      {emp.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-1">
                      <IconButton
                        aria-label={`Edit ${emp.full_name}`}
                        onClick={() => openEdit(emp)}
                      >
                        <Pencil className="size-4" />
                      </IconButton>
                      {emp.is_active && (
                        <IconButton
                          aria-label={`Archive ${emp.full_name}`}
                          danger
                          onClick={() => setArchiveTarget(emp)}
                        >
                          <Archive className="size-4" />
                        </IconButton>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>

          <Pagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={employees.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </>
      )}

      <EmployeeForm open={formOpen} onClose={closeForm} employee={editEmployee} />
      <CSVImportDialog open={csvOpen} onClose={() => setCsvOpen(false)} />
      <ConfirmDialog
        open={!!archiveTarget}
        title={`Archive ${archiveTarget?.full_name ?? 'employee'}?`}
        description="This employee will be excluded from future distributions. All historical records are preserved."
        confirmLabel="Archive"
        cancelLabel="Cancel"
        onConfirm={handleArchiveConfirm}
        onCancel={() => setArchiveTarget(null)}
      />
    </PageLayout>
  )
}
