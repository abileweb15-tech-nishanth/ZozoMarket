'use client'

import Link from 'next/link'
import { use, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ExportReportMenu } from '@/components/app/export-report-menu'
import {
  EmptyState,
  FilterBar,
  KpiCard,
  KpiCardSkeleton,
  NativeSelect,
  PageHeader,
  Panel,
  SearchInput,
  ShowMoreButton,
  StatusBadge,
  TableSkeleton,
  TableWrap,
  td,
  tdRight,
  th,
  thRight,
} from '@/components/app/shared'
import { api, type AutomationEnrollment, type AutomationReport, type AutomationStep, type FlowNode } from '@/lib/api'
import { useDebouncedValue, usePagedList } from '@/lib/use-paged-list'
import { fmtDate } from '@/lib/format'
import { buildAutomationReportDocument } from '@/lib/automation-export'
import { AlertTriangle, ListChecks, MailCheck, MailOpen, MousePointerClick, Send, Users } from 'lucide-react'

const ENROLLMENT_STATUS: Record<string, string> = {
  active: 'In progress',
  completed: 'Completed',
  exited: 'Exited',
  failed: 'Failed',
}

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

const ACTIONS: Record<string, string> = {
  started: 'Started',
  email: 'Email sent',
  delayed: 'Waiting',
  condition: 'Checked condition',
  add_tag: 'Added tag',
  remove_tag: 'Removed tag',
  update_field: 'Updated field',
  goal: 'Goal reached',
  opened: 'Opened email',
  clicked: 'Clicked link',
  approved: 'Approved',
  rejected: 'Rejected',
  pending_approval: 'Pending approval',
  completed: 'Finished',
  exited: 'Left the automation',
  failed: 'Failed',
}

