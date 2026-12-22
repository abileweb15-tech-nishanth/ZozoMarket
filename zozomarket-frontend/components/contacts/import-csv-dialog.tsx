'use client'

import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { TagSelect } from '@/components/app/tag-select'
import { api, type WorkspaceTag } from '@/lib/api'
import { cn } from '@/lib/utils'

const MAX_CSV_BYTES = 20 * 1024 * 1024 // 20 MB (matches backend MAX_CSV_BYTES)
const MAX_IMPORT_ROWS = 100_000 // matches backend MAX_IMPORT_ROWS

type StandardTarget = 'email' | 'name' | 'first_name' | 'last_name' | 'tags' | 'status' | 'source' | 'custom' | 'skip'

type ColumnMapEntry = {
  header: string
  target: StandardTarget
  customKey: string
  autoMatched: boolean
}

type ParsedPreview = {
  headers: string[]
  sampleRows: string[][]
  totalRows: number
}

type ImportSummary = {
  created: number
  updated: number
  skipped: number
  errors: Array<{ line: number; email: string; error: string }>
}

const TARGET_OPTIONS: Array<{ value: StandardTarget; label: string }> = [
  { value: 'email', label: 'Email (Required)' },
  { value: 'name', label: 'Full Name' },
  { value: 'first_name', label: 'First Name' },
  { value: 'last_name', label: 'Last Name' },
  { value: 'tags', label: 'Tags' },
  { value: 'status', label: 'Subscription Status' },
  { value: 'source', label: 'Source' },
  { value: 'custom', label: 'Custom Attribute' },
  { value: 'skip', label: 'Skip / Do not import' },
]

const SINGLE_USE_TARGETS = new Set<StandardTarget>([
  'email',
  'name',
  'first_name',
  'last_name',
  'tags',
  'status',
  'source',
])

function normalizeAttrKey(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64)
}

function guessTarget(header: string): { target: StandardTarget; autoMatched: boolean } {
  const norm = header.trim().toLowerCase().replace(/[\s_-]+/g, ' ')
  if (['email', 'e mail', 'email address', 'mail', 'emailaddress'].includes(norm)) {
    return { target: 'email', autoMatched: true }
  }
  if (['name', 'full name', 'fullname', 'contact name'].includes(norm)) {
    return { target: 'name', autoMatched: true }
  }
  if (['first name', 'firstname', 'fname', 'given name'].includes(norm)) {
    return { target: 'first_name', autoMatched: true }
  }
  if (['last name', 'lastname', 'lname', 'surname', 'family name'].includes(norm)) {
    return { target: 'last_name', autoMatched: true }
  }
  if (['tags', 'tag', 'labels', 'label', 'groups', 'group'].includes(norm)) {
    return { target: 'tags', autoMatched: true }
  }
  if (['status', 'subscription', 'subscription status', 'opt in', 'optin'].includes(norm)) {
    return { target: 'status', autoMatched: true }
  }
  if (['source', 'lead source', 'channel', 'origin'].includes(norm)) {
    return { target: 'source', autoMatched: true }
  }
  return { target: 'custom', autoMatched: false }
}

/** RFC-4180 aware CSV parser that extracts headers, first N sample rows, and total row count. */
function parseCsvPreview(text: string, maxSamples = 3): ParsedPreview {
  const cleaned = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let totalDataRows = 0
  let headerDone = false

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field.trim())
      field = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && cleaned[i + 1] === '\n') i += 1
      row.push(field.trim())
      field = ''
      const hasContent = row.some((c) => c.length > 0)
      if (hasContent) {
        if (!headerDone) {
          rows.push(row)
          headerDone = true
        } else {
          totalDataRows += 1
          if (rows.length <= maxSamples) {
            rows.push(row)
          }
        }
      }
      row = []
    } else {
      field += ch
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim())
    const hasContent = row.some((c) => c.length > 0)
    if (hasContent) {
      if (!headerDone) {
        rows.push(row)
      } else {
        totalDataRows += 1
        if (rows.length <= maxSamples) {
          rows.push(row)
        }
      }
    }
  }

  const headers = (rows[0] ?? []).filter((h) => h.length > 0)
  return {
    headers,
    sampleRows: rows.slice(1, maxSamples + 1),
    totalRows: totalDataRows,
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

type ImportCsvDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceTags: WorkspaceTag[]
  onTagsChanged: (tags: WorkspaceTag[]) => void
  onImported: () => void
}

