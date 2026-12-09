/**
 * ZozoMarket Unified Report Export Service
 *
 * Single application-wide export engine for PDF, Print Preview, Excel (.xlsx),
 * and CSV reports so every analytics, campaign, and automation report across
 * the platform shares the exact same executive visual theme and formatting.
 */

export type ReportFormat = 'pdf' | 'preview' | 'xlsx' | 'csv'

export type ReportKpiTone = 'amber' | 'emerald' | 'indigo' | 'blue' | 'rose'

export interface ReportKpi {
  label: string
  value: string | number
  detail?: string
  trend?: number
  tone?: ReportKpiTone
}

export type ReportColumnAlign = 'left' | 'right' | 'center'
export type ReportCellTone = 'default' | 'semibold' | 'primary' | 'emerald' | 'muted'

export interface ReportTableColumn {
  header: string
  align?: ReportColumnAlign
  tone?: ReportCellTone
}

export interface ReportTableSection {
  title: string
  /** Worksheet tab name for Excel exports (automatically sanitized to <=31 chars). */
  sheetName?: string
  columns: (string | ReportTableColumn)[]
  rows: (string | number | null | undefined)[][]
  emptyMessage?: string
}

export interface ReportMetaItem {
  label: string
  value: string
}

export interface ReportDocument {
  /** Base filename without extension or date suffix (e.g. "ZozoMarket_Analytics" or "welcome-series-activity"). */
  filenameBase: string
  /** Label shown in the sticky top preview bar (defaults to "Executive Report Preview"). */
  previewBadge?: string
  /** Main document heading (e.g. "ZozoMarket Email Analytics" or "Welcome Series — Automation Activity"). */
  title: string
  /** Subtitle line under the main heading. */
  subtitle?: string
  /** Optional active view badge appended to subtitle. */
  viewLabel?: string
  /** Human-readable generation timestamp (defaults to current locale string). */
  generatedAt?: string
  /** Key/value lines displayed in the top-right metadata card. */
  meta?: ReportMetaItem[]
  /** Executive KPI summary title (defaults to "Executive KPI Summary"). */
  kpiSectionTitle?: string
  /** KPI cards rendered above the data sections. */
  kpis?: ReportKpi[]
  /** Ordered table sections included in PDF, Excel sheets, and CSV blocks. */
  sections: ReportTableSection[]
}

const DEFAULT_KPI_TONES: ReportKpiTone[] = ['amber', 'emerald', 'indigo', 'blue', 'rose']

function normalizeColumn(col: string | ReportTableColumn): ReportTableColumn {
  return typeof col === 'string' ? { header: col, align: 'left', tone: 'default' } : col
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/** Neutralize spreadsheet formula injection (=, +, -, @, tab, CR). */
export function safeSpreadsheetCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return ''
  const str = String(val)
  return ['=', '+', '-', '@', '\t', '\r'].some((ch) => str.startsWith(ch)) ? `'${str}` : str
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const safe = safeSpreadsheetCell(val)
  return `"${safe.replace(/"/g, '""')}"`
}

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function buildFilename(base: string, ext: 'csv' | 'xlsx'): string {
  const clean =
    base
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'ZozoMarket_Report'
  const dateStr = new Date().toISOString().slice(0, 10)
  return clean.endsWith(dateStr) ? `${clean}.${ext}` : `${clean}_${dateStr}.${ext}`
}

function sanitizeSheetName(raw: string, used: Set<string>, fallbackIndex: number): string {
  const cleaned =
    raw
      .replace(/[\\/?*:[\]]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 28) || `Sheet ${fallbackIndex}`
  let candidate = cleaned
  let suffix = 2
  while (used.has(candidate.toLowerCase())) {
    candidate = `${cleaned.slice(0, 25)} (${suffix++})`
  }
  used.add(candidate.toLowerCase())
  return candidate
}

/**
 * Export any ReportDocument as a UTF-8 CSV file (with BOM for Excel compatibility).
 */
