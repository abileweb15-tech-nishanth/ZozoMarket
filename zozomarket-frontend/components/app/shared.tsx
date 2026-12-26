'use client'

import { Search, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-border/60 pb-5 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">{title}</h1>
        {description && <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({ title, description, actions, children, className, bodyClassName }: {
  title?: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string
}) {
  return (
    <section className={cn('overflow-hidden rounded-xl border border-border bg-card', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div>
            {title && <h2 className="text-sm font-semibold tracking-tight">{title}</h2>}
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      <div data-slot="panel-body" className={cn('p-5', bodyClassName)}>{children}</div>
    </section>
  )
}

export function KpiCard({ label, value, detail, trend, icon: Icon }: { label: string; value: string; detail?: string | null; trend?: number; icon?: LucideIcon }) {
  const up = (trend ?? 0) >= 0
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {Icon && (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Icon className="size-4" aria-hidden />
          </span>
        )}
      </div>
      <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
      {detail ? <span className="-mt-1 text-xs text-muted-foreground">{detail}</span> : null}
      {trend !== undefined && (
        <span className={cn('flex items-center gap-1 text-xs font-medium tabular-nums', up ? 'text-success' : 'text-destructive')}>
          {up ? <TrendingUp className="size-3.5" aria-hidden /> : <TrendingDown className="size-3.5" aria-hidden />}
          {up ? '+' : ''}{trend}% <span className="font-normal text-muted-foreground">vs last period</span>
        </span>
      )}
    </div>
  )
}

const tone: Record<string, string> = {
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-warning',
  error: 'bg-destructive/10 text-destructive',
  info: 'bg-accent text-accent-foreground',
  neutral: 'bg-muted text-muted-foreground border border-border',
}
const dotTone: Record<string, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-destructive',
  info: 'bg-accent-foreground',
  neutral: 'bg-muted-foreground/60',
}
const statusTone: Record<string, keyof typeof tone> = {
  Sent: 'success', Published: 'success', Active: 'success', Connected: 'success', Subscribed: 'success', Paid: 'success', Live: 'success', Verified: 'success',
  Completed: 'success', 'In progress': 'info', Exited: 'neutral', Archived: 'neutral',
  Scheduled: 'info', Sending: 'warning', Paused: 'warning', 'Needs attention': 'warning', Pending: 'warning', 'Sandbox': 'warning',
  Failed: 'error', Unsubscribed: 'error', Disconnected: 'neutral', Draft: 'neutral', 'Not connected': 'neutral',
}
export function StatusBadge({ status }: { status: string }) {
  const kind = statusTone[status] ?? 'neutral'
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', tone[kind])}>
      <span className={cn('size-1.5 shrink-0 rounded-full', dotTone[kind])} aria-hidden />
      {status}
    </span>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cn('relative w-full sm:w-64', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="bg-background pl-9" />
    </div>
  )
}

export function NativeSelect({ label, value, onChange, options, size = 'default', className }: { label: string; value: string; onChange: (v: string) => void; options: readonly (string | { label: string; value: string })[]; size?: 'default' | 'sm'; className?: string }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'rounded-lg border border-input bg-background focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-sm',
        className,
      )}
    >
      {options.map((o) => {
        const val = typeof o === 'string' ? o : o.value
        const text = typeof o === 'string' ? o : o.label
        return <option key={val} value={val}>{text}</option>
      })}
    </select>
  )
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: readonly T[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex h-9 max-w-full items-center overflow-x-auto rounded-lg border border-border bg-background p-0.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => onChange(o)}
          className={cn('h-7.5 rounded-md px-2.5 text-xs sm:text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring', value === o ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:text-foreground')}
        >
          {o}
        </button>
      ))}
    </div>
  )
}

export function FilterBar({ children }: { children: React.ReactNode }) {
  return <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">{children}</div>
}

export function ShowMoreButton({
  shown,
  total,
  loading,
  onClick,
}: {
  shown: number
  total: number
  loading?: boolean
  onClick: () => void
}) {
  if (total <= 0 || shown >= total) return null
  return (
    <div className="mt-4 flex flex-col items-center gap-1.5">
      <Button variant="outline" onClick={onClick} disabled={loading}>
        {loading ? 'Loading…' : 'Show more'}
      </Button>
      <p className="text-xs text-muted-foreground">
        {shown} of {total}
      </p>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Icon className="size-6 text-muted-foreground" aria-hidden />
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      {action}
    </div>
  )
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = 'Delete', onConfirm }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description: string; confirmLabel?: string; onConfirm: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="destructive" onClick={() => { onConfirm(); onOpenChange(false) }}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function SimulatedNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-border bg-muted px-3 py-2 text-xs text-muted-foreground">{children}</p>
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full max-w-full overflow-x-auto rounded-xl border border-border bg-card in-data-[slot=panel-body]:rounded-none in-data-[slot=panel-body]:border-0">
      {children}
    </div>
  )
}

export const th = 'px-4 py-3 text-left text-xs font-medium text-muted-foreground whitespace-nowrap'
export const td = 'px-4 py-3 text-sm whitespace-nowrap'
export const thRight = 'px-4 py-3 text-right text-xs font-medium text-muted-foreground whitespace-nowrap'
export const tdRight = 'px-4 py-3 text-right text-sm tabular-nums whitespace-nowrap'

export function KpiCardSkeleton({ withDetail = false }: { withDetail?: boolean }) {
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="size-8 rounded-lg" />
      </div>
      <Skeleton className="h-8 w-20" />
      {withDetail && <Skeleton className="h-3.5 w-28" />}
      <Skeleton className="h-3.5 w-32" />
    </div>
  )
}

export function PanelChartSkeleton({ title, description }: { title?: string; description?: string }) {
  return (
    <Panel title={title} description={description}>
      <div className="flex h-[240px] flex-col justify-end gap-3 pt-4">
        <div className="flex flex-1 items-end gap-3 px-2">
          <Skeleton className="h-[45%] flex-1 rounded-t-md" />
          <Skeleton className="h-[70%] flex-1 rounded-t-md" />
          <Skeleton className="h-[55%] flex-1 rounded-t-md" />
          <Skeleton className="h-[85%] flex-1 rounded-t-md" />
          <Skeleton className="h-[60%] flex-1 rounded-t-md" />
          <Skeleton className="h-[75%] flex-1 rounded-t-md" />
        </div>
        <div className="flex justify-between gap-2 px-2">
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-12" />
        </div>
      </div>
    </Panel>
  )
}

export function TableSkeleton({
  columns,
  rows = 5,
}: {
  columns: number
  rows?: number
}) {
  return (
    <TableWrap>
      <table className="w-full">
        <thead className="border-b border-border bg-muted/60">
          <tr>
            {Array.from({ length: columns }).map((_, idx) => (
              <th key={idx} className={th}>
                <Skeleton className="h-3.5 w-20" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {Array.from({ length: rows }).map((_, rIdx) => (
            <tr key={rIdx}>
              {Array.from({ length: columns }).map((_, cIdx) => (
                <td key={cIdx} className={td}>
                  <Skeleton className={cn('h-4', cIdx === 0 ? 'w-36' : 'w-20')} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  )
}

export function CardGridSkeleton({
  count = 8,
  aspect = 'aspect-square',
  className = 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5',
}: {
  count?: number
  aspect?: string
  className?: string
}) {
  return (
    <div className={className}>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="overflow-hidden rounded-xl border border-border bg-card">
          <Skeleton className={cn('w-full rounded-none', aspect)} />
          <div className="space-y-2 px-3 py-2.5">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  )
}
