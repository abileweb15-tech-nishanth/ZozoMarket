/**
 * Analytics Export Adapter
 * Maps Email Analytics & AWS SES CloudWatch payloads onto the unified
 * application-wide report export service (`@/lib/report-export`).
 */

import {
  exportReportToCsv,
  exportReportToPdf,
  exportReportToXlsx,
  openReportPreview,
  type ReportDocument,
  type ReportTableSection,
} from '@/lib/report-export'

export interface ExportKpiItem {
  label: string
  value: string
  detail?: string | null
  trend?: number
  subtext?: string
}

export interface ExportPerformancePoint {
  week: string
  delivered: number
  opens: number
  clicks: number
}

export interface ExportCampaignItem {
  name: string
  audience: string
  delivery: number | null
  open: number | null
  click: number | null
}

export interface ExportSesBreakdownItem {
  campaign: string
  sent: number
  delivered: number
  opened: number
  clicked: number
  bounced: number
  deliveryRate?: number
  openRate: number
  clickRate?: number
  bounceRate?: number
}

export interface ExportSesTimePoint {
  label: string
  sent: number
  delivered: number
  opened: number
  clicked: number
  bounced: number
  complaint: number
}

export interface AnalyticsExportPayload {
  title: string
  subtitle: string
  range: string
  activeTab: 'Email Analytics' | 'AWS SES CloudWatch'
  generatedAt: string
  kpis: ExportKpiItem[]
  performance: ExportPerformancePoint[]
  campaigns: ExportCampaignItem[]
  sesBreakdown?: ExportSesBreakdownItem[]
  sesTimeseries?: ExportSesTimePoint[]
}

