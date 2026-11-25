'use client'

import Link from 'next/link'
import { use, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { EmptyState, KpiCard, KpiCardSkeleton, PageHeader, Panel, StatusBadge, TableSkeleton, TableWrap, td, th } from '@/components/app/shared'
import { api, type AutomationEnrollment, type AutomationStep, type FlowNode } from '@/lib/api'
import { fmtDate } from '@/lib/format'
import { ListChecks, Users } from 'lucide-react'

const ENROLLMENT_STATUS: Record<string, string> = {
  active: 'In progress',
  completed: 'Completed',
  exited: 'Exited',
  failed: 'Failed',
}

const ACTIONS: Record<string, string> = {
  started: 'Started',
  email: 'Email sent',
  delayed: 'Waiting',
  condition: 'Checked condition',
  add_tag: 'Added tag',
  remove_tag: 'Removed tag',
  goal: 'Goal reached',
  completed: 'Finished',
  exited: 'Left the automation',
  failed: 'Failed',
}

const fmtTime = (value: string) =>
  new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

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
  const [enrollments, setEnrollments] = useState<AutomationEnrollment[]>([])
  const [steps, setSteps] = useState<AutomationStep[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    Promise.all([
      api.automations.get(id),
      api.automations.stats(id),
      api.automations.enrollments(id),
      api.automations.steps(id),
    ]).then(([automation, counts, people, log]) => {
      if (!active) return
      setName(automation.name)
      setNodes(automation.nodes ?? [])
      setStats(counts)
      setEnrollments(people)
      setSteps(log)
    }).catch((err: Error) => toast.error(err.message))
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id])

  const enrolled = (stats.active ?? 0) + (stats.completed ?? 0) + (stats.exited ?? 0) + (stats.failed ?? 0)
  const counts = [
    ['Enrolled', enrolled],
    ['Active', stats.active ?? 0],
    ['Completed', stats.completed ?? 0],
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

  return (
    <div className="space-y-6">
      <PageHeader
        title={name}
        description="People in this funnel and the steps they have taken."
        actions={<Button variant="outline" nativeButton={false} render={<Link href={`/email/automations/${id}`} />}>Edit funnel</Button>}
      />
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <KpiCardSkeleton key={idx} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {counts.map(([label, value]) => (
            <KpiCard key={label} label={label} value={String(value)} />
          ))}
        </div>
      )}

      <Panel title="Enrollments" description="Contacts currently moving through or finished with this automation" bodyClassName="p-0">
        {loading ? (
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
      </Panel>

      <Panel title="Step log" description="Chronological execution history for every automation action" bodyClassName="p-0">
        {loading ? (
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
      </Panel>
    </div>
  )
}