export function ImportCsvDialog({
  open,
  onOpenChange,
  workspaceTags,
  onTagsChanged,
  onImported,
}: ImportCsvDialogProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [step, setStep] = useState<'upload' | 'map' | 'summary'>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<ParsedPreview | null>(null)
  const [columns, setColumns] = useState<ColumnMapEntry[]>([])
  const [defaultTags, setDefaultTags] = useState<string[]>([])
  const [updateExisting, setUpdateExisting] = useState(true)
  const [consentChecked, setConsentChecked] = useState(true)
  const [dragging, setDragging] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [summary, setSummary] = useState<ImportSummary | null>(null)

  const reset = () => {
    setStep('upload')
    setFile(null)
    setPreview(null)
    setColumns([])
    setDefaultTags([])
    setUpdateExisting(true)
    setConsentChecked(true)
    setDragging(false)
    setParsing(false)
    setSubmitting(false)
    setFileError(null)
    setSummary(null)
  }

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      reset()
    }
    onOpenChange(nextOpen)
  }

  const processSelectedFile = async (selected: File | null) => {
    setFileError(null)
    if (!selected) return

    const lowerName = selected.name.toLowerCase()
    if (!lowerName.endsWith('.csv') && selected.type !== 'text/csv') {
      setFileError('Only UTF-8 .csv files are supported.')
      return
    }
    if (selected.size === 0) {
      setFileError('This CSV file is empty.')
      return
    }
    if (selected.size > MAX_CSV_BYTES) {
      setFileError(`File size (${formatBytes(selected.size)}) exceeds the 20 MB maximum limit.`)
      return
    }

    setParsing(true)
    try {
      const text = await selected.text()
      const parsed = parseCsvPreview(text, 3)
      if (parsed.headers.length === 0) {
        setFileError('No column headers were found in this CSV file.')
        return
      }
      if (parsed.totalRows === 0) {
        setFileError('This CSV file has headers but no contact rows.')
        return
      }
      if (parsed.totalRows > MAX_IMPORT_ROWS) {
        setFileError(
          `CSV contains ${parsed.totalRows.toLocaleString()} rows, which exceeds the ${MAX_IMPORT_ROWS.toLocaleString()} row limit.`,
        )
        return
      }

      const usedTargets = new Set<StandardTarget>()
      const mapped: ColumnMapEntry[] = parsed.headers.map((header) => {
        const guess = guessTarget(header)
        let target = guess.target
        let autoMatched = guess.autoMatched
        if (SINGLE_USE_TARGETS.has(target)) {
          if (usedTargets.has(target)) {
            target = 'custom'
            autoMatched = false
          } else {
            usedTargets.add(target)
          }
        }
        return {
          header,
          target,
          customKey: normalizeAttrKey(header) || 'attribute',
          autoMatched,
        }
      })

      setFile(selected)
      setPreview(parsed)
      setColumns(mapped)
      setStep('map')
    } catch {
      setFileError('Could not read the CSV file. Make sure it is UTF-8 encoded.')
    } finally {
      setParsing(false)
    }
  }

  const updateColumnTarget = (index: number, nextTarget: StandardTarget) => {
    setColumns((prev) =>
      prev.map((col, idx) => {
        if (idx === index) {
          return { ...col, target: nextTarget, autoMatched: false }
        }
        // Prevent duplicate mappings for single-value standard fields
        if (SINGLE_USE_TARGETS.has(nextTarget) && col.target === nextTarget) {
          return { ...col, target: 'skip', autoMatched: false }
        }
        return col
      }),
    )
  }

  const updateCustomKey = (index: number, nextKey: string) => {
    setColumns((prev) =>
      prev.map((col, idx) => (idx === index ? { ...col, customKey: nextKey } : col)),
    )
  }

  const hasEmailMapped = useMemo(
    () => columns.some((c) => c.target === 'email'),
    [columns],
  )

  const mappedCount = useMemo(
    () => columns.filter((c) => c.target !== 'skip').length,
    [columns],
  )

  const handleImport = async () => {
    if (!file || !hasEmailMapped) {
      toast.error('Please map a CSV column to Email before importing.')
      return
    }
    if (!consentChecked) {
      toast.error('Please confirm that these contacts have opted in to receive email.')
      return
    }

    const mappingPayload: Record<string, string> = {}
    for (const col of columns) {
      if (col.target === 'skip') {
        mappingPayload[col.header] = 'skip'
      } else if (col.target === 'custom') {
        const cleanKey = normalizeAttrKey(col.customKey || col.header)
        mappingPayload[col.header] = cleanKey ? `attr:${cleanKey}` : 'skip'
      } else {
        mappingPayload[col.header] = col.target
      }
    }

    setSubmitting(true)
    try {
      const res = await api.contacts.importCsv(file, {
        mapping: mappingPayload,
        tags: defaultTags,
        updateExisting,
      })
      setSummary({
        created: res.created,
        updated: res.updated,
        skipped: res.skipped,
        errors: res.errors ?? [],
      })
      setStep('summary')
      onImported()
      toast.success(`Imported ${res.created} new, updated ${res.updated}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className={cn(
          'flex max-h-[88vh] flex-col gap-4 overflow-hidden',
          step === 'map' ? 'sm:max-w-3xl' : 'sm:max-w-lg',
        )}
      >
        <DialogHeader className="shrink-0 pr-6">
          <DialogTitle>
            {step === 'upload' && 'Import contacts from CSV'}
            {step === 'map' && 'Map CSV columns'}
            {step === 'summary' && 'Import complete'}
          </DialogTitle>
          <DialogDescription>
            {step === 'upload' &&
              'Upload a UTF-8 CSV file. Next, you can map each CSV column to contact fields or custom attributes.'}
            {step === 'map' &&
              'Match each column from your CSV to a ZozoMarket contact field. Sample values are shown from your file.'}
            {step === 'summary' && 'Your CSV import has finished processing.'}
          </DialogDescription>
        </DialogHeader>

        {/* Step indicator */}
        <div className="flex shrink-0 items-center gap-2 text-xs">
          {[
            { id: 'upload', label: '1. Upload CSV' },
            { id: 'map', label: '2. Map Fields' },
            { id: 'summary', label: '3. Summary' },
          ].map((s, idx) => {
            const active = step === s.id
            const done =
              (s.id === 'upload' && step !== 'upload') ||
              (s.id === 'map' && step === 'summary')
            return (
              <div key={s.id} className="flex items-center gap-2">
                {idx > 0 && <span className="text-muted-foreground/50">/</span>}
                <span
                  className={cn(
                    'rounded-md px-2 py-0.5 font-medium',
                    active && 'bg-primary/10 text-primary',
                    done && 'text-foreground',
                    !active && !done && 'text-muted-foreground',
                  )}
                >
                  {s.label}
                </span>
              </div>
            )
          })}
        </div>

        {/* Step 1: Upload & Limits */}
        {step === 'upload' && (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-0.5">
            {/* File limits bar */}
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/40 p-2.5 text-xs">
              <div>
                <p className="text-muted-foreground">Max file size</p>
                <p className="font-semibold text-foreground">20 MB</p>
              </div>
              <div>
                <p className="text-muted-foreground">Row limit</p>
                <p className="font-semibold text-foreground">100,000 rows</p>
              </div>
              <div>
                <p className="text-muted-foreground">Format</p>
                <p className="font-semibold text-foreground">UTF-8 (.csv)</p>
              </div>
            </div>

            {/* Drag and drop zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragging(false)
                void processSelectedFile(e.dataTransfer.files?.[0] ?? null)
              }}
              onClick={() => inputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  inputRef.current?.click()
                }
              }}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors',
                dragging
                  ? 'border-primary bg-primary/5'
                  : 'border-border bg-muted/20 hover:border-primary/50 hover:bg-muted/40',
              )}
            >
              <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Upload className="size-5" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  {parsing ? 'Reading CSV file…' : 'Drop your CSV file here or click to browse'}
                </p>
                <p className="text-xs text-muted-foreground">
                  Must contain an email column. Extra columns can be saved as custom attributes.
                </p>
              </div>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv"
                aria-label="CSV file"
                className="hidden"
                onChange={(e) => {
                  const chosen = e.target.files?.[0] ?? null
                  e.target.value = ''
                  void processSelectedFile(chosen)
                }}
              />
            </div>

            {fileError && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{fileError}</span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label>Apply tags to all imported contacts (optional)</Label>
              <TagSelect
                mode="multi"
                tags={workspaceTags}
                onTagsChanged={onTagsChanged}
                value={defaultTags}
                onChange={setDefaultTags}
                placeholder="Select existing tags or type to create…"
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={updateExisting}
                onChange={(e) => setUpdateExisting(e.target.checked)}
                className="mt-0.5 size-4 accent-[var(--primary)]"
              />
              <span>
                Update existing contacts matching by email. Unsubscribed contacts are never resubscribed.
              </span>
            </label>
          </div>
        )}

        {/* Step 2: Field Mapping */}
        {step === 'map' && file && preview && (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
            {/* File metadata bar */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="size-4 shrink-0 text-primary" />
                <span className="truncate font-medium text-foreground">{file.name}</span>
                <span className="text-muted-foreground">•</span>
                <span className="text-muted-foreground">{formatBytes(file.size)}</span>
                <span className="text-muted-foreground">•</span>
                <span className="font-medium text-foreground">
                  {preview.totalRows.toLocaleString()} {preview.totalRows === 1 ? 'row' : 'rows'}
                </span>
                <span className="text-muted-foreground">•</span>
                <span className="text-muted-foreground">
                  {mappedCount}/{columns.length} columns mapped
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs text-muted-foreground"
                onClick={() => {
                  setStep('upload')
                  setFile(null)
                  setPreview(null)
                  setColumns([])
                }}
              >
                <X className="size-3.5" /> Change file
              </Button>
            </div>

            {!hasEmailMapped && (
              <div className="flex shrink-0 items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>Map at least one column to Email (Required) to continue.</span>
              </div>
            )}

            {/* Mapping Table */}
            <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-border bg-muted/80 backdrop-blur-xs">
                  <tr>
                    <th className="px-3 py-2 font-semibold text-foreground">CSV Column</th>
                    <th className="px-3 py-2 font-semibold text-foreground">Sample Values</th>
                    <th className="px-3 py-2 font-semibold text-foreground">Map to Contact Field</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {columns.map((col, idx) => {
                    const samples = preview.sampleRows
                      .map((r) => r[idx] || '')
                      .filter((v) => v.length > 0)
                      .slice(0, 3)
                    return (
                      <tr
                        key={`${col.header}-${idx}`}
                        className={cn(col.target === 'skip' && 'opacity-55')}
                      >
                        <td className="px-3 py-2.5 align-top">
                          <div className="font-medium text-foreground">{col.header}</div>
                          {col.autoMatched && (
                            <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                              Auto-matched
                            </span>
                          )}
                        </td>
                        <td className="max-w-[220px] px-3 py-2.5 align-top text-muted-foreground">
                          {samples.length > 0 ? (
                            <div className="flex flex-col gap-0.5">
                              {samples.map((val, sIdx) => (
                                <span key={sIdx} className="truncate" title={val}>
                                  {val}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="italic text-muted-foreground/70">Empty in sample rows</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <div className="flex flex-col gap-1.5">
                            <select
                              aria-label={`Map column ${col.header}`}
                              value={col.target}
                              onChange={(e) =>
                                updateColumnTarget(idx, e.target.value as StandardTarget)
                              }
                              className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                            >
                              {TARGET_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            {col.target === 'custom' && (
                              <Input
                                aria-label={`Custom attribute key for ${col.header}`}
                                value={col.customKey}
                                onChange={(e) => updateCustomKey(idx, e.target.value)}
                                placeholder="attribute_key"
                                className="h-7 text-xs"
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <label className="flex shrink-0 items-start gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 size-4 accent-[var(--primary)]"
              />
              <span>
                I confirm these contacts have given explicit permission to receive marketing emails.
              </span>
            </label>
          </div>
        )}

        {/* Step 3: Import Summary */}
        {step === 'summary' && summary && (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3.5">
              <CheckCircle2 className="size-6 shrink-0 text-primary" />
              <div>
                <p className="text-sm font-semibold text-foreground">CSV import finished</p>
                <p className="text-xs text-muted-foreground">
                  Your audience list and segments have been updated.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-lg border border-border bg-card p-3">
                <p className="text-lg font-semibold text-foreground tabular-nums">
                  {summary.created.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground">New contacts</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-3">
                <p className="text-lg font-semibold text-foreground tabular-nums">
                  {summary.updated.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground">Updated</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-3">
                <p className="text-lg font-semibold text-foreground tabular-nums">
                  {summary.skipped.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground">Skipped</p>
              </div>
            </div>

            {summary.errors.length > 0 && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                <p className="mb-1.5 text-xs font-semibold text-destructive">
                  {summary.errors.length} row(s) had validation issues and were skipped:
                </p>
                <div className="max-h-36 space-y-1 overflow-y-auto text-xs text-muted-foreground">
                  {summary.errors.map((err, i) => (
                    <div key={i}>
                      Line {err.line} ({err.email || 'blank'}): {err.error}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="shrink-0">
          {step === 'upload' && (
            <>
              <Button type="button" variant="outline" onClick={() => handleClose(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!file || parsing}
                onClick={() => setStep('map')}
              >
                Next: Map fields <ArrowRight className="size-3.5" />
              </Button>
            </>
          )}
          {step === 'map' && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setStep('upload')}
              >
                <ArrowLeft className="size-3.5" /> Back
              </Button>
              <Button
                type="button"
                disabled={!hasEmailMapped || !consentChecked || submitting}
                onClick={() => void handleImport()}
              >
                {submitting
                  ? 'Importing…'
                  : `Import ${preview?.totalRows.toLocaleString() ?? ''} contacts`}
              </Button>
            </>
          )}
          {step === 'summary' && (
            <Button type="button" onClick={() => handleClose(false)}>
              Done
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
