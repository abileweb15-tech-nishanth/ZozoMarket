'use client'

import * as React from 'react'
import { Check, ChevronDown, Plus, Search, Tag as TagIcon, X } from 'lucide-react'
import { toast } from 'sonner'
import { api, WorkspaceTag } from '@/lib/api'
import { cn } from '@/lib/utils'

interface BaseProps {
  tags?: WorkspaceTag[]
  onTagsChanged?: (tags: WorkspaceTag[]) => void
  placeholder?: string
  emptyLabel?: string
  allowClear?: boolean
  allowCreate?: boolean
  disabled?: boolean
  className?: string
}

interface SingleTagSelectProps extends BaseProps {
  mode?: 'single'
  value: string
  onChange: (value: string) => void
}

interface MultiTagSelectProps extends BaseProps {
  mode: 'multi'
  value: string[]
  onChange: (value: string[]) => void
}

export type TagSelectProps = SingleTagSelectProps | MultiTagSelectProps

const PRESET_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6']

export function TagSelect(props: TagSelectProps) {
  const {
    tags: externalTags,
    onTagsChanged,
    placeholder = 'Select tag…',
    emptyLabel,
    allowClear = true,
    allowCreate = true,
    disabled = false,
    className,
  } = props

  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const [internalTags, setInternalTags] = React.useState<WorkspaceTag[]>([])
  const [loading, setLoading] = React.useState(false)
  const [creating, setCreating] = React.useState(false)
  const containerRef = React.useRef<HTMLDivElement | null>(null)
  const searchInputRef = React.useRef<HTMLInputElement | null>(null)

  const tagList = externalTags ?? internalTags

  React.useEffect(() => {
    if (externalTags) return
    let mounted = true
    setLoading(true)
    api.tags
      .list()
      .then((rows) => {
        if (mounted) setInternalTags(rows)
      })
      .catch(() => {
        /* ignore transient load errors; user can retry on open */
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [externalTags])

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

  const selectedValues = React.useMemo(() => {
    if (props.mode === 'multi') return props.value
    return props.value ? [props.value] : []
  }, [props.mode, props.value])

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    const knownNames = new Set(tagList.map((t) => t.name.toLowerCase()))
    const merged: WorkspaceTag[] = [...tagList]
    for (const val of selectedValues) {
      if (val && !knownNames.has(val.toLowerCase())) {
        merged.unshift({ id: `custom-${val}`, name: val, color: '#6366f1', description: '', count: 0 })
      }
    }
    if (!q) return merged
    return merged.filter((t) => t.name.toLowerCase().includes(q) || t.description?.toLowerCase().includes(q))
  }, [tagList, query, selectedValues])

  const trimmedQuery = query.trim()
  const exactMatch = tagList.some((t) => t.name.toLowerCase() === trimmedQuery.toLowerCase())

  const handleToggle = (name: string) => {
    if (props.mode === 'multi') {
      const exists = props.value.some((v) => v.toLowerCase() === name.toLowerCase())
      const next = exists
        ? props.value.filter((v) => v.toLowerCase() !== name.toLowerCase())
        : [...props.value, name]
      props.onChange(next)
    } else {
      props.onChange(name)
      setOpen(false)
      setQuery('')
    }
  }

  const handleCreate = async () => {
    if (!trimmedQuery || creating) return
    setCreating(true)
    try {
      const color = PRESET_COLORS[tagList.length % PRESET_COLORS.length]
      const created = await api.tags.create({ name: trimmedQuery, color })
      const updated = [...tagList.filter((t) => t.id !== created.id), created].sort((a, b) =>
        a.name.localeCompare(b.name),
      )
      if (!externalTags) setInternalTags(updated)
      onTagsChanged?.(updated)
      handleToggle(created.name)
      setQuery('')
      toast.success(`Tag "${created.name}" created`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create tag')
    } finally {
      setCreating(false)
    }
  }

  const selectedTagObj = (name: string) =>
    tagList.find((t) => t.name.toLowerCase() === name.toLowerCase())

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpen((prev) => !prev)
          if (!open && !externalTags && tagList.length === 0) {
            setLoading(true)
            api.tags.list().then(setInternalTags).catch(() => {}).finally(() => setLoading(false))
          }
        }}
        className={cn(
          'flex min-h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-left text-sm shadow-xs transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        )}
      >
        <div className="flex flex-1 flex-wrap items-center gap-1.5 overflow-hidden">
          {props.mode === 'multi' ? (
            props.value.length > 0 ? (
              props.value.map((tagName) => {
                const info = selectedTagObj(tagName)
                return (
                  <span
                    key={tagName}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2 py-0.5 text-xs font-medium"
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: info?.color ?? '#6366f1' }}
                    />
                    <span className="truncate max-w-[140px]">{tagName}</span>
                    <span
                      role="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleToggle(tagName)
                      }}
                      className="ml-0.5 rounded-full hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </span>
                  </span>
                )
              })
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )
          ) : props.value ? (
            <span className="inline-flex items-center gap-2 truncate">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: selectedTagObj(props.value)?.color ?? '#6366f1' }}
              />
              <span className="truncate">{props.value}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">{emptyLabel || placeholder}</span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0 text-muted-foreground">
          {allowClear && props.mode !== 'multi' && props.value && (
            <span
              role="button"
              tabIndex={-1}
              title="Clear selection"
              onClick={(e) => {
                e.stopPropagation()
                props.onChange('')
              }}
              className="rounded p-0.5 hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
        </div>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg">
          <div className="flex items-center gap-2 border-b border-border px-2.5 py-2">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tags or type to create…"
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
            {props.mode !== 'multi' && emptyLabel && (
              <button
                type="button"
                onClick={() => {
                  props.onChange('')
                  setOpen(false)
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs hover:bg-accent',
                  !props.value && 'bg-accent/70 font-medium',
                )}
              >
                <span className="text-muted-foreground">{emptyLabel}</span>
                {!props.value && <Check className="h-3.5 w-3.5 text-primary" />}
              </button>
            )}

            {loading && tagList.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">Loading tags…</div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-muted-foreground">
                {trimmedQuery ? `No tag matching "${trimmedQuery}"` : 'No tags created yet'}
              </div>
            ) : (
              filtered.map((tag) => {
                const isSelected = selectedValues.some(
                  (v) => v.toLowerCase() === tag.name.toLowerCase(),
                )
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => handleToggle(tag.name)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent',
                      isSelected && 'bg-accent/70 font-medium',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: tag.color || '#6366f1' }}
                      />
                      <span className="truncate">{tag.name}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0 text-[11px] text-muted-foreground">
                      <span>{tag.count}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 text-primary" />}
                    </span>
                  </button>
                )
              })
            )}

            {allowCreate && trimmedQuery && !exactMatch && (
              <button
                type="button"
                disabled={creating}
                onClick={handleCreate}
                className="mt-1 flex w-full items-center gap-2 rounded-md border border-dashed border-primary/40 bg-primary/5 px-2.5 py-1.5 text-left text-xs font-medium text-primary hover:bg-primary/10 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <TagIcon className="h-3 w-3 shrink-0 opacity-75" />
                <span className="truncate">
                  {creating ? 'Creating…' : `Create tag "${trimmedQuery}"`}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