export function exportReportToCsv(doc: ReportDocument): void {
  const generatedAt = doc.generatedAt || new Date().toLocaleString()
  const lines: string[] = []
  const pushRow = (cells: (string | number | null | undefined)[]) =>
    lines.push(cells.map(escapeCsvCell).join(','))

  lines.push('ZOZOMARKET REPORT')
  pushRow(['Report Title', doc.title])
  if (doc.viewLabel) pushRow(['Active View', doc.viewLabel])
  for (const item of doc.meta ?? []) {
    pushRow([item.label, item.value])
  }
  pushRow(['Generated At', generatedAt])
  lines.push('')

  if (doc.kpis && doc.kpis.length > 0) {
    lines.push(`--- ${(doc.kpiSectionTitle || 'KEY PERFORMANCE INDICATORS').toUpperCase()} ---`)
    pushRow(['Metric', 'Value', 'Detail', 'Trend'])
    for (const kpi of doc.kpis) {
      pushRow([
        kpi.label,
        kpi.value,
        kpi.detail ?? '',
        kpi.trend !== undefined ? `${kpi.trend > 0 ? '+' : ''}${kpi.trend}%` : '',
      ])
    }
    lines.push('')
  }

  for (const section of doc.sections) {
    const cols = section.columns.map(normalizeColumn)
    lines.push(`--- ${section.title.toUpperCase()} ---`)
    pushRow(cols.map((c) => c.header))
    for (const r of section.rows) {
      pushRow(r)
    }
    lines.push('')
  }

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  downloadBlob(blob, buildFilename(doc.filenameBase, 'csv'))
}

/**
 * Export any ReportDocument as a formatted multi-sheet Excel (.xlsx) workbook.
 */
export async function exportReportToXlsx(doc: ReportDocument): Promise<void> {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  workbook.created = new Date()
  const generatedAt = doc.generatedAt || new Date().toLocaleString()
  const usedNames = new Set<string>()

  const addFormattedSheet = (
    rawName: string,
    headers: string[],
    rows: (string | number | null | undefined)[][],
  ) => {
    const name = sanitizeSheetName(rawName, usedNames, workbook.worksheets.length + 1)
    const sheet = workbook.addWorksheet(name)
    sheet.columns = headers.map((header) => ({
      header,
      width: Math.max(14, header.length + 4),
    }))
    for (const row of rows) {
      sheet.addRow(
        row.map((cell) =>
          typeof cell === 'number' ? cell : safeSpreadsheetCell(cell),
        ),
      )
    }
    const headerRow = sheet.getRow(1)
    headerRow.font = { bold: true, color: { argb: 'FF0F172A' } }
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF8FAFC' },
    }
    sheet.views = [{ state: 'frozen', ySplit: 1 }]
    sheet.columns.forEach((column) => {
      let width = column.width ?? 14
      column.eachCell?.({ includeEmpty: false }, (cell) => {
        width = Math.max(width, Math.min(60, String(cell.value ?? '').length + 3))
      })
      column.width = width
    })
  }

  const summaryRows: (string | number)[][] = [['Report Title', doc.title]]
  if (doc.viewLabel) summaryRows.push(['View', doc.viewLabel])
  for (const item of doc.meta ?? []) {
    summaryRows.push([item.label, item.value])
  }
  summaryRows.push(['Generated At', generatedAt])
  if (doc.kpis && doc.kpis.length > 0) {
    summaryRows.push(['', ''])
    for (const kpi of doc.kpis) {
      const extra = [
        kpi.trend !== undefined ? `${kpi.trend > 0 ? '+' : ''}${kpi.trend}%` : '',
        kpi.detail ?? '',
      ]
        .filter(Boolean)
        .join(' · ')
      summaryRows.push([kpi.label, extra ? `${kpi.value} (${extra})` : kpi.value])
    }
  }

  // Build the primary "Summary" sheet with both the KPI summary AND all report tables
  // so opening the workbook immediately shows the full report (e.g. Recipient delivery log).
  const mainSheetName = sanitizeSheetName('Summary', usedNames, 1)
  const mainSheet = workbook.addWorksheet(mainSheetName)
  const mainHeaderRow = mainSheet.addRow(['Metric', 'Value'])
  mainHeaderRow.font = { bold: true, color: { argb: 'FF0F172A' } }
  mainHeaderRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
  for (const r of summaryRows) {
    mainSheet.addRow(r.map((cell) => (typeof cell === 'number' ? cell : safeSpreadsheetCell(cell))))
  }

  for (const section of doc.sections) {
    const cols = section.columns.map(normalizeColumn)
    if (section.rows.length === 0 && !section.emptyMessage) continue

    mainSheet.addRow([])
    const titleRow = mainSheet.addRow([section.title])
    titleRow.font = { bold: true, size: 12, color: { argb: 'FF0F172A' } }

    const colHeaderRow = mainSheet.addRow(cols.map((c) => c.header))
    colHeaderRow.font = { bold: true, color: { argb: 'FF0F172A' } }
    colHeaderRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }

    if (section.rows.length === 0) {
      mainSheet.addRow([section.emptyMessage || 'No records available.'])
    } else {
      for (const row of section.rows) {
        mainSheet.addRow(
          row.map((cell) => (typeof cell === 'number' ? cell : safeSpreadsheetCell(cell))),
        )
      }
    }
  }

  mainSheet.columns.forEach((column) => {
    let width = 14
    column.eachCell?.({ includeEmpty: false }, (cell) => {
      width = Math.max(width, Math.min(60, String(cell.value ?? '').length + 3))
    })
    column.width = width
  })

  for (const section of doc.sections) {
    const cols = section.columns.map(normalizeColumn)
    addFormattedSheet(
      section.sheetName || section.title,
      cols.map((c) => c.header),
      section.rows,
    )
  }

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    buildFilename(doc.filenameBase, 'xlsx'),
  )
}

