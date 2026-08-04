import { useRef, useState } from 'react'
import Papa from 'papaparse'
import { Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCreateEmployee } from '@/services/employees'
import { useToast } from '@/hooks/useToast'
import { validateCSVImport, type CSVImportRow, type CSVValidationResult } from '@/lib/csvImport'

interface CSVImportDialogProps {
  open: boolean
  onClose: () => void
}

export default function CSVImportDialog({ open, onClose }: CSVImportDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [validation, setValidation] = useState<CSVValidationResult | null>(null)
  const [isImporting, setIsImporting] = useState(false)

  const createEmployee = useCreateEmployee()
  const toast = useToast()

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setFileName(file.name)
    setValidation(null)

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        setValidation(validateCSVImport(results.data))
      },
    })
  }

  async function handleImport() {
    if (!validation || validation.valid.length === 0) return

    setIsImporting(true)
    let successCount = 0
    let errorCount = 0

    for (const row of validation.valid) {
      try {
        await createEmployee.mutateAsync({
          full_name: row.full_name,
          email: row.email ?? null,
          phone: row.phone ?? null,
          employment_type: row.employment_type,
          area_id: row.area_id,
          is_leader: row.is_leader,
          is_active: true,
        })
        successCount++
      } catch {
        errorCount++
      }
    }

    setIsImporting(false)

    if (errorCount === 0) {
      toast.success(`${successCount} employee${successCount !== 1 ? 's' : ''} imported successfully`)
    } else {
      toast.error(`${successCount} imported, ${errorCount} failed`)
    }

    handleClose()
  }

  function handleClose() {
    setFileName(null)
    setValidation(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    onClose()
  }

  if (!open) return null

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/40"
        onClick={handleClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import employees from CSV"
        className="fixed left-1/2 top-1/2 z-50 w-full max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl bg-background shadow-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-base font-semibold">Import Employees from CSV</h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close dialog"
            className="rounded p-1 text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col gap-5 px-6 py-6">
          {/* Expected columns hint */}
          <p className="text-sm text-muted-foreground">
            Expected columns:{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              full_name, email, phone, employment_type, area_id, is_leader
            </code>
            <br />
            Required: <span className="font-medium text-foreground">full_name, employment_type, area_id</span>
          </p>

          {/* File upload */}
          <div>
            <label htmlFor="csv-file" className="text-sm font-medium">
              CSV File
            </label>
            <div className="mt-1.5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 rounded-lg border border-dashed px-4 py-2.5 text-sm text-muted-foreground hover:border-primary hover:text-primary transition-colors"
              >
                <Upload className="size-4" />
                {fileName ?? 'Choose file…'}
              </button>
              {fileName && (
                <button
                  type="button"
                  onClick={() => {
                    setFileName(null)
                    setValidation(null)
                    if (fileInputRef.current) fileInputRef.current.value = ''
                  }}
                  className="text-xs text-muted-foreground hover:text-destructive transition-colors"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              id="csv-file"
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={handleFileChange}
            />
          </div>

          {/* Validation summary */}
          {validation && (
            <div className="rounded-lg border bg-muted/40 p-4 text-sm">
              <p className="font-medium">
                {validation.valid.length} row{validation.valid.length !== 1 ? 's' : ''} valid
                {validation.skipped.length > 0 && (
                  <span className="text-destructive">
                    , {validation.skipped.length} row{validation.skipped.length !== 1 ? 's' : ''} skipped
                  </span>
                )}
              </p>

              {validation.skipped.length > 0 && (
                <ul className="mt-2 max-h-40 overflow-y-auto space-y-1">
                  {validation.skipped.map((s) => (
                    <li key={s.rowNumber} className="text-xs text-muted-foreground">
                      Row {s.rowNumber}: missing <span className="font-medium text-destructive">{s.missingField}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t px-6 py-4">
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleImport}
            disabled={!validation || validation.valid.length === 0 || isImporting}
          >
            {isImporting
              ? 'Importing…'
              : validation
                ? `Import ${validation.valid.length} row${validation.valid.length !== 1 ? 's' : ''}`
                : 'Import'}
          </Button>
        </div>
      </div>
    </>
  )
}
