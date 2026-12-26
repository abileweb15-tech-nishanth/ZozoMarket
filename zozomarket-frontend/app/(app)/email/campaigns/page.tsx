'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { MoreHorizontal, Plus, Inbox } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { PageHeader, SearchInput, NativeSelect, FilterBar, StatusBadge, TableSkeleton, TableWrap, ConfirmDialog, EmptyState, ShowMoreButton, th, td, thRight, tdRight } from '@/components/app/shared'
import { SegmentSelect } from '@/components/app/segment-select'
import { api, type EmailCampaign, type Segment } from '@/lib/api'
import { fmt, fmtDate } from '@/lib/format'
import { useDebouncedValue, usePagedList } from '@/lib/use-paged-list'

function periodRange(period: string): { from?: string; to?: string } {
  if (period === 'All time') return {}
  const today = new Date()
  const to = today.toISOString().slice(0, 10)
  if (period === 'Last 30 days') {
    const from = new Date(today.getTime() - 30 * 86400_000).toISOString().slice(0, 10)
    return { from, to }
  }
  if (period === 'Last 90 days') {
    const from = new Date(today.getTime() - 90 * 86400_000).toISOString().slice(0, 10)
    return { from, to }
  }
  if (period === 'This year') return { from: `${today.getFullYear()}-01-01`, to }
  return {}
}

const pct = (v: number | null) => (v === null ? '—' : `${v}%`)

