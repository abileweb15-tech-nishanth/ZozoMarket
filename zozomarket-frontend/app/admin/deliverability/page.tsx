'use client'

import { useEffect, useState } from 'react'
import { Eye, RefreshCw, Search } from 'lucide-react'
import { PageHeader, Panel } from '@/components/app/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api, type AdminMessage } from '@/lib/api'

const STATUS_FILTERS = ['', 'sent', 'delivered', 'opened', 'clicked', 'bounced', 'complained', 'failed']

export default function AdminDeliverabilityPage() {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [messages, setMessages] = useState<AdminMessage[]>([])
  const [selectedMsg, setSelectedMsg] = useState<AdminMessage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async (targetPage = page, targetStatus = status) => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.admin.messages({
        q: q.trim() || undefined,
        status: targetStatus || undefined,
        page: targetPage,
        pageSize: 25,
      })
      setMessages(res.data)
      setTotal(res.total)
      setPages(res.pages)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load message logs')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load(page, status)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deliverability & Message Logs"
        description={`Inspect global email delivery events, opens, clicks, bounces, complaints, and errors (${total.toLocaleString()} total).`}
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading} className="gap-1.5">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setPage(1)
              void load(1, status)
            }}
            className="flex items-center gap-2"
          >
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Filter by recipient or subject…"
                className="pl-9"
              />
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((s) => (
              <Button
                key={s || 'all'}
                size="xs"
                variant={status === s ? 'default' : 'outline'}
                onClick={() => {
                  setStatus(s)
                  setPage(1)
                }}
              >
                {s ? s.charAt(0).toUpperCase() + s.slice(1) : 'All'}
              </Button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="pb-2.5 pr-4 font-medium">Recipient</th>
                <th className="pb-2.5 pr-4 font-medium">Subject</th>
                <th className="pb-2.5 pr-4 font-medium">Workspace</th>
                <th className="pb-2.5 pr-4 font-medium">Status</th>
                <th className="pb-2.5 pr-4 font-medium">Error / Bounce</th>
                <th className="pb-2.5 pr-4 text-right font-medium">Timestamp</th>
                <th className="pb-2.5 text-right font-medium">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {messages.map((m) => (
                <tr
                  key={m.id}
                  onClick={() => setSelectedMsg(m)}
                  className="cursor-pointer transition-colors hover:bg-muted/40"
                >
                  <td className="py-3 pr-4 font-medium">{m.toEmail}</td>
                  <td className="py-3 pr-4 max-w-xs truncate">{m.subject || '—'}</td>
                  <td className="py-3 pr-4 text-xs text-muted-foreground">{m.workspaceName}</td>
                  <td className="py-3 pr-4">
                    <Badge
                      variant={
                        m.status === 'bounced' || m.status === 'complained' || m.status === 'failed'
                          ? 'destructive'
                          : 'secondary'
                      }
                    >
                      {m.status}
                    </Badge>
                  </td>
                  <td className="py-3 pr-4 max-w-xs truncate text-xs text-destructive">
                    {m.error || m.bounceType || '—'}
                  </td>
                  <td className="py-3 pr-4 text-right text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(m.sentAt || m.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedMsg(m)
                      }}
                      className="gap-1"
                    >
                      <Eye className="size-3.5" />
                      View
                    </Button>
                  </td>
                </tr>
              ))}
              {!loading && messages.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted-foreground">
                    No email messages match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {pages > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
            <span>
              Page {page} of {pages}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="xs" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button variant="outline" size="xs" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </Panel>

      <Dialog open={Boolean(selectedMsg)} onOpenChange={(open) => !open && setSelectedMsg(null)}>
        <DialogContent className="sm:max-w-xl p-6 overflow-hidden">
          <DialogHeader className="min-w-0 pr-8">
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <span>Message Log Details</span>
              {selectedMsg && (
                <Badge
                  variant={
                    selectedMsg.status === 'bounced' ||
                    selectedMsg.status === 'complained' ||
                    selectedMsg.status === 'failed'
                      ? 'destructive'
                      : 'secondary'
                  }
                >
                  {selectedMsg.status}
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription className="break-all">{selectedMsg?.toEmail}</DialogDescription>
          </DialogHeader>
          {selectedMsg && (
            <div className="min-w-0 space-y-4 text-sm">
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/20 p-3.5 text-xs sm:grid-cols-2">
                <div className="min-w-0 sm:col-span-2">
                  <p className="text-muted-foreground">Subject</p>
                  <p className="mt-0.5 font-medium text-foreground break-words">{selectedMsg.subject || '—'}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-muted-foreground">Workspace</p>
                  <p className="mt-0.5 font-medium text-foreground break-all">{selectedMsg.workspaceName}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-muted-foreground">Message ID</p>
                  <p className="mt-0.5 font-mono text-foreground break-all">{selectedMsg.id}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-muted-foreground">Sent At</p>
                  <p className="mt-0.5 text-foreground">
                    {selectedMsg.sentAt ? new Date(selectedMsg.sentAt).toLocaleString() : '—'}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-muted-foreground">Opened At</p>
                  <p className="mt-0.5 text-foreground">
                    {selectedMsg.openedAt ? new Date(selectedMsg.openedAt).toLocaleString() : '—'}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-muted-foreground">Clicked At</p>
                  <p className="mt-0.5 text-foreground">
                    {selectedMsg.clickedAt ? new Date(selectedMsg.clickedAt).toLocaleString() : '—'}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-muted-foreground">Bounced / Complained</p>
                  <p className="mt-0.5 text-foreground">
                    {selectedMsg.bouncedAt
                      ? new Date(selectedMsg.bouncedAt).toLocaleString()
                      : selectedMsg.complainedAt
                        ? new Date(selectedMsg.complainedAt).toLocaleString()
                        : '—'}
                  </p>
                </div>
              </div>
              {(selectedMsg.error || selectedMsg.bounceType) && (
                <div className="min-w-0 space-y-1.5">
                  <p className="text-xs font-medium text-destructive">Error / Bounce Details</p>
                  <div className="w-full rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 font-mono text-xs text-destructive break-words whitespace-pre-wrap">
                    {selectedMsg.bounceType ? `[${selectedMsg.bounceType}] ` : ''}
                    {selectedMsg.error || 'No additional error text recorded.'}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
