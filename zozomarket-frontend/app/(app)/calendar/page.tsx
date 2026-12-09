'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Mail, Workflow } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  PageHeader,
  Panel,
  StatusBadge,
  NativeSelect,
  Segmented,
  EmptyState,
  TableSkeleton,
} from '@/components/app/shared'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type CalendarEvent } from '@/lib/api'
import { cn } from '@/lib/utils'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const typeFilters = ['All Types', 'Newsletter', 'Promotional', 'Automated', 'Announcement'] as const
const statusFilters = ['All Statuses', 'Scheduled', 'Completed', 'Active', 'Draft'] as const

type View = 'Month' | 'List'

function parseIsoDateParts(isoDate: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim())
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]) - 1,
      day: Number(match[3]),
    }
  }
  const fallback = new Date(isoDate)
  if (Number.isNaN(fallback.getTime())) return null
  return {
    year: fallback.getFullYear(),
    month: fallback.getMonth(),
    day: fallback.getDate(),
  }
}

function isCompletedStatus(status: string): boolean {
  return status === 'Sent' || status === 'Completed'
}

function displayStatus(status: string): string {
  return status === 'Sent' ? 'Completed' : status
}

function matchesStatus(event: CalendarEvent, filter: (typeof statusFilters)[number]): boolean {
  if (filter === 'All Statuses') return true
  if (filter === 'Completed') return isCompletedStatus(event.status)
  if (filter === 'Scheduled') return event.status === 'Scheduled'
  if (filter === 'Active') return event.status === 'Active' || event.status === 'Sending'
  if (filter === 'Draft') return event.status === 'Draft' || event.status === 'Paused'
  return event.status === filter
}

function eventHref(event: CalendarEvent): string {
  if (event.kind === 'automation' || event.automationId) {
    const autoId = event.automationId || event.id
    return isCompletedStatus(event.status)
      ? `/email/automations/${encodeURIComponent(autoId)}/activity`
      : `/email/automations/${encodeURIComponent(autoId)}`
  }
  const id = event.campaignId || event.id
  return `/email/builder?campaign=${encodeURIComponent(id)}`
}

function pillTone(event: CalendarEvent): string {
  if (isCompletedStatus(event.status)) {
    return 'bg-success/12 text-success hover:bg-success/20'
  }
  if (event.status === 'Scheduled') {
    return 'bg-primary/10 text-primary hover:bg-primary/20'
  }
  if (event.status === 'Active' || event.status === 'Sending') {
    return 'bg-accent text-accent-foreground hover:bg-accent/80'
  }
  if (event.status === 'Failed') {
    return 'bg-destructive/10 text-destructive hover:bg-destructive/20'
  }
  return 'bg-muted text-muted-foreground hover:bg-muted/80'
}

