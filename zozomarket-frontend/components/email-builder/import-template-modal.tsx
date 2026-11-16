'use client'

import { useEffect, useState } from 'react'
import { LayoutTemplate, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Segmented } from '@/components/app/shared'
import { api, type EmailBlock, type Template, type TemplateGlobalStyle } from '@/lib/api'
import {
  cloneBlockWithFreshIds,
  preserveSavedDesign,
  starterLayouts,
  type Brand,
} from '@/lib/email-design'

type ImportTemplateModalProps = {
  open: boolean
  brand: Partial<Brand>
  onClose: () => void
  onImport: (payload: {
    blocks: EmailBlock[]
    mode: 'replace' | 'append'
    subject?: string
    preheader?: string
    globalStyle?: Partial<TemplateGlobalStyle>
  }) => void
}

export function ImportTemplateModal({
  open,
  brand,
  onClose,
  onImport,
}: ImportTemplateModalProps) {
  const [sourceTab, setSourceTab] = useState<'Starter Presets' | 'Saved Templates'>('Starter Presets')
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace')
  const [query, setQuery] = useState('')
  const [savedTemplates, setSavedTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(false)
  const [importingId, setImportingId] = useState<string | null>(null)

  useEffect(() => {
    if (!open || sourceTab !== 'Saved Templates') return
    setLoading(true)
    api.templates
      .list()
      .then(setSavedTemplates)
      .catch(() => setSavedTemplates([]))
      .finally(() => setLoading(false))
  }, [open, sourceTab])

  const filteredStarters = starterLayouts.filter(
    (s) =>
      !query.trim() ||
      s.name.toLowerCase().includes(query.toLowerCase()) ||
      s.category.toLowerCase().includes(query.toLowerCase()),
  )

  const filteredSaved = savedTemplates.filter(
    (t) =>
      !query.trim() ||
      t.name.toLowerCase().includes(query.toLowerCase()) ||
      t.category.toLowerCase().includes(query.toLowerCase()),
  )

  const handleImportSaved = async (template: Template) => {
    setImportingId(template.id)
    try {
      const detail = await api.templates.get(template.id)
      const blocks = preserveSavedDesign(detail.design ?? [], brand).map(cloneBlockWithFreshIds)
      if (blocks.length === 0) {
        toast.error('This template only contains custom HTML code and has no visual blocks.')
        return
      }
      onImport({
        blocks,
        mode: importMode,
        subject: detail.subject,
        preheader: detail.preheader,
        globalStyle: detail.globalStyle,
      })
      onClose()
      toast.success(`Imported "${detail.name}"`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not import template')
    } finally {
      setImportingId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import Template</DialogTitle>
          <DialogDescription>
            Choose a ready-made starter layout or pull blocks from any saved workspace template.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2">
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

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search templates by name or category…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="grid max-h-[380px] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
          {sourceTab === 'Starter Presets' ? (
            filteredStarters.map((layout) => (
              <div
                key={layout.key}
                className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{layout.name}</h3>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {layout.category}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {layout.description}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    onImport({
                      blocks: layout.design(brand).map(cloneBlockWithFreshIds),
                      mode: importMode,
                      subject: layout.subject,
                      preheader: layout.preheader,
                    })
                    onClose()
                    toast.success(`Imported "${layout.name}" preset`)
                  }}
                >
                  <LayoutTemplate className="size-3.5" />
                  {importMode === 'replace' ? 'Use layout' : 'Append blocks'}
                </Button>
              </div>
            ))
          ) : loading ? (
            <p className="col-span-2 py-8 text-center text-sm text-muted-foreground">
              Loading saved templates…
            </p>
          ) : filteredSaved.length === 0 ? (
            <p className="col-span-2 py-8 text-center text-sm text-muted-foreground">
              No saved templates match your search.
            </p>
          ) : (
            filteredSaved.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-semibold">{tpl.name}</h3>
                    <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {tpl.category}
                    </span>
                  </div>
                  {tpl.subject && (
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      Subject: {tpl.subject}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={importingId === tpl.id}
                  onClick={() => void handleImportSaved(tpl)}
                >
                  <LayoutTemplate className="size-3.5" />
                  {importingId === tpl.id
                    ? 'Importing…'
                    : importMode === 'replace'
                      ? 'Import template'
                      : 'Append blocks'}
                </Button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
