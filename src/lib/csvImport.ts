import type { EmploymentType } from '@/types/database'

export interface CSVImportRow {
  full_name: string
  email?: string
  phone?: string
  employment_type: EmploymentType
  area_id: string
  is_leader: boolean
}

export interface CSVValidationResult {
  valid: CSVImportRow[]
  skipped: Array<{ rowNumber: number; missingField: string }>
}

const REQUIRED_FIELDS = ['full_name', 'employment_type', 'area_id'] as const

export function validateCSVImport(rows: Record<string, string>[]): CSVValidationResult {
  const valid: CSVImportRow[] = []
  const skipped: Array<{ rowNumber: number; missingField: string }> = []

  rows.forEach((row, index) => {
    const rowNumber = index + 2 // 1-based + header row

    for (const field of REQUIRED_FIELDS) {
      if (!row[field]?.trim()) {
        skipped.push({ rowNumber, missingField: field })
        return
      }
    }

    valid.push({
      full_name: row.full_name.trim(),
      email: row.email?.trim() || undefined,
      phone: row.phone?.trim() || undefined,
      employment_type: row.employment_type.trim() as EmploymentType,
      area_id: row.area_id.trim(),
      is_leader: row.is_leader?.trim().toLowerCase() === 'true',
    })
  })

  return { valid, skipped }
}