export default function CampaignsPage() {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('All statuses')
  const [period, setPeriod] = useState('All time')
  const [toDelete, setToDelete] = useState<EmailCampaign | null>(null)
  const [sendingNow, setSendingNow] = useState<EmailCampaign | null>(null)
  const [viewing, setViewing] = useState<EmailCampaign | null>(null)
  const [testing, setTesting] = useState<EmailCampaign | null>(null)
  const [statusEdit, setStatusEdit] = useState<EmailCampaign | null>(null)
  const [nextStatus, setNextStatus] = useState<'Draft' | 'Scheduled'>('Draft')
  const [segments, setSegments] = useState<Segment[]>([])
  const [scheduleAudienceMode, setScheduleAudienceMode] = useState<'keep' | 'all' | 'segment'>('keep')
  const [scheduleSegmentId, setScheduleSegmentId] = useState('')

  const dq = useDebouncedValue(q, 300)
  const range = periodRange(period)
  const { rows, setRows, total, loading, loadingMore, error, loadMore } = usePagedList<EmailCampaign>(
    (page) =>
      api.campaigns.listPage({
        page,
        q: dq || undefined,
        status: status === 'All statuses' ? undefined : status,
        from: range.from,
        to: range.to,
      }),
    [dq, status, period],
  )

  useEffect(() => {
    if (error) toast.error(error)
  }, [error])

  return (
    <div>
      <PageHeader
        title="Email Campaigns"
        description="Create, schedule, and track your email campaigns."
        actions={<Button nativeButton={false} render={<Link href="/email/builder" />}><Plus /> Create Email Campaign</Button>}
      />
      <FilterBar>
        <SearchInput value={q} onChange={setQ} placeholder="Search campaigns" />
        <NativeSelect label="Status" value={status} onChange={setStatus} options={['All statuses', 'Draft', 'Scheduled', 'Sending', 'Sent', 'Failed']} />
        <NativeSelect label="Date" value={period} onChange={setPeriod} options={['All time', 'Last 30 days', 'Last 90 days', 'This year']} />
      </FilterBar>
      {loading ? (
        <TableSkeleton columns={8} rows={6} />
      ) : (
      <TableWrap>
        <table className="w-full">
          <thead className="border-b border-border bg-muted/60">
            <tr>
              <th scope="col" className={th}>Campaign</th>
              <th scope="col" className={th}>Subject</th>
              <th scope="col" className={th}>Audience</th>
              <th scope="col" className={th}>Status</th>
              <th scope="col" className={th}>Date</th>
              <th scope="col" className={thRight}>Recipients</th>
              <th scope="col" className={thRight}>Open</th>
              <th scope="col" className={thRight}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((c) => (
              <tr key={c.id} className="transition-colors hover:bg-muted/40">
                <td className={`${td} font-medium`}><Link href={`/email/builder?campaign=${c.id}`} className="hover:text-primary hover:underline">{c.name}</Link></td>
                <td className={`${td} max-w-52 truncate text-muted-foreground`}>{c.subject || '—'}</td>
                <td className={`${td} text-muted-foreground`}>{c.audience || 'All subscribers'}</td>
                <td className={td}><StatusBadge status={c.status} /></td>
                <td className={`${td} text-muted-foreground`}>{fmtDate(c.date)}</td>
                <td className={tdRight}>{fmt(c.recipients)}</td>
                <td className={tdRight}>{pct(c.open)}</td>
                <td className={tdRight}>
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Actions for ${c.name}`} />}><MoreHorizontal /></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setViewing(c)}>View</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push(`/email/builder?campaign=${c.id}`)}>Edit</DropdownMenuItem>
                      {(c.status === 'Draft' || c.status === 'Scheduled') && (
                        <DropdownMenuItem onClick={() => {
                          setStatusEdit(c)
                          setNextStatus(c.status === 'Scheduled' ? 'Scheduled' : 'Draft')
                          setScheduleAudienceMode(c.segmentId ? 'segment' : 'keep')
                          setScheduleSegmentId(c.segmentId || '')
                          if (segments.length === 0) {
                            api.segments.list().then(setSegments).catch(() => setSegments([]))
                          }
                        }}>
                          Change status
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onClick={() => setTesting(c)}>Send test</DropdownMenuItem>
                      {(c.status === 'Draft' || c.status === 'Failed') && (
                        <DropdownMenuItem onClick={() => setSendingNow(c)}>Send now</DropdownMenuItem>
                      )}
                      {c.status === 'Scheduled' && <DropdownMenuItem onClick={async () => {
                        try {
                          const saved = await api.campaigns.unschedule(c.id)
                          setRows((current) => current.map((row) => row.id === c.id ? { ...row, ...saved, status: 'Draft' } : row))
                          toast.success('Campaign moved back to draft')
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : 'Could not unschedule')
                        }
                      }}>Unschedule</DropdownMenuItem>}
                      <DropdownMenuItem onClick={async () => {
                        try {
                          const newCampaign = await api.campaigns.duplicate(c.id)
                          setRows((r) => [newCampaign, ...r])
                          toast.success('Campaign duplicated')
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : 'Could not duplicate')
                        }
                      }}>Duplicate</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push(`/email/campaigns/${c.id}/report`)}>View Report</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => setToDelete(c)}>Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <EmptyState icon={Inbox} title="No campaigns found" description="Try adjusting your search or filters." />}
      </TableWrap>
      )}
      <ShowMoreButton shown={rows.length} total={total} loading={loadingMore} onClick={() => void loadMore()} />

      <Dialog open={!!statusEdit} onOpenChange={(open) => !open && setStatusEdit(null)}>
        <DialogContent>
          <form className="flex flex-col gap-4" onSubmit={async (event) => {
            event.preventDefault()
            if (!statusEdit) return
            const form = new FormData(event.currentTarget)
            try {
              if (nextStatus === 'Draft') {
                const saved = statusEdit.status === 'Scheduled'
                  ? await api.campaigns.unschedule(statusEdit.id)
                  : statusEdit
                setRows((current) => current.map((row) => row.id === statusEdit.id ? { ...row, ...saved, status: 'Draft' } : row))
                toast.success('Saved as draft')
              } else {
                if (scheduleAudienceMode === 'segment') {
                  if (!scheduleSegmentId) {
                    toast.error('Choose a list or segment')
                    return
                  }
                  const seg = segments.find((s) => s.id === scheduleSegmentId)
                  await api.campaigns.update(statusEdit.id, {
                    audience: `List: ${seg?.name || 'Selected segment'}`,
                    audienceTags: [],
                    segmentId: scheduleSegmentId,
                  })
                } else if (scheduleAudienceMode === 'all') {
                  await api.campaigns.update(statusEdit.id, {
                    audience: 'All subscribers',
                    audienceTags: [],
                    segmentId: null,
                  })
                }
                const saved = await api.campaigns.schedule(
                  statusEdit.id,
                  new Date(`${form.get('date')}T${form.get('time')}`).toISOString(),
                )
                setRows((current) => current.map((row) => row.id === statusEdit.id ? { ...row, ...saved, status: 'Scheduled' } : row))
                toast.success('Campaign scheduled')
              }
              setStatusEdit(null)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Could not update campaign')
            }
          }}>
            <DialogHeader>
              <DialogTitle>Change status</DialogTitle>
              <DialogDescription>“{statusEdit?.name}” is {statusEdit?.status}. Choose Draft to keep editing, or Scheduled to send it later.</DialogDescription>
            </DialogHeader>
            <NativeSelect label="Status" value={nextStatus} onChange={(value) => setNextStatus(value as 'Draft' | 'Scheduled')} options={['Draft', 'Scheduled']} />
            {nextStatus === 'Scheduled' && (
              <>
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium">Audience</span>
                  <NativeSelect
                    label="Audience"
                    value={scheduleAudienceMode}
                    onChange={(v) => setScheduleAudienceMode(v as 'keep' | 'all' | 'segment')}
                    options={[
                      { label: `Current (${statusEdit?.audience || 'All subscribers'})`, value: 'keep' },
                      { label: 'All subscribers', value: 'all' },
                      { label: 'List or segment', value: 'segment' },
                    ]}
                  />
                  {scheduleAudienceMode === 'segment' && (
                    <SegmentSelect
                      segments={segments}
                      value={scheduleSegmentId}
                      onChange={(segId) => setScheduleSegmentId(segId)}
                      placeholder="Choose a list or segment…"
                    />
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5"><label className="text-sm font-medium" htmlFor="status-date">Date</label><Input id="status-date" name="date" type="date" required /></div>
                  <div className="flex flex-col gap-1.5"><label className="text-sm font-medium" htmlFor="status-time">Time</label><Input id="status-time" name="time" type="time" required defaultValue="09:00" /></div>
                </div>
              </>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStatusEdit(null)}>Cancel</Button>
              <Button type="submit">Save status</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={!!testing} onOpenChange={(open) => !open && setTesting(null)}>
        <DialogContent>
          <form className="flex flex-col gap-4" onSubmit={(event) => {
            event.preventDefault()
            const email = String(new FormData(event.currentTarget).get('email') || '')
            if (!testing) return
            api.campaigns.test(testing.id, [email])
              .then((result) => { toast.success(`Test sent to ${result.affected} address`); setTesting(null) })
              .catch((err: Error) => toast.error(err.message))
          }}>
            <DialogHeader>
              <DialogTitle>Send test</DialogTitle>
              <DialogDescription>Sends “{testing?.name}” with the workspace from name and address.</DialogDescription>
            </DialogHeader>
            <Input name="email" type="email" required placeholder="Email address" aria-label="Email address" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTesting(null)}>Cancel</Button>
              <Button type="submit">Send test</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!sendingNow}
        onOpenChange={(o) => !o && setSendingNow(null)}
        title="Send campaign now?"
        description={`“${sendingNow?.name}” will be dispatched immediately to ${sendingNow?.audience || 'All subscribers'}.`}
        confirmLabel="Send now"
        onConfirm={async () => {
          if (!sendingNow) return
          const saved = await api.campaigns.send(sendingNow.id)
          setRows((current) => current.map((row) => row.id === sendingNow.id ? { ...row, ...saved } : row))
          toast.success(`Sending campaign to ${saved.recipients ?? 0} subscribers`)
        }}
      />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete campaign?"
        description={`“${toDelete?.name}” will be permanently removed. This cannot be undone.`}
        onConfirm={async () => {
          if (!toDelete) return
          await api.campaigns.delete(toDelete.id)
          setRows((r) => r.filter((x) => x.id !== toDelete.id))
          toast.success('Campaign deleted')
        }}
      />
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{viewing?.name}</DialogTitle>
            <DialogDescription>{viewing?.type} · {viewing?.audience}</DialogDescription>
          </DialogHeader>
          {viewing && (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <dt className="text-muted-foreground">Status</dt><dd><StatusBadge status={viewing.status} /></dd>
              <dt className="text-muted-foreground">Date</dt><dd>{fmtDate(viewing.date)}</dd>
              <dt className="text-muted-foreground">Recipients</dt><dd>{fmt(viewing.recipients)}</dd>
              <dt className="text-muted-foreground">Open / Click</dt><dd>{pct(viewing.open)} / {pct(viewing.click)}</dd>
            </dl>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
