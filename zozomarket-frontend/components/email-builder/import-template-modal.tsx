'use client'

import { useCallback, useEffect, useState } from 'react'
import { LayoutTemplate, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Segmented } from '@/components/app/shared'
import { SavedTemplateThumb } from '@/components/email-builder/saved-template-thumb'
import { api, type EmailBlock, type Template, type TemplateGlobalStyle } from '@/lib/api'
import {
  TEMPLATE_CATEGORIES,
  cloneBlockWithFreshIds,
  preserveSavedDesign,
  starterLayouts,
  type Brand,
} from '@/lib/email-design'
import { cn } from '@/lib/utils'

type ImportTemplateModalProps = {
  open: boolean
  brand: Partial<Brand>
  initialTab?: 'Starter Presets' | 'Saved Templates'
  onClose: () => void
  onImport: (payload: {
    blocks: EmailBlock[]
    mode: 'replace' | 'append'
    subject?: string
    preheader?: string
    globalStyle?: Partial<TemplateGlobalStyle>
    html?: string
    isCustomHtml?: boolean
  }) => void
}

export function ImportTemplateModal({
  open,
  brand,
  initialTab = 'Starter Presets',
  onClose,
  onImport,
}: ImportTemplateModalProps) {
  const [sourceTab, setSourceTab] = useState<'Starter Presets' | 'Saved Templates'>(initialTab)
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace')
  const [category, setCategory] = useState<string>('All')
  const [query, setQuery] = useState('')
  const [savedTemplates, setSavedTemplates] = useState<Template[]>([])
  const [savedThumbs, setSavedThumbs] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [importingId, setImportingId] = useState<string | null>(null)

  const handleSavedThumbLoaded = useCallback((id: string, html: string) => {
    setSavedThumbs((current) => (current[id] === html ? current : { ...current, [id]: html }))
  }, [])

  useEffect(() => {
    if (open) {
      setSourceTab(initialTab)
    }
  }, [open, initialTab])

  useEffect(() => {
    if (!open || sourceTab !== 'Saved Templates') return
    setLoading(true)
    api.templates
      .list()
      .then(setSavedTemplates)
      .catch(() => setSavedTemplates([]))
      .finally(() => setLoading(false))
  }, [open, sourceTab])

  const normalizedQuery = query.trim().toLowerCase()
  const filteredStarters = starterLayouts.filter((s) => {
    if (category !== 'All' && s.category !== category) return false
    if (!normalizedQuery) return true
    return (
      s.name.toLowerCase().includes(normalizedQuery) ||
      s.category.toLowerCase().includes(normalizedQuery) ||
      s.description.toLowerCase().includes(normalizedQuery) ||
      (s.tags || []).some((tag) => tag.toLowerCase().includes(normalizedQuery))
    )
  })

  const filteredSaved = savedTemplates.filter(
    (t) =>
      !normalizedQuery ||
      t.name.toLowerCase().includes(normalizedQuery) ||
      t.category.toLowerCase().includes(normalizedQuery),
  )

  const handleImportSaved = async (template: Template) => {
    setImportingId(template.id)
    try {
      const detail = await api.templates.get(template.id)
      const rawDesign = detail.design ?? []
      const blocks =
        rawDesign.length > 0 ? preserveSavedDesign(rawDesign, brand).map(cloneBlockWithFreshIds) : []
      const rawHtml = (detail.html ?? '').trim()

      if (blocks.length > 0) {
        onImport({
          blocks,
          mode: importMode,
          subject: detail.subject,
          preheader: detail.preheader,
          globalStyle: importMode === 'replace' ? detail.globalStyle : undefined,
        })
      } else if (rawHtml.length > 0) {
        onImport({
          blocks: [],
          html: detail.html,
          isCustomHtml: true,
          mode: importMode,
          subject: detail.subject,
          preheader: detail.preheader,
          globalStyle: importMode === 'replace' ? detail.globalStyle : undefined,
        })
      } else {
        toast.error('This template has no content to import.')
        return
      }
      onClose()
      toast.success(`Imported "${detail.name}"`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not import template')
    } finally {
      setImportingId(null)
    }
  }

  const visibleCount =
    sourceTab === 'Starter Presets' ? filteredStarters.length : filteredSaved.length

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-4 overflow-hidden p-5 sm:max-w-4xl">
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle>Import Template</DialogTitle>
          <DialogDescription>
            Choose from {starterLayouts.length} professionally designed starter templates or pull blocks from any saved workspace template.
          </DialogDescription>
        </DialogHeader>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5">
          <Segmented
            label="Template source"
            value={sourceTab}
            onChange={setSourceTab}
            options={['Starter Presets', 'Saved Templates'] as const}
          />
          <Segmented
            label="Import behavior"
            value={importMode === 'replace' ? 'Replace canvas' : 'Append below'}
            onChange={(v) => setImportMode(v === 'Replace canvas' ? 'replace' : 'append')}
            options={['Replace canvas', 'Append below'] as const}
          />
        </div>

        <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search templates by name, category, or style…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            Showing {visibleCount} {visibleCount === 1 ? 'template' : 'templates'}
          </span>
        </div>

        {sourceTab === 'Starter Presets' && (
          <div className="flex shrink-0 flex-wrap gap-1.5">
            {(['All', ...TEMPLATE_CATEGORIES] as const).map((catItem) => (
              <button
                key={catItem}
                type="button"
                onClick={() => setCategory(catItem)}
                className={cn(
                  'h-8 rounded-lg border px-3 text-xs font-medium transition-colors',
                  category === catItem
                    ? 'border-accent-foreground/20 bg-accent text-accent-foreground'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {catItem}
              </button>
            ))}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <div className="grid grid-cols-1 gap-4 pb-2 sm:grid-cols-2 lg:grid-cols-3">
            {sourceTab === 'Starter Presets' ? (
              filteredStarters.length === 0 ? (
                <p className="col-span-full py-12 text-center text-sm text-muted-foreground">
                  No starter templates match your search.
                </p>
              ) : (
                filteredStarters.map((layout) => (
                  <div
                    key={layout.key}
                    className="flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-foreground/20"
                  >
                    <div className="aspect-[16/10] w-full shrink-0 overflow-hidden border-b border-border/60 bg-muted/30">
                      <img
                        src={layout.thumbnail}
                        alt={`${layout.name} preview`}
                        loading="lazy"
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold leading-snug">{layout.name}</h3>
                          <span className="shrink-0 rounded-md border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {layout.category}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {layout.description}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="w-full"
                        onClick={() => {
                          onImport({
                            blocks: layout.design(brand).map(cloneBlockWithFreshIds),
                            mode: importMode,
                            subject: layout.subject,
                            preheader: layout.preheader,
                            globalStyle: importMode === 'replace' ? layout.globalStyle(brand) : undefined,
                          })
                          onClose()
                          toast.success(`Imported "${layout.name}" preset`)
                        }}
                      >
                        <LayoutTemplate className="size-3.5" />
                        {importMode === 'replace' ? 'Use layout' : 'Append blocks'}
                      </Button>
                    </div>
                  </div>
                ))
              )
            ) : loading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex flex-col overflow-hidden rounded-xl border border-border bg-card"
                >
                  <Skeleton className="aspect-[16/10] w-full rounded-none" />
                  <div className="flex flex-col justify-between gap-3 p-3.5">
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                    <Skeleton className="h-8 w-full rounded-md" />
                  </div>
                </div>
              ))
            ) : filteredSaved.length === 0 ? (
              <p className="col-span-full py-12 text-center text-sm text-muted-foreground">
                No saved templates match your search.
              </p>
            ) : (
              filteredSaved.map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-foreground/20"
                >
                  <div className="aspect-[16/10] w-full shrink-0 overflow-hidden border-b border-border/60 bg-muted/30">
                    <SavedTemplateThumb
                      templateId={tpl.id}
                      name={tpl.name}
                      cachedHtml={savedThumbs[tpl.id]}
                      onLoaded={handleSavedThumbLoaded}
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-sm font-semibold leading-snug">{tpl.name}</h3>
                        <span className="shrink-0 rounded-md border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {tpl.category}
                        </span>
                      </div>
                      {tpl.subject && (
                        <p className="mt-1.5 truncate text-xs text-muted-foreground">
                          Subject: {tpl.subject}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="w-full"
                      disabled={importingId === tpl.id}
                      onClick={() => void handleImportSaved(tpl)}
                    >
                      <LayoutTemplate className="size-3.5" />
                      {importingId === tpl.id
                        ? 'Importing…'
                        : importMode === 'replace'
                          ? 'Import template'
                          : 'Append template'}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