export default function CalendarPage() {
  const today = useMemo(() => new Date(), [])
  const currentYear = today.getFullYear()
  const currentMonth = today.getMonth()
  const currentDay = today.getDate()

  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [year, setYear] = useState(currentYear)
  const [month, setMonth] = useState(currentMonth)
  const [view, setView] = useState<View>('Month')
  const [typeFilter, setTypeFilter] = useState<(typeof typeFilters)[number]>('All Types')
  const [statusFilter, setStatusFilter] = useState<(typeof statusFilters)[number]>('All Statuses')
  const [overflowDay, setOverflowDay] = useState<{ day: number; events: CalendarEvent[] } | null>(null)
  const yearCacheRef = useRef<Record<number, CalendarEvent[]>>({})

  useEffect(() => {
    let active = true
    const cached = yearCacheRef.current[year]
    if (cached) {
      setEvents(cached)
      setLoading(false)
      return () => {
        active = false
      }
    }

    setLoading(true)
    api.calendar
      .list(year)
      .then((d) => {
        yearCacheRef.current[year] = d
        if (active) setEvents(d)
      })
      .catch((err: Error) => toast.error(err.message))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [year])

  const yearOptions = useMemo(() => {
    const startYear = Math.min(currentYear - 5, year - 2)
    const endYear = Math.max(currentYear + 5, year + 2)
    const list: string[] = []
    for (let y = startYear; y <= endYear; y++) {
      list.push(String(y))
    }
    return list
  }, [currentYear, year])

  const filtered = useMemo(() => {
    return events.filter((e) => {
      if (typeFilter !== 'All Types' && e.type !== typeFilter) return false
      if (!matchesStatus(e, statusFilter)) return false
      return true
    })
  }, [events, typeFilter, statusFilter])

  const monthEvents = useMemo(() => {
    return filtered.filter((e) => {
      const parts = parseIsoDateParts(e.date)
      return parts !== null && parts.year === year && parts.month === month
    })
  }, [filtered, year, month])

  const sortedMonthEvents = useMemo(() => {
    return [...monthEvents].sort((a, b) => {
      const keyA = `${a.date}T${a.time || '00:00'}`
      const keyB = `${b.date}T${b.time || '00:00'}`
      return keyA.localeCompare(keyB)
    })
  }, [monthEvents])

  const scheduledCount = monthEvents.filter((e) => e.status === 'Scheduled').length
  const completedCount = monthEvents.filter((e) => isCompletedStatus(e.status)).length
  const summaryParts = [
    `${monthEvents.length} ${monthEvents.length === 1 ? 'item' : 'items'} this month`,
    scheduledCount > 0 ? `${scheduledCount} scheduled` : null,
    completedCount > 0 ? `${completedCount} completed` : null,
  ].filter(Boolean)

  // Calendar grid calculation
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const weeks: (number | null)[][] = []
  let currentWeek: (number | null)[] = Array(firstDay).fill(null)

  for (let d = 1; d <= daysInMonth; d++) {
    currentWeek.push(d)
    if (currentWeek.length === 7) {
      weeks.push(currentWeek)
      currentWeek = []
    }
  }
  if (currentWeek.length > 0) {
    while (currentWeek.length < 7) currentWeek.push(null)
    weeks.push(currentWeek)
  }

  const eventsForDay = (day: number) =>
    monthEvents.filter((e) => parseIsoDateParts(e.date)?.day === day)

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11)
      setYear((y) => y - 1)
    } else {
      setMonth((m) => m - 1)
    }
  }
  const nextMonth = () => {
    if (month === 11) {
      setMonth(0)
      setYear((y) => y + 1)
    } else {
      setMonth((m) => m + 1)
    }
  }
  const goToToday = () => {
    setYear(currentYear)
    setMonth(currentMonth)
  }
  const isCurrentMonthYear = year === currentYear && month === currentMonth

  return (
    <div>
      <PageHeader
        title="Campaign Calendar"
        description="Track scheduled and completed email campaigns alongside automation workflows."
        actions={
          <>
            <NativeSelect
              label="Campaign Status"
              value={statusFilter}
              onChange={(v) => setStatusFilter(v as (typeof statusFilters)[number])}
              options={[...statusFilters]}
            />
            <NativeSelect
              label="Campaign Type"
              value={typeFilter}
              onChange={(v) => setTypeFilter(v as (typeof typeFilters)[number])}
              options={[...typeFilters]}
            />
            <Segmented label="View" value={view} onChange={setView} options={['Month', 'List'] as const} />
          </>
        }
      />

      <Panel
        title={`${MONTHS[month]} ${year}`}
        description={summaryParts.join(' · ')}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="outline" size="icon-sm" onClick={prevMonth} aria-label="Previous month">
              <ChevronLeft className="size-4" />
            </Button>
            <NativeSelect
              size="sm"
              label="Month"
              value={MONTHS[month]}
              onChange={(selected) => {
                const idx = MONTHS.indexOf(selected as (typeof MONTHS)[number])
                if (idx >= 0) setMonth(idx)
              }}
              options={[...MONTHS]}
              className="min-w-[124px] font-medium"
            />
            <NativeSelect
              size="sm"
              label="Year"
              value={String(year)}
              onChange={(selected) => {
                const parsed = Number(selected)
                if (!Number.isNaN(parsed)) setYear(parsed)
              }}
              options={yearOptions}
              className="min-w-[84px] font-medium tabular-nums"
            />
            <Button variant="outline" size="icon-sm" onClick={nextMonth} aria-label="Next month">
              <ChevronRight className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={goToToday}
              disabled={isCurrentMonthYear}
              className="ml-1 h-8"
            >
              Today
            </Button>
          </div>
        }
        bodyClassName="p-0"
      >
        {loading ? (
          view === 'Month' ? (
            <div className="grid grid-cols-7 gap-2 p-4">
              {Array.from({ length: 35 }).map((_, idx) => (
                <Skeleton key={idx} className="h-28 w-full rounded-md" />
              ))}
            </div>
          ) : (
            <TableSkeleton columns={5} rows={5} />
          )
        ) : view === 'Month' ? (
          <div className="overflow-x-auto">
            <table className="w-full table-fixed">
              <thead>
                <tr className="bg-muted/50">
                  {DAYS.map((d) => (
                    <th
                      key={d}
                      className="border-b border-border px-2 py-2.5 text-center text-xs font-medium text-muted-foreground"
                    >
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weeks.map((week, wi) => (
                  <tr key={wi}>
                    {week.map((day, di) => {
                      const dayEvents = day ? eventsForDay(day) : []
                      const isToday =
                        day !== null &&
                        currentYear === year &&
                        currentMonth === month &&
                        currentDay === day
                      return (
                        <td
                          key={di}
                          className={cn(
                            'h-28 border border-border p-1.5 align-top text-xs',
                            day === null && 'bg-muted/35',
                          )}
                        >
                          {day !== null && (
                            <>
                              <span
                                className={cn(
                                  'mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs font-medium tabular-nums',
                                  isToday && 'bg-primary text-primary-foreground',
                                )}
                              >
                                {day}
                              </span>
                              <div className="flex flex-col gap-0.5">
                                {dayEvents.slice(0, 2).map((e) => {
                                  const isAuto = e.kind === 'automation' || Boolean(e.automationId)
                                  const Icon = isAuto ? Workflow : Mail
                                  const labelStatus = displayStatus(e.status)
                                  return (
                                    <Link
                                      key={e.id}
                                      href={eventHref(e)}
                                      className={cn(
                                        'flex items-center gap-1 truncate rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-ring',
                                        pillTone(e),
                                      )}
                                      title={`${e.title} (${e.time} · ${isAuto ? 'Automation' : e.type} · ${labelStatus})`}
                                    >
                                      <Icon className="size-2.5 shrink-0" />
                                      <span className="truncate">{e.title}</span>
                                    </Link>
                                  )
                                })}
                                {dayEvents.length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() => setOverflowDay({ day, events: dayEvents })}
                                    className="w-fit rounded px-1 text-left text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                                  >
                                    +{dayEvents.length - 2} more
                                  </button>
                                )}
                              </div>
                            </>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : sortedMonthEvents.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No campaigns or automations found"
            description="There are no matching scheduled or completed items for this period."
          />
        ) : (
          <div className="divide-y divide-border">
            {sortedMonthEvents.map((e) => {
              const isAuto = e.kind === 'automation' || Boolean(e.automationId)
              return (
                <Link
                  key={e.id}
                  href={eventHref(e)}
                  className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold tabular-nums text-primary">
                    {parseIsoDateParts(e.date)?.day ?? '—'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{e.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {e.time} · {isAuto ? 'Automation' : e.type}
                    </p>
                  </div>
                  <StatusBadge status={displayStatus(e.status)} />
                </Link>
              )
            })}
          </div>
        )}
      </Panel>

      <Dialog open={!!overflowDay} onOpenChange={(open) => !open && setOverflowDay(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {overflowDay ? `${MONTHS[month]} ${overflowDay.day}, ${year}` : 'Campaigns & Automations'}
            </DialogTitle>
            <DialogDescription>
              Select an item below to open its campaign or automation details.
            </DialogDescription>
          </DialogHeader>
          <div className="divide-y divide-border rounded-lg border border-border">
            {overflowDay?.events.map((e) => {
              const isAuto = e.kind === 'automation' || Boolean(e.automationId)
              return (
                <Link
                  key={e.id}
                  href={eventHref(e)}
                  onClick={() => setOverflowDay(null)}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{e.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {e.time} · {isAuto ? 'Automation' : e.type}
                    </p>
                  </div>
                  <StatusBadge status={displayStatus(e.status)} />
                </Link>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
