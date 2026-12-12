'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { MoreHorizontal, Plus, Workflow } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ConfirmDialog, EmptyState, FilterBar, NativeSelect, PageHeader, SearchInput, ShowMoreButton, StatusBadge, TableSkeleton, TableWrap, td, th, thRight, tdRight } from '@/components/app/shared'
import { api, type Automation } from '@/lib/api'
import { fmtDate } from '@/lib/format'
import { useDebouncedValue, usePagedList } from '@/lib/use-paged-list'

const STATUSES = ['All statuses', 'Draft', 'Active', 'Paused', 'Archived']

export default function AutomationsPage() {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('All statuses')
  const [listEpoch, setListEpoch] = useState(0)
  const [toDelete, setToDelete] = useState<Automation | null>(null)
  const [testing, setTesting] = useState<Automation | null>(null)

  const dq = useDebouncedValue(q, 300)
  const { rows, setRows, total, loading, loadingMore, error, loadMore } = usePagedList<Automation>(
    (page) =>
      api.automations.listPage({
        page,
        q: dq || undefined,
        status: status === 'All statuses' ? undefined : status,
      }),
    [dq, status, listEpoch],
  )

  useEffect(() => {
    if (error) toast.error(error)
  }, [error])

  async function create() {
    try {
      const triggerId = 'trig_' + Math.random().toString(36).slice(2, 8)
      const emailId = 'mail_' + Math.random().toString(36).slice(2, 8)
      const created = await api.automations.create({
        name: 'New automation',
        trigger: 'Contact subscribes',
        triggerType: 'contact_subscribed',
        nodes: [
          { id: triggerId, kind: 'Trigger', label: 'Contact subscribes', config: {}, position: { x: 300, y: 0 } },
          { id: emailId, kind: 'Email', label: 'Welcome Email', config: { subject: 'Welcome to our newsletter!' }, position: { x: 300, y: 170 } },
        ] as any,
        edges: [
          { id: 'edge_' + Math.random().toString(36).slice(2, 8), source: triggerId, target: emailId, sourceHandle: null },
        ] as any,
      })
      router.push(`/email/automations/${created.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create the automation')
    }
  }

  async function run(action: Promise<Automation>, message: string) {
    try {
      const saved = await action
      setRows((current) => current.map((row) => row.id === saved.id ? saved : row))
      toast.success(message)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'That action failed')
    }
  }

  return (
    <div>
      <PageHeader
        title="Email Automation"
        description="Build a funnel that sends, waits, and branches for each contact."
        actions={<Button onClick={() => { void create() }}><Plus /> New automation</Button>}
      />
      <FilterBar>
        <SearchInput value={q} onChange={setQ} placeholder="Search automations" />
        <NativeSelect label="Status" value={status} onChange={setStatus} options={STATUSES} />
      </FilterBar>
      {loading ? (
        <TableSkeleton columns={7} rows={5} />
      ) : (
      <TableWrap>
        <table className="w-full">
          <thead className="border-b border-border bg-muted/60">
            <tr>
              <th scope="col" className={th}>Name</th>
              <th scope="col" className={th}>Trigger</th>
              <th scope="col" className={th}>Status</th>
              <th scope="col" className={thRight}>Enrolled</th>
              <th scope="col" className={thRight}>Completed</th>
              <th scope="col" className={th}>Updated</th>
              <th scope="col" className={thRight}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr key={row.id} className="transition-colors hover:bg-muted/40">
                <td className={`${td} font-medium`}><Link href={`/email/automations/${row.id}`} className="hover:text-primary hover:underline">{row.name}</Link></td>
                <td className={`${td} text-muted-foreground`}>{row.trigger || '—'}</td>
                <td className={td}><StatusBadge status={row.status} /></td>
                <td className={tdRight}>{row.enrolledCount}</td>
                <td className={tdRight}>{row.completedCount}</td>
                <td className={`${td} text-muted-foreground`}>{fmtDate(row.updated)}</td>
                <td className={tdRight}>
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Actions for ${row.name}`} />}><MoreHorizontal /></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => router.push(`/email/automations/${row.id}`)}>Edit</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push(`/email/automations/${row.id}/activity`)}>Activity &amp; Report</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => { void run(api.automations.duplicate(row.id).then((copy) => { setRows((current) => [copy, ...current]); return copy }), 'Automation duplicated') }}>Duplicate</DropdownMenuItem>
                      {row.status !== 'Active' && <DropdownMenuItem onClick={() => { void run(api.automations.activate(row.id), 'Automation is live') }}>Activate</DropdownMenuItem>}
                      {row.status === 'Active' && (
                        <DropdownMenuItem onClick={async () => {
                          try {
                            const res = await api.automations.enrollSubscribers(row.id)
                            toast.success(`Enrolled ${res.enrolled} subscriber(s)`)
                            setListEpoch((n) => n + 1)
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : 'Could not enroll subscribers')
                          }
                        }}>
                          Enroll subscribers
                        </DropdownMenuItem>
                      )}
                      {row.status === 'Active' && <DropdownMenuItem onClick={() => { void run(api.automations.pause(row.id), 'Automation paused') }}>Pause</DropdownMenuItem>}
                      {row.status !== 'Archived' && <DropdownMenuItem onClick={() => { void run(api.automations.archive(row.id), 'Automation archived') }}>Archive</DropdownMenuItem>}
                      <DropdownMenuItem onClick={() => setTesting(row)}>Send test</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => setToDelete(row)}>Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <EmptyState icon={Workflow} title="No automations yet" description="Create a funnel, then connect a trigger to an email and a delay." />}
      </TableWrap>
      )}
      <ShowMoreButton shown={rows.length} total={total} loading={loadingMore} onClick={() => void loadMore()} />
      <Dialog open={!!testing} onOpenChange={(open) => !open && setTesting(null)}>
        <DialogContent>
          <form className="flex flex-col gap-4" onSubmit={(event) => {
            event.preventDefault()
            if (!testing) return
            const email = String(new FormData(event.currentTarget).get('email') || '')
            api.automations.test(testing.id, email)
              .then(() => { toast.success(`Test sent to ${email}`); setTesting(null) })
              .catch((err: Error) => toast.error(err.message))
          }}>
            <DialogHeader>
              <DialogTitle>Send a test</DialogTitle>
              <DialogDescription>Sends the first email step in “{testing?.name}” to one address. It does not enroll that person.</DialogDescription>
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
        open={!!toDelete}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete automation?"
        description={`“${toDelete?.name ?? 'This automation'}” and its waiting contacts will be removed.`}
        onConfirm={async () => {
          if (!toDelete) return
          await api.automations.remove(toDelete.id)
          setRows((current) => current.filter((row) => row.id !== toDelete.id))
          toast.success('Automation deleted')
        }}
      />
    </div>
  )
}
