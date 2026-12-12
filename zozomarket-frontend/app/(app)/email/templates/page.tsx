'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LayoutTemplate, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  PageHeader,
  SearchInput,
  FilterBar,
  EmptyState,
  ConfirmDialog,
  CardGridSkeleton,
  NativeSelect,
  ShowMoreButton,
} from '@/components/app/shared'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type EmailBlock, type TemplateGlobalStyle, type WorkspaceSettings } from '@/lib/api'
import {
  TEMPLATE_CATEGORIES,
  blankDesign,
  defaultGlobalStyle,
  ensureFooter,
  starterLayouts,
  type Brand,
} from '@/lib/email-design'
import { cn } from '@/lib/utils'
import { useDebouncedValue, usePagedList } from '@/lib/use-paged-list'

type Card = {
  id: string
  name: string
  category: string
  description?: string
  tags?: string[]
  subject: string
  preheader: string
  saved: boolean
  thumbnail?: string
  design?: EmailBlock[]
  globalStyle?: TemplateGlobalStyle
}

function SavedTemplateThumb({
  templateId,
  name,
  cachedHtml,
  onLoaded,
}: {
  templateId: string
  name: string
  cachedHtml?: string
  onLoaded: (id: string, html: string) => void
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(Boolean(cachedHtml))

  useEffect(() => {
    if (cachedHtml || visible) return
    const el = containerRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [cachedHtml, visible])

  useEffect(() => {
    if (!visible || cachedHtml) return
    let active = true
    api.templates
      .previewHtml(templateId)
      .then((html) => {
        if (active) onLoaded(templateId, html)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [visible, cachedHtml, templateId, onLoaded])

  return (
    <div ref={containerRef} className="relative h-full w-full bg-white">
      {cachedHtml ? (
        <iframe
          key={cachedHtml}
          title={`${name} thumbnail`}
          sandbox=""
          srcDoc={cachedHtml}
          tabIndex={-1}
          className="pointer-events-none absolute top-0 left-0 h-[200%] w-[200%] origin-top-left scale-50 border-0 bg-white"
        />
      ) : (
        <Skeleton className="h-full w-full rounded-none" />
      )}
    </div>
  )
}

export default function TemplatesPage() {
  const router = useRouter()
  const [workspace, setWorkspace] = useState<WorkspaceSettings | null>(null)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('All')
  const [preview, setPreview] = useState<Card | null>(null)
  const [previewHtml, setPreviewHtml] = useState('')
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [toDelete, setToDelete] = useState<Card | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newCategory, setNewCategory] = useState<string>(TEMPLATE_CATEGORIES[0] ?? 'Newsletter')
  const [newSubject, setNewSubject] = useState('')
  const [creating, setCreating] = useState(false)

  const dq = useDebouncedValue(q, 300)
  const { rows: saved, setRows: setSaved, total: savedTotal, loading, loadingMore, error, loadMore } =
    usePagedList<Card>(
      (page) =>
        api.templates
          .listPage({
            page,
            q: dq || undefined,
            category: cat === 'All' ? undefined : cat,
          })
          .then((res) => ({
            ...res,
            data: res.data.map((row) => ({
              id: row.id,
              name: row.name,
              category: row.category,
              subject: row.subject || '',
              preheader: row.preheader || '',
              saved: true,
            })),
          })),
      [dq, cat],
    )

  useEffect(() => {
    api.workspace.get().then(setWorkspace).catch(() => {})
  }, [])

  useEffect(() => {
    if (error) toast.error(error)
  }, [error])

  const brand: Partial<Brand> | undefined = workspace ?? undefined

  const starters: Card[] = useMemo(() => {
    const savedNames = new Set(saved.map((item) => item.name.trim().toLowerCase()))
    return starterLayouts
      .filter((layout) => !savedNames.has(layout.name.trim().toLowerCase()))
      .map((layout) => ({
        id: `starter-${layout.key}`,
        name: layout.name,
        category: layout.category,
        description: layout.description,
        tags: layout.tags,
        subject: layout.subject,
        preheader: layout.preheader,
        thumbnail: layout.thumbnail,
        saved: false,
        design: layout.design(brand),
        globalStyle: layout.globalStyle(brand),
      }))
  }, [saved, brand])

  const categories = useMemo(() => {
    const base: string[] = ['All', ...TEMPLATE_CATEGORIES]
    const seen = new Set(base.map((c) => c.toLowerCase()))
    saved.forEach((item) => {
      const label = (item.category || '').trim()
      if (label && !seen.has(label.toLowerCase())) {
        seen.add(label.toLowerCase())
        base.push(label)
      }
    })
    return base
  }, [saved])

  const query = dq.trim().toLowerCase()
  const matchesFilter = (item: Card) => {
    if (cat !== 'All' && item.category !== cat) return false
    if (!query) return true
    return (
      item.name.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query) ||
      (item.description || '').toLowerCase().includes(query) ||
      (item.tags || []).some((tag) => tag.toLowerCase().includes(query))
    )
  }

  const filteredSaved = saved
  const filteredStarters = starters.filter(matchesFilter)
  const list = [...filteredSaved, ...filteredStarters]

  const handleSavedThumbLoaded = useMemo(
    () => (id: string, html: string) => {
      setThumbs((current) => (current[id] === html ? current : { ...current, [id]: html }))
    },
    [],
  )

  const loadHtml = async (item: Card) => {
    if (thumbs[item.id]) return thumbs[item.id]
    const html = item.saved
      ? await api.templates.previewHtml(item.id)
      : (
          await api.templates.render({
            design: item.design || [],
            preheader: item.preheader,
            globalStyle: item.globalStyle ?? defaultGlobalStyle(brand),
          })
        ).html
    setThumbs((current) => ({ ...current, [item.id]: html }))
    return html
  }

  const openPreview = async (item: Card) => {
    setPreview(item)
    if (!item.saved && thumbs[item.id]) {
      setPreviewHtml(thumbs[item.id])
      return
    }
    setPreviewHtml('')
    try {
      const html = item.saved ? await api.templates.previewHtml(item.id) : await loadHtml(item)
      if (item.saved) setThumbs((current) => ({ ...current, [item.id]: html }))
      setPreviewHtml(html)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not preview this template')
    }
  }

  const openCreateDialog = () => {
    setNewName('')
    setNewSubject('')
    setNewCategory(
      cat !== 'All' && (TEMPLATE_CATEGORIES as readonly string[]).includes(cat)
        ? cat
        : (TEMPLATE_CATEGORIES[0] ?? 'Newsletter'),
    )
    setCreateOpen(true)
  }

  const handleCreateTemplate = async (event?: React.FormEvent) => {
    event?.preventDefault()
    if (creating) return
    const trimmed = newName.trim()
    if (!trimmed) {
      toast.error('Enter a template name')
      return
    }
    setCreating(true)
    try {
      const ws = workspace ?? (await api.workspace.get())
      const created = await api.templates.create({
        name: trimmed,
        category: newCategory,
        subject: newSubject.trim() || trimmed,
        preheader: '',
        design: ensureFooter(blankDesign(ws), ws),
        globalStyle: defaultGlobalStyle(ws),
      })
      setCreateOpen(false)
      toast.success(`Created template "${created.name}"`)
      router.push(`/email/builder?template=${encodeURIComponent(created.id)}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create template')
    } finally {
      setCreating(false)
    }
  }

  const useTemplate = async (item: Card) => {
    setBusy(true)
    try {
      const ws = workspace ?? (await api.workspace.get())
      const detail = item.saved ? await api.templates.get(item.id) : null
      const source = detail ? detail.design : item.design || []
      const htmlOnly = !!detail && source.length === 0 && detail.html.trim().length > 0
      const created = await api.campaigns.create({
        name: item.name,
        subject: item.subject,
        preheader: item.preheader,
        ...(htmlOnly
          ? { html: detail.html, design: [] }
          : {
              design: ensureFooter(source, ws),
              globalStyle: detail?.globalStyle ?? item.globalStyle ?? defaultGlobalStyle(ws),
            }),
        templateId: item.saved ? item.id : undefined,
        fromName: ws.fromName || ws.name,
        fromEmail: ws.fromEmail,
        replyTo: ws.replyTo,
      })
      router.push(`/email/builder?campaign=${created.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open this template')
    } finally {
      setBusy(false)
    }
  }

  const renderCard = (item: Card) => (
    <li key={item.id} className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-foreground/20">
      <button
        type="button"
        aria-label={`Preview ${item.name}`}
        onClick={() => {
          void openPreview(item)
        }}
        className="relative aspect-[3/4] overflow-hidden border-b border-border/60 bg-muted/30 text-left"
      >
        {item.thumbnail ? (
          <img
            src={item.thumbnail}
            alt={`${item.name} email preview`}
            loading="lazy"
            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <SavedTemplateThumb
            templateId={item.id}
            name={item.name}
            cachedHtml={thumbs[item.id]}
            onLoaded={handleSavedThumbLoaded}
          />
        )}
      </button>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">{item.name}</h2>
            <p className="text-xs text-muted-foreground">{item.category}</p>
          </div>
          {item.saved ? (
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon-sm"
                title="Edit template"
                aria-label={`Edit ${item.name}`}
                onClick={() => router.push(`/email/builder?template=${item.id}`)}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-destructive"
                title="Delete template"
                aria-label={`Delete ${item.name}`}
                onClick={() => setToDelete(item)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ) : (
            <span className="shrink-0 rounded-md border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              Starter
            </span>
          )}
        </div>
        <div className="mt-auto grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void openPreview(item)
            }}
          >
            Preview
          </Button>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => {
              void useTemplate(item)
            }}
          >
            Use Template
          </Button>
        </div>
      </div>
    </li>
  )

  return (
    <div>
      <PageHeader
        title="Email Templates"
        description="Start from a saved layout or one of the starter emails."
        actions={
          <Button type="button" onClick={openCreateDialog}>
            <Plus className="mr-1.5 size-4" /> Create Template
          </Button>
        }
      />
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="group" aria-label="Categories" className="flex flex-wrap gap-1.5">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={cat === item}
              onClick={() => setCat(item)}
              className={cn(
                'h-8 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                cat === item
                  ? 'border-accent-foreground/20 bg-accent text-accent-foreground'
                  : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {item}
            </button>
          ))}
        </div>
        <SearchInput value={q} onChange={setQ} placeholder="Search templates" className="lg:w-64 shrink-0" />
      </div>
      {loading ? (
        <CardGridSkeleton
          count={8}
          aspect="aspect-[3/4]"
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={LayoutTemplate}
          title="No templates match"
          description="Try a different category or search term."
        />
      ) : (
        <div className="space-y-8">
          {filteredSaved.length > 0 && (
            <section aria-labelledby="saved-templates-heading">
              <h2
                id="saved-templates-heading"
                className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Saved Templates ({savedTotal})
              </h2>
              <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredSaved.map(renderCard)}
              </ul>
              <ShowMoreButton shown={saved.length} total={savedTotal} loading={loadingMore} onClick={() => void loadMore()} />
            </section>
          )}
          {filteredStarters.length > 0 && (
            <section aria-labelledby="starter-templates-heading">
              <h2
                id="starter-templates-heading"
                className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Starter Layouts ({filteredStarters.length})
              </h2>
              <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredStarters.map(renderCard)}
              </ul>
            </section>
          )}
        </div>
      )}
      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{preview?.name}</DialogTitle>
            <DialogDescription>{preview?.category}</DialogDescription>
          </DialogHeader>
          {previewHtml ? (
            <iframe
              key={previewHtml}
              title={`${preview?.name || 'Template'} preview`}
              sandbox=""
              srcDoc={previewHtml}
              className="h-[60vh] w-full rounded-md border border-border bg-white"
            />
          ) : (
            <Skeleton className="h-[60vh] w-full rounded-md" />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreview(null)}>
              Close
            </Button>
            {preview?.saved && (
              <Button variant="outline" onClick={() => router.push(`/email/builder?template=${preview.id}`)}>
                Edit
              </Button>
            )}
            {preview?.saved && (
              <Button
                variant="outline"
                onClick={() => {
                  setToDelete(preview)
                  setPreview(null)
                }}
              >
                Delete
              </Button>
            )}
            <Button disabled={busy} onClick={() => preview && void useTemplate(preview)}>
              Use Template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={createOpen} onOpenChange={(open) => !creating && setCreateOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={(e) => void handleCreateTemplate(e)} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Create template</DialogTitle>
              <DialogDescription>
                Create a reusable email template and open it in the Email Builder.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="tpl-name">Template name</Label>
                <Input
                  id="tpl-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Monthly Product Digest"
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <NativeSelect
                  label="Template category"
                  value={newCategory}
                  onChange={setNewCategory}
                  options={[...TEMPLATE_CATEGORIES]}
                  className="w-full"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-subject">Default subject line (optional)</Label>
                <Input
                  id="tpl-subject"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Defaults to template name"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={creating} onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? 'Creating…' : 'Create & Edit'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete template?"
        description={`“${toDelete?.name}” will be removed from this workspace. Campaigns already created from it stay as they are.`}
        onConfirm={() => {
          if (!toDelete) return
          const id = toDelete.id
          api.templates
            .delete(id)
            .then(() => {
              setSaved((rows) => rows.filter((row) => row.id !== id))
              setThumbs((current) => {
                const next = { ...current }
                delete next[id]
                return next
              })
              toast.success('Template deleted')
            })
            .catch((err: Error) => toast.error(err.message))
        }}
      />
    </div>
  )
}
