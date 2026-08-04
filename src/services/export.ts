import Papa from 'papaparse'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { DistributionDetailRow } from './history'

/**
 * Serializes distribution rows to a CSV string without triggering a download.
 * Pure function — safe to call in tests and non-browser environments.
 * Validates: Requirements 9.4
 */
export function serializeDistributionCSV(rows: DistributionDetailRow[]): string {
  return Papa.unparse(
    rows.map((r) => ({
      full_name: r.employees?.full_name ?? '',
      area: r.employees?.areas?.name ?? '',
      hours_worked: r.hours_share,
      rate_multiplier: r.rate_multiplier,
      gross_amount: r.gross_amount,
      final_amount: r.final_amount,
    })),
  )
}

/**
 * Exports distribution rows to a CSV file and triggers a browser download.
 * Entirely client-side — no server call required.
 * Validates: Requirements 9.4, 9.6
 */
export function exportDistributionCSV(
  rows: DistributionDetailRow[],
  filename: string,
): void {
  const csv = serializeDistributionCSV(rows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Metadata for the PDF report header.
 */
export interface ReportMeta {
  label: string
  totalAmount: number
  date: string
}

/**
 * Exports distribution rows to a PDF file and triggers a browser download.
 * Entirely client-side — no server call required.
 * Validates: Requirements 9.5, 9.6
 */
export function exportDistributionPDF(
  rows: DistributionDetailRow[],
  meta: ReportMeta,
  filename: string,
): void {
  const doc = new jsPDF()
  doc.text(`Distribution Report — ${meta.label}`, 14, 16)
  doc.text(
    `Total: ${meta.totalAmount.toFixed(2)} AUD  |  Date: ${meta.date}`,
    14,
    24,
  )
  autoTable(doc, {
    startY: 30,
    head: [['Name', 'Area', 'Hours', 'Rate', 'Gross', 'Final']],
    body: rows.map((r) => [
      r.employees?.full_name ?? '',
      r.employees?.areas?.name ?? '',
      r.hours_share,
      r.rate_multiplier,
      r.gross_amount.toFixed(2),
      r.final_amount.toFixed(2),
    ]),
  })
  doc.save(filename)
}
