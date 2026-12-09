'use client'

import { useState } from 'react'
import { ChevronDown, Download, FileSpreadsheet, FileText, Printer, Table2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { exportReport, type ReportDocument, type ReportFormat } from '@/lib/report-export'
import { cn } from '@/lib/utils'

export function ExportReportMenu({
  getDocument,
  disabled = false,
  label = 'Export Report',
  className,
}: {
  getDocument: () => ReportDocument
  disabled?: boolean
  label?: string
  className?: string
}) {
  const [exporting, setExporting] = useState(false)

  const handleAction = async (format: ReportFormat) => {
    if (exporting || disabled) return
    setExporting(true)
    try {
      const doc = getDocument()
      await exportReport(format, doc)
      if (format === 'pdf') {
        toast.success('Opening PDF print dialog…')
      } else if (format === 'preview') {
        toast.info('Opening printable report preview…')
      } else if (format === 'xlsx') {
        toast.success('Excel workbook exported successfully!')
      } else {
        toast.success('CSV spreadsheet exported successfully!')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to export report')
    } finally {
      setExporting(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        type="button"
        disabled={disabled || exporting}
        className={cn(
          'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring cursor-pointer disabled:pointer-events-none disabled:opacity-50',
          className,
        )}
      >
        <Download className="size-4" aria-hidden />
        {exporting ? 'Exporting…' : label}
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-60 border border-border bg-popover p-1.5 text-popover-foreground shadow-md"
      >
        <DropdownMenuItem
          onClick={() => void handleAction('pdf')}
          className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-muted"
        >
          <FileText className="size-4 shrink-0 text-primary" aria-hidden />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-foreground">Save as PDF Report</span>
            <span className="text-[10px] text-muted-foreground">Executive printable document</span>
          </div>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() => void handleAction('preview')}
          className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-muted"
        >
          <Printer className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-foreground">Print / PDF Preview</span>
            <span className="text-[10px] text-muted-foreground">Preview before saving</span>
          </div>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() => void handleAction('xlsx')}
          className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-muted"
        >
          <Table2 className="size-4 shrink-0 text-indigo-500" aria-hidden />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-foreground">Download Excel Workbook</span>
            <span className="text-[10px] text-muted-foreground">Multi-sheet workbook (.xlsx)</span>
          </div>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() => void handleAction('csv')}
          className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-muted"
        >
          <FileSpreadsheet className="size-4 shrink-0 text-success" aria-hidden />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-foreground">Download CSV Data</span>
            <span className="text-[10px] text-muted-foreground">Spreadsheet format (.csv)</span>
          </div>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
