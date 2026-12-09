/**
 * Automation Activity Export Adapter
 * Maps Automation funnel enrollments & execution step history onto the unified
 * application-wide report export service (`@/lib/report-export`).
 */

import {
  exportReport,
  type ReportDocument,
  type ReportFormat,
} from '@/lib/report-export'

export type ActivityExportFormat = ReportFormat

export interface ActivityExportPayload {
  name: string
  selectedStepLabel?: string | null
  counts: ReadonlyArray<readonly [string, number]>
  emailMetrics?: { label: string; value: string; detail?: string }[]
  nodeBreakdown?: string[][]
  messages?: string[][]
  enrollments: string[][]
  steps: string[][]
}

export const ENROLLMENT_COLUMNS = [
  'Contact',
  'Email',
  'Status',
  'Current step',
  'Next run',
  'Started',
]

export const STEP_COLUMNS = ['Time', 'Contact', 'Step', 'Action', 'Result']

export function buildAutomationReportDocument(payload: ActivityExportPayload): ReportDocument {
  const slug =
    payload.name
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Automation'

  const tones = ['amber', 'blue', 'emerald', 'rose'] as const

  return {
    filenameBase: `ZozoMarket_Automation_${slug}`,
    previewBadge: 'Automation Activity Report Preview',
    title: payload.selectedStepLabel
      ? `${payload.name} — ${payload.selectedStepLabel}`
      : `${payload.name} — Automation Activity`,
    subtitle: 'Funnel enrollment summary, per-email-step performance, and recipient delivery log.',
    viewLabel: payload.selectedStepLabel ? `Step: ${payload.selectedStepLabel}` : 'Automation Activity',
    meta: [
      { label: 'Automation', value: payload.name },
      ...(payload.selectedStepLabel ? [{ label: 'Email Step', value: payload.selectedStepLabel }] : []),
    ],
    kpiSectionTitle: 'Funnel & Email Performance Summary',
    kpis: [
      ...payload.counts.map(([label, value], idx) => ({
        label,
        value: value.toLocaleString(),
        tone: tones[idx % tones.length],
      })),
      ...(payload.emailMetrics ?? []).map((m, idx) => ({
        label: m.label,
        value: m.value,
        detail: m.detail,
        tone: tones[(payload.counts.length + idx) % tones.length],
      })),
    ],
    sections: [
      ...(payload.nodeBreakdown && payload.nodeBreakdown.length > 0
        ? [
            {
              title: 'Email Step Performance',
              sheetName: 'Email Steps',
              columns: [
                { header: 'Email Step', tone: 'semibold' as const },
                { header: 'Subject' },
                { header: 'Sent', align: 'right' as const },
                { header: 'Opened', align: 'right' as const, tone: 'primary' as const },
                { header: 'Clicked', align: 'right' as const },
                { header: 'Bounced', align: 'right' as const },
              ],
              rows: payload.nodeBreakdown,
            },
          ]
        : []),
      ...(payload.messages
        ? [
            {
              title: 'Recipient Delivery & Engagement Log',
              sheetName: 'Recipients',
              columns: [
                { header: 'Recipient', tone: 'semibold' as const },
                { header: 'Email Step' },
                { header: 'Status', tone: 'primary' as const },
                { header: 'Sent At', tone: 'muted' as const },
                { header: 'Opened At', tone: 'muted' as const },
                { header: 'Clicked At', tone: 'muted' as const },
                { header: 'Details' },
              ],
              rows: payload.messages,
              emptyMessage: 'No email deliveries recorded yet.',
            },
          ]
        : []),
      {
        title: 'Funnel Enrollments',
        sheetName: 'Enrollments',
        columns: [
          { header: 'Contact', tone: 'semibold' },
          { header: 'Email' },
          { header: 'Status', tone: 'primary' },
          { header: 'Current step' },
          { header: 'Next run' },
          { header: 'Started', tone: 'muted' },
        ],
        rows: payload.enrollments,
        emptyMessage: 'No contacts have entered this automation funnel yet.',
      },
      {
        title: 'Chronological Step Execution Log',
        sheetName: 'Step Log',
        columns: [
          { header: 'Time', tone: 'muted' },
          { header: 'Contact', tone: 'semibold' },
          { header: 'Step' },
          { header: 'Action', tone: 'primary' },
          { header: 'Result' },
        ],
        rows: payload.steps,
        emptyMessage: 'No automation step executions recorded yet.',
      },
    ],
  }
}

export async function exportAutomationActivity(
  format: ActivityExportFormat,
  payload: ActivityExportPayload,
): Promise<void> {
  await exportReport(format, buildAutomationReportDocument(payload))
}
