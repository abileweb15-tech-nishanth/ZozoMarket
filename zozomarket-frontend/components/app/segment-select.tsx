'use client'

import * as React from 'react'
import { Check, ChevronDown, Layers, Search, X } from 'lucide-react'
import { api, Segment } from '@/lib/api'
import { cn } from '@/lib/utils'

interface SegmentSelectProps {
  segments?: Segment[]
  value: string
  onChange: (segmentId: string, segment?: Segment) => void
  placeholder?: string
  emptyLabel?: string
  allowClear?: boolean
  disabled?: boolean
  className?: string
}

export function SegmentSelect({
  segments: externalSegments,
  value,
  onChange,
  placeholder = 'Select list / segment…',
  emptyLabel,
  allowClear = true,
  disabled = false,
  className,
}: SegmentSelectProps) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const [internalSegments, setInternalSegments] = React.useState<Segment[]>([])
  const [loading, setLoading] = React.useState(false)
  const containerRef = React.useRef<HTMLDivElement | null>(null)
  const searchInputRef = React.useRef<HTMLInputElement | null>(null)

  const segmentList = externalSegments ?? internalSegments

  React.useEffect(() => {
    if (externalSegments) return
    let mounted = true
    setLoading(true)
    api.segments
      .list()
      .then((rows) => {
        if (mounted) setInternalSegments(rows)
      })
      .catch(() => {
        /* ignore transient load errors; retry on open */
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [externalSegments])

  React.useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 20)
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const selectedSegment = React.useMemo(
    () => segmentList.find((s) => s.id === value),
    [segmentList, value],
  )

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return segmentList
    return segmentList.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.description?.toLowerCase().includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q)),
    )
  }, [segmentList, query])

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpen((prev) => !prev)
          if (!open && !externalSegments && segmentList.length === 0) {
            setLoading(true)
            api.segments.list().then(setInternalSegments).catch(() => {}).finally(() => setLoading(false))
          }
        }}
        className="flex min-h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-left text-sm shadow-xs transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          <Layers className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          {selectedSegment ? (
            <span className="truncate">{selectedSegment.name}</span>
          ) : value ? (
            <span className="truncate text-muted-foreground">{value}</span>
          ) : (
            <span className="text-muted-foreground">{emptyLabel || placeholder}</span>
          )}
        </span>
        <span className="flex items-center gap-1 shrink-0 text-muted-foreground">
          {allowClear && value && (
            <span
              role="button"
              tabIndex={-1}
              title="Clear selection"
              onClick={(e) => {
                e.stopPropagation()
                onChange('')
              }}
              className="rounded p-0.5 hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
        </span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg">
          <div className="flex items-center gap-2 border-b border-border px-2.5 py-2">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search lists & segments…"
              className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-56 overflow-y-auto p-1">
            {emptyLabel && (
              <button
                type="button"
                onClick={() => {
                  onChange('')
                  setOpen(false)
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs hover:bg-accent',
                  !value && 'bg-accent/70 font-medium',
                )}
              >
                <span className="text-muted-foreground">{emptyLabel}</span>
                {!value && <Check className="h-3.5 w-3.5 text-primary" />}
              </button>
            )}

            {loading && segmentList.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">Loading lists…</div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-muted-foreground">
                {query.trim() ? `No list matching "${query.trim()}"` : 'No lists or segments created yet'}
              </div>
            ) : (
              filtered.map((seg) => {
                const isSelected = seg.id === value
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => {
                      onChange(seg.id, seg)
                      setOpen(false)
                      setQuery('')
                    }}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent',
                      isSelected && 'bg-accent/70 font-medium',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{seg.name}</div>
                      {seg.tags.length > 0 && (
                        <div className="truncate text-[10px] text-muted-foreground">
                          {seg.matchType === 'all' ? 'All tags: ' : 'Any tag: '}
                          {seg.tags.join(', ')}
                        </div>
                      )}
                    </div>
                    <span className="flex items-center gap-2 shrink-0 text-[11px] text-muted-foreground">
                      <span>{seg.contactCount}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 text-primary" />}
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
