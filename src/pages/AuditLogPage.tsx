import { useState } from 'react'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import { Badge } from '@/components/ui/Badge'
import { Pagination } from '@/components/ui/Pagination'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { FilterBar } from '@/components/ui/FilterBar'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Label } from '@/components/ui/Label'
import { useAuditLogs } from '@/services/auditLogs'
import type { AuditLogFilters } from '@/services/auditLogs'
import { AUDIT_ACTION_LABELS } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import type { AuditAction } from '@/types/database'

const PAGE_SIZE = 20

const TABLE_OPTIONS = [
  'employees',
  'areas',
  'rate_config',
  'pay_periods',
  'shift_logs',
  'tip_pools',
  'distributions',
] as const

const AUDIT_BADGE_VARIANT: Record<
  AuditAction,
  'success' | 'info' | 'destructive'
> = {
  create: 'success',
  update: 'info',
  delete: 'destructive',
}

interface FilterState {
  table_name: string
  actor_id: string
  from: string
  to: string
}

export default function AuditLogPage() {
  const [filters, setFilters] = useState<FilterState>({
    table_name: '',
    actor_id: '',
    from: '',
    to: '',
  })
  const [page, setPage] = useState(1)

  const queryFilters: AuditLogFilters = {
    page,
    pageSize: PAGE_SIZE,
    ...(filters.table_name ? { table_name: filters.table_name } : {}),
    ...(filters.actor_id.trim() ? { actor_id: filters.actor_id.trim() } : {}),
    ...(filters.from ? { from: filters.from } : {}),
    ...(filters.to ? { to: filters.to + 'T23:59:59.999Z' } : {}),
  }

  const { data, isLoading } = useAuditLogs(queryFilters)

  const logs = data?.data ?? []
  const totalCount = data?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  function handleFilterChange(key: keyof FilterState, value: string) {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setPage(1)
  }

  const filterSelectClassName = 'field-select w-auto min-w-[10rem]'

  return (
    <PageLayout>
      <PageHeader
        title="Audit Log"
        description="Track changes across employees, areas, pay periods, and distributions"
      />

      <FilterBar>
        <Select
          aria-label="Filter by table"
          value={filters.table_name}
          onChange={(e) => handleFilterChange('table_name', e.target.value)}
          className={filterSelectClassName}
        >
          <option value="">All Tables</option>
          {TABLE_OPTIONS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>

        <Input
          type="text"
          aria-label="Filter by actor ID"
          placeholder="Actor ID"
          value={filters.actor_id}
          onChange={(e) => handleFilterChange('actor_id', e.target.value)}
          className="w-56"
        />

        <div className="flex items-center gap-2">
          <Label htmlFor="audit-from" className="text-muted-foreground">
            From
          </Label>
          <Input
            id="audit-from"
            type="date"
            value={filters.from}
            onChange={(e) => handleFilterChange('from', e.target.value)}
            className="w-auto"
          />
        </div>

        <div className="flex items-center gap-2">
          <Label htmlFor="audit-to" className="text-muted-foreground">
            To
          </Label>
          <Input
            id="audit-to"
            type="date"
            value={filters.to}
            onChange={(e) => handleFilterChange('to', e.target.value)}
            className="w-auto"
          />
        </div>
      </FilterBar>

      {isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : logs.length === 0 ? (
        <EmptyState message="No audit log entries found for the selected filters." />
      ) : (
        <>
          <DataTable aria-label="Audit log entries">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Table</th>
                <th>Record ID</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap text-muted-foreground">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="font-medium">
                    {log.profiles?.full_name ?? (
                      <span className="font-normal text-muted-foreground">{log.actor_id}</span>
                    )}
                  </td>
                  <td>
                    <Badge variant={AUDIT_BADGE_VARIANT[log.action]}>
                      {AUDIT_ACTION_LABELS[log.action]}
                    </Badge>
                  </td>
                  <td className="font-mono text-xs">{log.table_name}</td>
                  <td className="max-w-[180px] truncate font-mono text-xs text-muted-foreground">
                    {log.record_id}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>

          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={totalCount}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </>
      )}
    </PageLayout>
  )
}
