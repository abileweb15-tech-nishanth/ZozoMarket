'use client'

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Bell, Check, RefreshCw, Workflow, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { api, type PendingAutomationApproval } from '@/lib/api'
import { getAccessToken } from '@/lib/session'
import { cn } from '@/lib/utils'

type ApprovalContextValue = {
  pending: PendingAutomationApproval[]
  drawerOpen: boolean
  setDrawerOpen: (open: boolean) => void
  busyIds: Set<string>
  refreshing: boolean
  refresh: () => Promise<void>
  approve: (item: PendingAutomationApproval) => Promise<void>
  reject: (item: PendingAutomationApproval) => Promise<void>
  bulkDecide: (decision: 'approve' | 'reject') => Promise<void>
}

const ApprovalContext = createContext<ApprovalContextValue | null>(null)

export function useApprovalNotifications() {
  const ctx = useContext(ApprovalContext)
  if (!ctx) throw new Error('useApprovalNotifications must be used inside ApprovalNotificationProvider')
  return ctx
}

export function ApprovalNotificationProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<PendingAutomationApproval[]>([])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [trayDismissed, setTrayDismissed] = useState(false)
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set())
  const [refreshing, setRefreshing] = useState(false)
  const seenIdsRef = useRef<Set<string>>(new Set())

  const refresh = useCallback(async () => {
    if (!getAccessToken()) return
    setRefreshing(true)
    try {
      const items = await api.automations.approvals.listPending()
      setPending(items)
      // Re-open the slide-in side tray automatically whenever a brand-new approval arrives
      const hasNew = items.some((item) => !seenIdsRef.current.has(item.id))
      if (hasNew && items.length > 0) {
        setTrayDismissed(false)
      }
      seenIdsRef.current = new Set(items.map((item) => item.id))
    } catch {
      // Ignore silent background poll failures
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const onEvent = () => {
      setTrayDismissed(false)
      void refresh()
    }
    window.addEventListener('zozo-approvals', onEvent)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refresh()
      }
    }, 15_000)
    return () => {
      window.removeEventListener('zozo-approvals', onEvent)
      window.clearInterval(timer)
    }
  }, [refresh])

  const markBusy = (ids: string[], on: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }

  const approve = useCallback(async (item: PendingAutomationApproval) => {
    markBusy([item.id], true)
    try {
      await api.automations.approvals.approve(item.id)
      setPending((prev) => prev.filter((p) => p.id !== item.id))
      toast.success(`Allowed "${item.automationName}" for ${item.contactName}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not approve automation trigger')
    } finally {
      markBusy([item.id], false)
    }
  }, [])

  const reject = useCallback(async (item: PendingAutomationApproval) => {
    markBusy([item.id], true)
    try {
      await api.automations.approvals.reject(item.id)
      setPending((prev) => prev.filter((p) => p.id !== item.id))
      toast.info(`Rejected "${item.automationName}" for ${item.contactName}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reject automation trigger')
    } finally {
      markBusy([item.id], false)
    }
  }, [])

  const bulkDecide = useCallback(
    async (decision: 'approve' | 'reject') => {
      const ids = pending.map((p) => p.id)
      if (ids.length === 0) return
      markBusy(ids, true)
      try {
        const res = await api.automations.approvals.bulkDecide(ids, decision)
        setPending([])
        toast.success(
          decision === 'approve'
            ? `Allowed ${res.affected} automation trigger${res.affected === 1 ? '' : 's'}`
            : `Rejected ${res.affected} automation trigger${res.affected === 1 ? '' : 's'}`,
        )
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Bulk action failed')
      } finally {
        markBusy(ids, false)
      }
    },
    [pending],
  )

  const showFloatingTray = pending.length > 0 && !trayDismissed && !drawerOpen

  return (
    <ApprovalContext.Provider
      value={{
        pending,
        drawerOpen,
        setDrawerOpen,
        busyIds,
        refreshing,
        refresh,
        approve,
        reject,
        bulkDecide,
      }}
    >
      {children}

      {/* Slide-in side notification card (right side) */}
      <div
        aria-live="polite"
        className={cn(
          'fixed right-4 bottom-4 z-50 w-[380px] max-w-[calc(100vw-2rem)] transition-all duration-300 ease-out',
          showFloatingTray
            ? 'translate-x-0 opacity-100 pointer-events-auto'
            : 'translate-x-[120%] opacity-0 pointer-events-none',
        )}
      >
        {pending.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
                  <Workflow className="size-3.5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-xs font-semibold text-foreground">
                      Pending approvals
                    </p>
                    <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                      {pending.length}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    Confirm automation triggers before sending
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Minimize notification"
                onClick={() => setTrayDismissed(true)}
                className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="max-h-72 divide-y divide-border overflow-y-auto">
              {pending.slice(0, 2).map((item) => {
                const busy = busyIds.has(item.id)
                return (
                  <div key={item.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {item.automationName}
                      </p>
                      <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {item.triggerLabel}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{item.contactName}</span> ·{' '}
                      {item.contactEmail}
                    </p>
                    <div className="mt-2.5 flex items-center justify-end gap-1.5">
                      <Button
                        size="xs"
                        variant="ghost"
                        className="h-7 px-2.5 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        disabled={busy}
                        onClick={() => void reject(item)}
                      >
                        Reject
                      </Button>
                      <Button
                        size="xs"
                        variant={pending.length === 1 ? 'default' : 'outline'}
                        className="h-7 gap-1 px-2.5 text-xs"
                        disabled={busy}
                        onClick={() => void approve(item)}
                      >
                        <Check className="size-3" />
                        Allow
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>

            {pending.length > 1 && (
              <div className="flex items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  View all ({pending.length})
                </button>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    disabled={busyIds.size > 0}
                    onClick={() => void bulkDecide('reject')}
                  >
                    Reject all
                  </Button>
                  <Button
                    size="xs"
                    variant="default"
                    className="h-7 px-2.5 text-xs"
                    disabled={busyIds.size > 0}
                    onClick={() => void bulkDecide('approve')}
                  >
                    Allow all
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right-side full drawer opened from header bell or "View all" */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="right" className="flex w-full max-w-md flex-col p-0">
          <SheetHeader className="border-b border-border px-5 py-4">
            <div className="flex items-center justify-between pr-6">
              <SheetTitle className="flex items-center gap-2 text-sm font-semibold">
                <span className="flex size-7 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
                  <Workflow className="size-3.5" aria-hidden />
                </span>
                Automation Approvals
              </SheetTitle>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Refresh pending approvals"
                disabled={refreshing}
                onClick={() => void refresh()}
              >
                <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
              </Button>
            </div>
            <SheetDescription className="text-xs">
              Confirm whether newly added contacts should trigger active email automations.
            </SheetDescription>
          </SheetHeader>

          {pending.length > 1 && (
            <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-5 py-2.5">
              <span className="text-xs text-muted-foreground tabular-nums">
                {pending.length} requests waiting
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2.5 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  disabled={busyIds.size > 0}
                  onClick={() => void bulkDecide('reject')}
                >
                  Reject all
                </Button>
                <Button
                  size="sm"
                  variant="default"
                  className="h-7 px-3 text-xs"
                  disabled={busyIds.size > 0}
                  onClick={() => void bulkDecide('approve')}
                >
                  Allow all
                </Button>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4">
            {pending.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Check className="size-5" />
                </span>
                <p className="text-sm font-medium">All caught up</p>
                <p className="max-w-xs text-xs text-muted-foreground">
                  When a new contact is added and matches an active automation, you&apos;ll see a
                  permission prompt here.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {pending.map((item) => {
                  const busy = busyIds.has(item.id)
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">{item.automationName}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">{item.contactName}</span> · {item.contactEmail}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            Source: {item.contactSource}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {item.triggerLabel}
                        </span>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 px-3 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          disabled={busy}
                          onClick={() => void reject(item)}
                        >
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          variant={pending.length === 1 ? 'default' : 'outline'}
                          className="h-8 gap-1.5 px-3 text-xs"
                          disabled={busy}
                          onClick={() => void approve(item)}
                        >
                          <Check className="size-3.5" />
                          Allow &amp; Trigger
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </ApprovalContext.Provider>
  )
}

export function ApprovalBellButton() {
  const { pending, setDrawerOpen } = useApprovalNotifications()
  const count = pending.length
  return (
    <Button
      variant="ghost"
      size="icon"
      type="button"
      aria-label={count > 0 ? `${count} pending automation approvals` : 'Automation approvals'}
      title={count > 0 ? `${count} pending automation approvals` : 'Automation approvals'}
      onClick={() => setDrawerOpen(true)}
      className="relative"
    >
      <Bell className="size-4" />
      {count > 0 && (
        <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Button>
  )
}