export function buildAnalyticsReportDocument(payload: AnalyticsExportPayload): ReportDocument {
  const isSesView = payload.activeTab === 'AWS SES CloudWatch'
  const sections: ReportTableSection[] = []

  if (payload.campaigns.length > 0) {
    sections.push({
      title: 'Top-Performing Email Campaigns',
      sheetName: 'Campaigns',
      columns: [
        { header: 'Campaign Name', tone: 'semibold' },
        { header: 'Audience' },
        { header: 'Delivery Rate', align: 'right', tone: 'emerald' },
        { header: 'Open Rate', align: 'right', tone: 'primary' },
        { header: 'Click Rate', align: 'right' },
      ],
      rows: payload.campaigns.map((c) => [
        c.name,
        c.audience,
        c.delivery !== null ? `${c.delivery}%` : '—',
        c.open !== null ? `${c.open}%` : '—',
        c.click !== null ? `${c.click}%` : '—',
      ]),
    })
  }

  if (payload.performance.length > 0) {
    sections.push({
      title: 'Email Performance Trend Breakdown',
      sheetName: 'Performance Trend',
      columns: [
        { header: 'Period / Week', tone: 'semibold' },
        { header: 'Delivered', align: 'right' },
        { header: 'Opens', align: 'right' },
        { header: 'Clicks', align: 'right' },
        { header: 'Open Rate %', align: 'right', tone: 'primary' },
        { header: 'Click Rate %', align: 'right' },
      ],
      rows: payload.performance.map((p) => {
        const openRate = p.delivered > 0 ? ((p.opens / p.delivered) * 100).toFixed(1) : '0.0'
        const clickRate = p.delivered > 0 ? ((p.clicks / p.delivered) * 100).toFixed(1) : '0.0'
        return [
          p.week,
          p.delivered.toLocaleString(),
          p.opens.toLocaleString(),
          p.clicks.toLocaleString(),
          `${openRate}%`,
          `${clickRate}%`,
        ]
      }),
    })
  }

  if (isSesView && payload.sesBreakdown && payload.sesBreakdown.length > 0) {
    sections.push({
      title: 'Per-Campaign SES CloudWatch Telemetry',
      sheetName: 'SES Campaigns',
      columns: [
        { header: 'Campaign Tag', tone: 'semibold' },
        { header: 'Sent', align: 'right' },
        { header: 'Delivered', align: 'right' },
        { header: 'Opened', align: 'right' },
        { header: 'Clicked', align: 'right' },
        { header: 'Bounced', align: 'right' },
        { header: 'Delivery %', align: 'right', tone: 'emerald' },
        { header: 'Open %', align: 'right', tone: 'primary' },
        { header: 'Click %', align: 'right' },
      ],
      rows: payload.sesBreakdown.map((row) => [
        row.campaign,
        row.sent.toLocaleString(),
        row.delivered.toLocaleString(),
        row.opened.toLocaleString(),
        row.clicked.toLocaleString(),
        row.bounced.toLocaleString(),
        `${row.deliveryRate ?? 0}%`,
        `${row.openRate}%`,
        `${row.clickRate ?? 0}%`,
      ]),
    })
  }

  if (isSesView && payload.sesTimeseries && payload.sesTimeseries.length > 0) {
    const activeRows =
      payload.sesTimeseries.length > 24
        ? payload.sesTimeseries.filter(
            (pt) =>
              pt.sent > 0 ||
              pt.delivered > 0 ||
              pt.opened > 0 ||
              pt.clicked > 0 ||
              pt.bounced > 0 ||
              pt.complaint > 0,
          )
        : payload.sesTimeseries
    const rowsToRender = activeRows.length > 0 ? activeRows : payload.sesTimeseries.slice(-14)

    sections.push({
      title: 'AWS SES CloudWatch Telemetry Trend',
      sheetName: 'SES Trend',
      columns: [
        { header: 'Period', tone: 'semibold' },
        { header: 'Sent', align: 'right' },
        { header: 'Delivered', align: 'right' },
        { header: 'Opened', align: 'right' },
        { header: 'Clicked', align: 'right' },
        { header: 'Bounced', align: 'right' },
        { header: 'Complaints', align: 'right' },
      ],
      rows: rowsToRender.map((pt) => [
        pt.label,
        pt.sent.toLocaleString(),
        pt.delivered.toLocaleString(),
        pt.opened.toLocaleString(),
        pt.clicked.toLocaleString(),
        pt.bounced.toLocaleString(),
        pt.complaint.toLocaleString(),
      ]),
    })
  }

  const tones = ['amber', 'emerald', 'indigo', 'blue', 'amber'] as const

  return {
    filenameBase: isSesView ? 'ZozoMarket_SES_Telemetry' : 'ZozoMarket_Analytics',
    previewBadge: 'Analytics Report Preview',
    title: payload.title || 'ZozoMarket Email Analytics',
    subtitle: payload.subtitle,
    viewLabel: payload.activeTab,
    generatedAt: payload.generatedAt,
    meta: [{ label: 'Timeframe', value: payload.range }],
    kpiSectionTitle: 'Executive Delivery & Engagement KPI Summary',
    kpis: payload.kpis.map((kpi, idx) => ({
      label: kpi.label,
      value: kpi.value,
      detail: kpi.detail || kpi.subtext || '',
      trend: kpi.trend,
      tone: tones[idx % tones.length],
    })),
    sections,
  }
}

export function exportAnalyticsToCsv(payload: AnalyticsExportPayload): void {
  exportReportToCsv(buildAnalyticsReportDocument(payload))
}

export async function exportAnalyticsToXlsx(payload: AnalyticsExportPayload): Promise<void> {
  await exportReportToXlsx(buildAnalyticsReportDocument(payload))
}

export function openPrintablePdfReport(payload: AnalyticsExportPayload, autoPrint = true): void {
  openReportPreview(buildAnalyticsReportDocument(payload), autoPrint)
}

export function exportAnalyticsToPdf(payload: AnalyticsExportPayload): void {
  exportReportToPdf(buildAnalyticsReportDocument(payload))
}
