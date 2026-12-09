'use client'

import Link from 'next/link'
import { use, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  MailCheck,
  MailOpen,
  MousePointerClick,
  Send,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ExportReportMenu } from '@/components/app/export-report-menu'
import {
  EmptyState,
  KpiCard,
  KpiCardSkeleton,
  PageHeader,
  Panel,
  StatusBadge,
  TableSkeleton,
  TableWrap,
  td,
  th,
} from '@/components/app/shared'
import { api, type CampaignReport } from '@/lib/api'
import type { ReportDocument } from '@/lib/report-export'

const MESSAGE_STATUS_LABEL: Record<string, string> = {
  queued: 'Queued',
  sent: 'Sent',
  delivered: 'Delivered',
  human_opened: 'Opened',
  bot_suspected: 'Bot scan',
  bounced: 'Bounced',
  complained: 'Complained',
  failed: 'Failed',
}

const fmtDateTime = (value: string | null) => {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export default function CampaignReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [report, setReport] = useState<CampaignReport | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api.campaigns
      .report(id)
      .then((data) => {
        if (active) setReport(data)
      })
      .catch((err: Error) => toast.error(err.message))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  const getReportDocument = (): ReportDocument => {
    const r = report
    const slug = (r?.name || 'campaign')
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Campaign'

    return {
      filenameBase: `ZozoMarket_Campaign_${slug}`,
      previewBadge: 'Campaign Report Preview',
      title: r ? `${r.name} — Campaign Report` : 'Campaign Report',
      subtitle: r?.subject ? `Subject: ${r.subject}` : 'Individual email campaign delivery and engagement report.',
      viewLabel: r?.type || 'Campaign',
      meta: [
        { label: 'Status', value: r?.status || '—' },
        { label: 'Audience', value: r?.audience || 'All subscribers' },
        { label: 'Sent / Scheduled', value: fmtDateTime(r?.sentAt || r?.scheduledAt || r?.createdAt || null) },
      ],
      kpiSectionTitle: 'Campaign Delivery & Engagement Summary',
      kpis: r
        ? [
            { label: 'Emails Sent', value: r.sent.toLocaleString(), detail: `${r.recipients.toLocaleString()} targeted`, tone: 'amber' },
            { label: 'Opened', value: `${r.openRate.toFixed(1)}%`, detail: `${r.opened.toLocaleString()} unique opens`, tone: 'indigo' },
            { label: 'Clicked', value: `${r.clickRate.toFixed(1)}%`, detail: `${r.clicked.toLocaleString()} unique clicks`, tone: 'blue' },
            { label: 'Bounced', value: r.bounced.toLocaleString(), detail: `${r.bounceRate.toFixed(1)}% bounce rate`, tone: 'rose' },
            { label: 'Complaints', value: r.complaints.toLocaleString(), detail: `${r.unsubscribed.toLocaleString()} unsubscribed`, tone: 'rose' },
          ]
        : [],
      sections: [
        {
          title: 'Recipient Delivery & Engagement Log',
          sheetName: 'Recipients',
          columns: [
            { header: 'Recipient', tone: 'semibold' },
            { header: 'Status', tone: 'primary' },
            { header: 'Sent At', tone: 'muted' },
            { header: 'Opened At', tone: 'muted' },
            { header: 'Clicked At', tone: 'muted' },
            { header: 'Notes' },
          ],
          rows: (r?.messages ?? []).map((m) => [
            m.toEmail,
            MESSAGE_STATUS_LABEL[m.status] ?? m.status,
            fmtDateTime(m.sentAt),
            fmtDateTime(m.openedAt),
            fmtDateTime(m.clickedAt),
            m.error || '—',
          ]),
          emptyMessage: 'No recipient delivery records for this campaign yet.',
        },
      ],
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={report?.name || 'Campaign Report'}
        description={
          report
            ? `${report.type} · Audience: ${report.audience || 'All subscribers'}${report.subject ? ` · Subject: “${report.subject}”` : ''}`
            : 'Detailed delivery and engagement metrics for this campaign.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {report && <StatusBadge status={report.status} />}
            <ExportReportMenu disabled={loading || !report} getDocument={getReportDocument} />
            <Button variant="outline" nativeButton={false} render={<Link href={`/email/builder?campaign=${id}`} />}>
              Edit campaign
            </Button>
            <Button variant="outline" nativeButton={false} render={<Link href="/email/campaigns" />}>
              <ArrowLeft className="mr-1.5 size-4" /> All campaigns
            </Button>
          </div>
        }
      />

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <KpiCardSkeleton key={idx} withDetail />
          ))}
        </div>
      ) : report ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <KpiCard
            label="Emails sent"
            value={report.sent.toLocaleString()}
            detail={`${report.recipients.toLocaleString()} targeted`}
            icon={Send}
          />
          <KpiCard
            label="Opened"
            value={`${report.openRate.toFixed(1)}%`}
            detail={`${report.opened.toLocaleString()} unique opens`}
            icon={MailOpen}
          />
          <KpiCard
            label="Clicked"
            value={`${report.clickRate.toFixed(1)}%`}
            detail={`${report.clicked.toLocaleString()} unique clicks`}
            icon={MousePointerClick}
          />
          <KpiCard
            label="Bounced"
            value={report.bounced.toLocaleString()}
            detail={`${report.bounceRate.toFixed(1)}% bounce rate`}
            icon={AlertTriangle}
          />
          <KpiCard
            label="Complaints"
            value={report.complaints.toLocaleString()}
            detail={`${report.unsubscribed.toLocaleString()} unsubscribed`}
            icon={ShieldAlert}
          />
        </div>
      ) : null}

      <Panel
        title="Recipient delivery log"
        description={
          report
            ? `${report.messages.length} recipient${report.messages.length === 1 ? '' : 's'} recorded for this campaign`
            : 'Per-recipient delivery and interaction timeline'
        }
        bodyClassName="p-0"
      >
        {loading ? (
          <TableSkeleton columns={6} rows={6} />
        ) : !report || report.messages.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No deliveries recorded yet"
            description="Send or schedule this campaign to see per-recipient delivery, opens, clicks, and bounces here."
          />
        ) : (
          <TableWrap>
            <table className="w-full">
              <thead className="border-b border-border bg-muted/60">
                <tr>
                  {['Recipient', 'Status', 'Sent at', 'Opened', 'Clicked', 'Details'].map((h) => (
                    <th key={h} scope="col" className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {report.messages.map((m) => (
                  <tr key={m.id} className="transition-colors hover:bg-muted/40">
                    <td className={`${td} font-medium`}>
                      <div className="flex items-center gap-2">
                        <MailCheck className="size-3.5 shrink-0 text-muted-foreground" />
                        <span>{m.toEmail}</span>
                      </div>
                    </td>
                    <td className={td}>
                      <StatusBadge status={MESSAGE_STATUS_LABEL[m.status] ?? m.status} />
                    </td>
                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>{fmtDateTime(m.sentAt)}</td>
                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>
                      {m.openedAt ? fmtDateTime(m.openedAt) : '—'}
                    </td>
                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>
                      {m.clickedAt ? fmtDateTime(m.clickedAt) : '—'}
                    </td>
                    <td className={`${td} max-w-xs truncate text-xs text-muted-foreground`}>
                      {m.error || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>
    </div>
  )
}