const fmtTime = (value: string | null) => {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function stepResult(step: AutomationStep) {
  if (step.action === 'condition') return step.result === 'true' ? 'Yes' : 'No'
  if (step.action === 'delayed') return step.result.replace(/^Wait until (.+)$/, (_, at: string) => `Until ${fmtTime(at)}`)
  return step.result
}

export default function AutomationActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [name, setName] = useState('Automation')
  const [nodes, setNodes] = useState<FlowNode[]>([])
  const [stats, setStats] = useState<Record<string, number>>({})
  const [emailReport, setEmailReport] = useState<AutomationReport | null>(null)
  const [selectedNodeId, setSelectedNodeId] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [loadingReport, setLoadingReport] = useState(false)
  const [enrollmentStatus, setEnrollmentStatus] = useState('All statuses')
  const [enrollmentQ, setEnrollmentQ] = useState('')
  const [stepAction, setStepAction] = useState('All actions')
  const [stepQ, setStepQ] = useState('')
  const dqEnrollment = useDebouncedValue(enrollmentQ, 300)
  const dqStep = useDebouncedValue(stepQ, 300)

  const {
    rows: enrollments,
    total: enrollmentsTotal,
    loading: loadingEnrollments,
    loadingMore: loadingMoreEnrollments,
    loadMore: loadMoreEnrollments,
  } = usePagedList<AutomationEnrollment>(
    (page) =>
      api.automations.enrollmentsPage(id, {
        page,
        q: dqEnrollment || undefined,
        status: enrollmentStatus === 'All statuses' ? undefined : enrollmentStatus,
      }),
    [id, dqEnrollment, enrollmentStatus],
  )

  const {
    rows: steps,
    total: stepsTotal,
    loading: loadingSteps,
    loadingMore: loadingMoreSteps,
    loadMore: loadMoreSteps,
  } = usePagedList<AutomationStep>(
    (page) =>
      api.automations.stepsPage(id, {
        page,
        q: dqStep || undefined,
        action: stepAction === 'All actions' ? undefined : stepAction,
      }),
    [id, dqStep, stepAction],
  )

  useEffect(() => {
    const queryNode = new URLSearchParams(window.location.search).get('nodeId')
    if (queryNode) setSelectedNodeId(queryNode)
  }, [])

  useEffect(() => {
    let active = true
    const initialNode = new URLSearchParams(window.location.search).get('nodeId')
    Promise.all([
      api.automations.get(id),
      api.automations.stats(id),
      api.automations.report(id, initialNode).catch(() => null),
    ]).then(([automation, counts, mailStats]) => {
      if (!active) return
      setName(automation.name)
      setNodes(automation.nodes ?? [])
      setStats(counts)
      setEmailReport(mailStats)
    }).catch((err: Error) => toast.error(err.message))
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id])

  const handleSelectNode = (nodeId: string) => {
    setSelectedNodeId(nodeId)
    setLoadingReport(true)
    api.automations
      .report(id, nodeId === 'all' ? null : nodeId)
      .then(setEmailReport)
      .catch((err: Error) => toast.error(err.message))
      .finally(() => setLoadingReport(false))
  }

  const enrolled = (stats.active ?? 0) + (stats.completed ?? 0) + (stats.exited ?? 0) + (stats.failed ?? 0)
  const goalsReached = stats.goals_reached ?? stats.goalsReached ?? 0
  const counts = [
    ['Enrolled', enrolled],
    ['Active', stats.active ?? 0],
    ['Completed', stats.completed ?? 0],
    ['Goals reached', goalsReached],
    ['Exited', stats.exited ?? 0],
  ] as const

  const stepName = (nodeId: string | null) => {
    const node = nodes.find((item) => item.id === nodeId)
    if (!node) return nodeId ? 'Removed step' : '—'
    return node.label || node.kind
  }
  const contactOf = (enrollmentId: string) => {
    const row = enrollments.find((item) => item.id === enrollmentId)
    return row ? row.contactName || row.contactEmail : 'Contact'
  }

  const selectedNodeInfo = emailReport?.nodeBreakdown.find((n) => n.nodeId === selectedNodeId) ?? null

  const emailMetrics = emailReport
    ? [
        { label: 'Emails sent', value: emailReport.sent.toLocaleString(), detail: `${emailReport.delivered.toLocaleString()} delivered` },
        { label: 'Open rate', value: `${emailReport.openRate.toFixed(1)}%`, detail: `${emailReport.opened.toLocaleString()} opened` },
        { label: 'Click rate', value: `${emailReport.clickRate.toFixed(1)}%`, detail: `${emailReport.clicked.toLocaleString()} clicked` },
        { label: 'Bounced', value: emailReport.bounced.toLocaleString(), detail: `${emailReport.bounceRate.toFixed(1)}% bounce rate` },
      ]
    : []

  const getReportDocument = () =>
    buildAutomationReportDocument({
      name,
      selectedStepLabel: selectedNodeInfo?.label ?? null,
      counts,
      emailMetrics,
      nodeBreakdown: (emailReport?.nodeBreakdown ?? []).map((n) => [
        n.label,
        n.subject || '—',
        String(n.sent),
        `${n.openRate.toFixed(1)}% (${n.opened})`,
        `${n.clickRate.toFixed(1)}% (${n.clicked})`,
        String(n.bounced),
      ]),
      messages: (emailReport?.messages ?? []).map((m) => [
        m.toEmail,
        m.nodeLabel,
        MESSAGE_STATUS_LABEL[m.status] ?? m.status,
        fmtTime(m.sentAt),
        fmtTime(m.openedAt),
        fmtTime(m.clickedAt),
        m.error || '—',
      ]),
      enrollments: enrollments.map((row) => [
        row.contactName || 'Contact',
        row.contactEmail,
        ENROLLMENT_STATUS[row.status] ?? row.status,
        row.status === 'active' ? stepName(row.currentNodeId) : '—',
        row.status === 'active' && row.nextRunAt ? fmtTime(row.nextRunAt) : '—',
        fmtDate(row.createdAt),
      ]),
      steps: steps.map((step) => [
        fmtTime(step.createdAt),
        contactOf(step.enrollmentId),
        stepName(step.nodeId),
        ACTIONS[step.action] ?? step.action,
        stepResult(step),
      ]),
    })

  return (
    <div className="space-y-6">
      <PageHeader
        title={name}
        description="Funnel progress, per-email-step performance, and recipient delivery logs."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {emailReport && emailReport.nodeBreakdown.length > 0 && (
              <NativeSelect
                label="Email step filter"
                value={selectedNodeId}
                onChange={handleSelectNode}
                options={[
                  { label: 'All Email Steps', value: 'all' },
                  ...emailReport.nodeBreakdown.map((n) => ({
                    label: `${n.label}${n.sent ? ` (${n.sent} sent)` : ''}`,
                    value: n.nodeId,
                  })),
                ]}
              />
            )}
            <ExportReportMenu disabled={loading} getDocument={getReportDocument} />
            <Button variant="outline" nativeButton={false} render={<Link href={`/email/automations/${id}`} />}>Edit funnel</Button>
          </div>
        }
      />
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <KpiCardSkeleton key={idx} />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {counts.map(([label, value]) => (
              <KpiCard key={label} label={label} value={String(value)} />
            ))}
          </div>
          {emailReport && (
            <div className={`grid grid-cols-2 gap-4 sm:grid-cols-4 ${loadingReport ? 'opacity-60' : ''}`}>
              <KpiCard
                label={selectedNodeInfo ? `Sent (${selectedNodeInfo.label})` : 'Emails sent'}
                value={emailReport.sent.toLocaleString()}
                detail={`${emailReport.delivered.toLocaleString()} delivered`}
                icon={Send}
              />
              <KpiCard label="Open rate" value={`${emailReport.openRate.toFixed(1)}%`} detail={`${emailReport.opened.toLocaleString()} opened`} icon={MailOpen} />
              <KpiCard label="Click rate" value={`${emailReport.clickRate.toFixed(1)}%`} detail={`${emailReport.clicked.toLocaleString()} clicked`} icon={MousePointerClick} />
              <KpiCard label="Bounced" value={emailReport.bounced.toLocaleString()} detail={`${emailReport.bounceRate.toFixed(1)}% bounce rate`} icon={AlertTriangle} />
            </div>
          )}
        </div>
      )}

      {!loading && emailReport && emailReport.nodeBreakdown.length > 0 && (
        <Panel
          title="Email Step Performance"
          description="Delivery and engagement metrics for each Email node in this automation. Click any step to filter the report."
          actions={
            selectedNodeId !== 'all' ? (
              <Button size="sm" variant="outline" onClick={() => handleSelectNode('all')}>
                Show all steps
              </Button>
            ) : null
          }
          bodyClassName="p-0"
        >
          <TableWrap>
            <table className="w-full">
              <thead className="border-b border-border bg-muted/60">
                <tr>
                  <th scope="col" className={th}>Email Step</th>
                  <th scope="col" className={th}>Subject</th>
                  <th scope="col" className={thRight}>Sent</th>
                  <th scope="col" className={thRight}>Open Rate</th>
                  <th scope="col" className={thRight}>Click Rate</th>
                  <th scope="col" className={thRight}>Bounced</th>
                  <th scope="col" className={thRight}>Filter</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {emailReport.nodeBreakdown.map((n) => {
                  const isActive = selectedNodeId === n.nodeId
                  return (
                    <tr
                      key={n.nodeId}
                      className={`cursor-pointer transition-colors hover:bg-muted/40 ${isActive ? 'bg-primary/5' : ''}`}
                      onClick={() => handleSelectNode(isActive ? 'all' : n.nodeId)}
                    >
                      <td className={`${td} font-medium`}>
                        <div className="flex items-center gap-2">
                          <MailCheck className="size-3.5 shrink-0 text-primary" />
                          <span>{n.label}</span>
                        </div>
                      </td>
                      <td className={`${td} max-w-xs truncate text-muted-foreground`}>{n.subject || '—'}</td>
                      <td className={tdRight}>{n.sent.toLocaleString()}</td>
                      <td className={tdRight}>
                        <span className="font-semibold text-foreground">{n.openRate.toFixed(1)}%</span>
                        <span className="ml-1 text-xs text-muted-foreground">({n.opened})</span>
                      </td>
                      <td className={tdRight}>
                        <span>{n.clickRate.toFixed(1)}%</span>
                        <span className="ml-1 text-xs text-muted-foreground">({n.clicked})</span>
                      </td>
                      <td className={tdRight}>{n.bounced.toLocaleString()}</td>
                      <td className={tdRight}>
                        <span className="text-xs font-medium text-primary">
                          {isActive ? 'Showing' : 'View Step'}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
      )}

      <Panel
        title={selectedNodeInfo ? `Recipient delivery log — ${selectedNodeInfo.label}` : 'Recipient delivery log'}
        description={
          emailReport
            ? `${emailReport.messages.length} email${emailReport.messages.length === 1 ? '' : 's'} recorded${selectedNodeInfo ? ` for "${selectedNodeInfo.label}"` : ''}`
            : 'Per-recipient delivery and interaction timeline'
        }
        bodyClassName="p-0"
      >
        {loading || loadingReport ? (
          <TableSkeleton columns={6} rows={4} />
        ) : !emailReport || emailReport.messages.length === 0 ? (
          <EmptyState
            icon={MailCheck}
            title="No email deliveries recorded yet"
            description="Emails sent by this automation will show per-recipient delivery, opens, clicks, and bounces here."
          />
        ) : (
          <TableWrap>
            <table className="w-full">
              <thead className="border-b border-border bg-muted/60">
                <tr>
                  {['Recipient', 'Email Step', 'Status', 'Sent at', 'Opened', 'Clicked', 'Details'].map((heading) => (
                    <th key={heading} scope="col" className={th}>{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {emailReport.messages.map((m) => (
                  <tr key={m.id} className="transition-colors hover:bg-muted/40">
                    <td className={`${td} font-medium`}>{m.toEmail}</td>
                    <td className={`${td} text-muted-foreground`}>{m.nodeLabel}</td>
                    <td className={td}><StatusBadge status={MESSAGE_STATUS_LABEL[m.status] ?? m.status} /></td>
                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>{fmtTime(m.sentAt)}</td>
                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>{fmtTime(m.openedAt)}</td>
                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>{fmtTime(m.clickedAt)}</td>
                    <td className={`${td} max-w-xs truncate text-xs text-muted-foreground`}>{m.error || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>

      <Panel title="Enrollments" description="Contacts currently moving through or finished with this automation" bodyClassName="p-0">
        <div className="px-5 pt-4">
          <FilterBar>
            <SearchInput value={enrollmentQ} onChange={setEnrollmentQ} placeholder="Search enrollments" />
            <NativeSelect
              label="Status"
              value={enrollmentStatus}
              onChange={setEnrollmentStatus}
              options={[
                { label: 'All statuses', value: 'All statuses' },
                { label: 'In progress', value: 'active' },
                { label: 'Completed', value: 'completed' },
                { label: 'Exited', value: 'exited' },
                { label: 'Failed', value: 'failed' },
              ]}
            />
          </FilterBar>
        </div>
        {loading || loadingEnrollments ? (
          <TableSkeleton columns={5} rows={4} />
        ) : enrollments.length === 0 ? (
          <EmptyState icon={Users} title="No enrollments yet" description="Nobody has entered this funnel yet." />
        ) : (
          <TableWrap>
            <table className="w-full">
              <thead className="border-b border-border bg-muted/60">
                <tr>
                  {['Contact', 'Status', 'Current step', 'Next run', 'Started'].map((heading) => <th key={heading} scope="col" className={th}>{heading}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {enrollments.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-muted/40">
                    <td className={td}><span className="font-medium">{row.contactName || 'Contact'}</span><span className="block text-xs text-muted-foreground">{row.contactEmail}</span></td>
                    <td className={td}><StatusBadge status={ENROLLMENT_STATUS[row.status] ?? row.status} /></td>
                    <td className={`${td} text-muted-foreground`}>{row.status === 'active' ? stepName(row.currentNodeId) : '—'}</td>
                    <td className={`${td} text-muted-foreground`}>{row.status === 'active' && row.nextRunAt ? fmtTime(row.nextRunAt) : '—'}</td>
                    <td className={`${td} text-muted-foreground`}>{fmtDate(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
        <div className="px-5 pb-4">
          <ShowMoreButton shown={enrollments.length} total={enrollmentsTotal} loading={loadingMoreEnrollments} onClick={() => void loadMoreEnrollments()} />
        </div>
      </Panel>

      <Panel title="Step log" description="Chronological execution history for every automation action" bodyClassName="p-0">
        <div className="px-5 pt-4">
          <FilterBar>
            <SearchInput value={stepQ} onChange={setStepQ} placeholder="Search by contact" />
            <NativeSelect
              label="Action"
              value={stepAction}
              onChange={setStepAction}
              options={['All actions', ...Object.keys(ACTIONS)]}
            />
          </FilterBar>
        </div>
        {loading || loadingSteps ? (
          <TableSkeleton columns={5} rows={4} />
        ) : steps.length === 0 ? (
          <EmptyState icon={ListChecks} title="No step activity yet" description="Steps appear here as contacts move through the funnel." />
        ) : (
          <TableWrap>
            <table className="w-full">
              <thead className="border-b border-border bg-muted/60">
                <tr>
                  {['When', 'Contact', 'Step', 'Action', 'Result'].map((heading) => <th key={heading} scope="col" className={th}>{heading}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {steps.map((step) => (
                  <tr key={step.id} className="transition-colors hover:bg-muted/40">
                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>{fmtTime(step.createdAt)}</td>
                    <td className={td}>{contactOf(step.enrollmentId)}</td>
                    <td className={td}>{stepName(step.nodeId)}</td>
                    <td className={td}>{ACTIONS[step.action] ?? step.action}</td>
                    <td className={`${td} text-muted-foreground`}>{stepResult(step)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
        <div className="px-5 pb-4">
          <ShowMoreButton shown={steps.length} total={stepsTotal} loading={loadingMoreSteps} onClick={() => void loadMoreSteps()} />
        </div>
      </Panel>
    </div>
  )
}