/**
 * Open the ZozoMarket executive printable HTML report preview (and optionally trigger Save-as-PDF / Print).
 */
export function openReportPreview(doc: ReportDocument, autoPrint = false): void {
  const generatedAt = doc.generatedAt || new Date().toLocaleString()
  const kpis = doc.kpis ?? []
  const kpiColumns = kpis.length === 4 ? 4 : kpis.length === 2 ? 2 : 3
  const metaRows: ReportMetaItem[] = [
    ...(doc.meta ?? []),
    { label: 'Generated', value: generatedAt },
    { label: 'Confidentiality', value: 'Internal / Marketing' },
  ]

  const renderSection = (section: ReportTableSection): string => {
    const cols = section.columns.map(normalizeColumn)
    if (section.rows.length === 0 && !section.emptyMessage) {
      return ''
    }
    const alignCls = (align?: ReportColumnAlign) =>
      align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : ''
    const toneCls = (tone?: ReportCellTone) =>
      tone === 'semibold'
        ? 'font-semibold'
        : tone === 'primary'
          ? 'text-primary'
          : tone === 'emerald'
            ? 'text-emerald'
            : tone === 'muted'
              ? 'text-muted'
              : ''

    return `
    <div class="section-title">${escapeHtml(section.title)}</div>
    <div class="table-container">
      ${
        section.rows.length === 0
          ? `<div class="empty-state">${escapeHtml(section.emptyMessage || 'No records available for this section.')}</div>`
          : `<table>
        <thead>
          <tr>
            ${cols.map((col) => `<th class="${alignCls(col.align)}">${escapeHtml(col.header)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${section.rows
            .map(
              (row) => `
          <tr>
            ${cols
              .map((col, idx) => {
                const cls = [alignCls(col.align), toneCls(col.tone)].filter(Boolean).join(' ')
                return `<td${cls ? ` class="${cls}"` : ''}>${escapeHtml(row[idx] ?? '—')}</td>`
              })
              .join('')}
          </tr>`,
            )
            .join('')}
        </tbody>
      </table>`
      }
    </div>`
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(doc.title)} — ZozoMarket Report</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #f8fafc;
      padding: 0;
      margin: 0;
      font-size: 12px;
      line-height: 1.4;
      -webkit-font-smoothing: antialiased;
    }

    .action-bar {
      position: sticky;
      top: 0;
      z-index: 999;
      background: #0f172a;
      color: #ffffff;
      padding: 12px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    }
    .action-bar .brand-badge {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 15px;
      letter-spacing: -0.02em;
    }
    .action-bar .brand-badge span {
      background: #f59e0b;
      color: #0f172a;
      padding: 3px 8px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 800;
    }
    .action-bar .btn-group {
      display: flex;
      gap: 10px;
    }
    .btn {
      cursor: pointer;
      border: none;
      border-radius: 6px;
      padding: 7px 16px;
      font-size: 12px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
    }
    .btn-primary {
      background: #f59e0b;
      color: #0f172a;
    }
    .btn-primary:hover {
      background: #d97706;
      color: #ffffff;
    }
    .btn-outline {
      background: rgba(255,255,255,0.12);
      color: #ffffff;
    }
    .btn-outline:hover {
      background: rgba(255,255,255,0.22);
    }

    .page-container {
      max-width: 920px;
      margin: 16px auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 22px 26px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.05);
    }

    .doc-header {
      border-bottom: 1.5px solid #e2e8f0;
      padding-bottom: 14px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .brand-title {
      font-size: 20px;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.03em;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .brand-dot {
      width: 10px;
      height: 10px;
      background: #f59e0b;
      border-radius: 50%;
      display: inline-block;
      flex-shrink: 0;
    }
    .doc-subtitle {
      color: #64748b;
      font-size: 12.5px;
      margin-top: 4px;
      max-width: 520px;
    }
    .meta-box {
      text-align: right;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 9px 13px;
      font-size: 11px;
      color: #475569;
      flex-shrink: 0;
    }
    .meta-box strong {
      color: #0f172a;
    }
    .meta-line {
      margin-bottom: 2px;
    }
    .meta-line:last-child {
      margin-bottom: 0;
    }

    .section-title {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: #64748b;
      margin: 0 0 8px;
      display: flex;
      align-items: center;
      gap: 6px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .section-title::after {
      content: "";
      flex: 1;
      height: 1px;
      background: #e2e8f0;
      margin-left: 8px;
    }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(${kpiColumns}, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi-card {
      border: 1px solid #e2e8f0;
      background: #ffffff;
      border-radius: 8px;
      padding: 10px 12px;
      border-left: 4px solid #f59e0b;
    }
    .kpi-card.emerald { border-left-color: #10b981; }
    .kpi-card.blue { border-left-color: #3b82f6; }
    .kpi-card.indigo { border-left-color: #6366f1; }
    .kpi-card.amber { border-left-color: #f59e0b; }
    .kpi-card.rose { border-left-color: #f43f5e; }

    .kpi-label {
      font-size: 11px;
      font-weight: 600;
      color: #64748b;
      margin-bottom: 5px;
    }
    .kpi-value {
      font-size: 20px;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.02em;
      line-height: 1.15;
      margin-bottom: 3px;
    }
    .kpi-detail {
      font-size: 10.5px;
      color: #64748b;
      font-weight: 500;
    }
    .kpi-badge {
      display: inline-block;
      font-size: 10px;
      font-weight: 700;
      background: rgba(16, 185, 129, 0.12);
      color: #059669;
      padding: 1px 6px;
      border-radius: 4px;
      margin-right: 4px;
    }

    .table-container {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow: hidden;
      margin-bottom: 16px;
      background: #ffffff;
    }
    .empty-state {
      padding: 14px 16px;
      font-size: 11.5px;
      color: #64748b;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
    }
    thead {
      display: table-header-group;
    }
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    th {
      background: #f8fafc;
      padding: 7px 10px;
      font-size: 10.5px;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border-bottom: 1px solid #e2e8f0;
    }
    td {
      padding: 6.5px 10px;
      font-size: 11.5px;
      color: #1e293b;
      border-bottom: 1px solid #f1f5f9;
      vertical-align: top;
    }
    tr:last-child td {
      border-bottom: none;
    }
    tr:nth-child(even) td {
      background: #fafafa;
    }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .font-semibold { font-weight: 600; }
    .text-primary { color: #d97706; font-weight: 700; }
    .text-emerald { color: #059669; font-weight: 600; }
    .text-muted { color: #64748b; }

    .doc-footer {
      border-top: 1px solid #e2e8f0;
      padding-top: 10px;
      margin-top: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10px;
      color: #94a3b8;
    }

    @media print {
      body {
        background: #ffffff !important;
        color: #000000 !important;
        margin: 0 !important;
        padding: 0 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .no-print {
        display: none !important;
      }
      .page-container {
        border: none !important;
        box-shadow: none !important;
        padding: 0 !important;
        margin: 0 !important;
        max-width: 100% !important;
      }
      @page {
        size: A4;
        margin: 10mm 12mm;
      }
      .table-container {
        overflow: visible !important;
        break-inside: auto !important;
        page-break-inside: auto !important;
        margin-bottom: 12px !important;
      }
      .kpi-grid {
        margin-bottom: 14px !important;
      }
      .kpi-card, tr, .doc-header, .doc-footer {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .section-title {
        break-after: avoid;
        page-break-after: avoid;
      }
    }
  </style>
</head>
<body>
  <div class="action-bar no-print">
    <div class="brand-badge">
      <span>ZOZOMARKET</span>
      <div>${escapeHtml(doc.previewBadge || 'Executive Report Preview')}</div>
    </div>
    <div class="btn-group">
      <button class="btn btn-primary" onclick="window.print()">
        Save as PDF / Print
      </button>
      <button class="btn btn-outline" onclick="window.close()">
        Close Preview
      </button>
    </div>
  </div>

  <div class="page-container">
    <header class="doc-header">
      <div>
        <div class="brand-title">
          <span class="brand-dot"></span>
          ${escapeHtml(doc.title)}
        </div>
        ${
          doc.subtitle || doc.viewLabel
            ? `<div class="doc-subtitle">
          ${doc.subtitle ? escapeHtml(doc.subtitle) : ''}${doc.subtitle && doc.viewLabel ? ' • ' : ''}${
            doc.viewLabel ? `View: <strong>${escapeHtml(doc.viewLabel)}</strong>` : ''
          }
        </div>`
            : ''
        }
      </div>
      <div class="meta-box">
        ${metaRows
          .map(
            (m) =>
              `<div class="meta-line"><strong>${escapeHtml(m.label)}:</strong> ${escapeHtml(m.value)}</div>`,
          )
          .join('')}
      </div>
    </header>

    ${
      kpis.length > 0
        ? `
    <div class="section-title">${escapeHtml(doc.kpiSectionTitle || 'Executive KPI Summary')}</div>
    <div class="kpi-grid">
      ${kpis
        .map((kpi, idx) => {
          const tone = kpi.tone || DEFAULT_KPI_TONES[idx % DEFAULT_KPI_TONES.length]
          return `
      <div class="kpi-card ${tone}">
        <div class="kpi-label">${escapeHtml(kpi.label)}</div>
        <div class="kpi-value">${escapeHtml(kpi.value)}</div>
        ${
          kpi.trend !== undefined || kpi.detail
            ? `<div class="kpi-detail">
          ${kpi.trend !== undefined ? `<span class="kpi-badge">${kpi.trend > 0 ? '+' : ''}${escapeHtml(kpi.trend)}%</span>` : ''}
          ${escapeHtml(kpi.detail || '')}
        </div>`
            : ''
        }
      </div>`
        })
        .join('')}
    </div>`
        : ''
    }

    ${doc.sections.map(renderSection).join('')}

    <footer class="doc-footer">
      <div>ZozoMarket AI Marketing Platform • Confidential &amp; Proprietary</div>
      <div>Generated on ${escapeHtml(generatedAt)}</div>
    </footer>
  </div>

  ${
    autoPrint
      ? `<script>
    window.addEventListener('DOMContentLoaded', () => {
      setTimeout(() => {
        window.print();
      }, 300);
    });
  </script>`
      : ''
  }
</body>
</html>`

  const printWindow = window.open('', '_blank', 'width=1020,height=820')
  if (printWindow) {
    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
  } else {
    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    document.body.appendChild(iframe)
    const frameDoc = iframe.contentWindow?.document
    if (frameDoc && iframe.contentWindow) {
      frameDoc.open()
      frameDoc.write(html)
      frameDoc.close()
      const win = iframe.contentWindow
      setTimeout(() => {
        win.focus()
        win.print()
        setTimeout(() => iframe.remove(), 1200)
      }, 400)
    } else {
      iframe.remove()
      throw new Error('Could not open the report print view')
    }
  }
}

export function exportReportToPdf(doc: ReportDocument): void {
  openReportPreview(doc, true)
}

/**
 * Unified dispatcher used by <ExportReportMenu /> and feature adapters across the app.
 */
export async function exportReport(format: ReportFormat, doc: ReportDocument): Promise<void> {
  if (format === 'pdf') {
    exportReportToPdf(doc)
    return
  }
  if (format === 'preview') {
    openReportPreview(doc, false)
    return
  }
  if (format === 'xlsx') {
    await exportReportToXlsx(doc)
    return
  }
  exportReportToCsv(doc)
}
