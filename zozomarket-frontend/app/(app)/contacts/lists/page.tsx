'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ExternalLink, Layers, Pencil, Plus, Tag, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  ConfirmDialog,
  EmptyState,
  FilterBar,
  KpiCard,
  KpiCardSkeleton,
  NativeSelect,
  PageHeader,
  SearchInput,
  ShowMoreButton,
  StatusBadge,
  TableSkeleton,
  TableWrap,
  td,
  th,
} from '@/components/app/shared'
import { TagSelect } from '@/components/app/tag-select'
import { api, Contact, Segment, WorkspaceTag } from '@/lib/api'

type SegmentFormState = {
  name: string
  description: string
  tags: string[]
  matchType: 'any' | 'all'
  status: string
  source: string
}

const DEFAULT_FORM: SegmentFormState = {
  name: '',
  description: '',
  tags: [],
  matchType: 'any',
  status: 'All statuses',
  source: 'All sources',
}

export default function ListsSegmentsPage() {
  const [segments, setSegments] = useState<Segment[]>([])
  const [tags, setTags] = useState<WorkspaceTag[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')

  const [dialogMode, setDialogMode] = useState<null | 'create' | 'edit'>(null)
  const [editing, setEditing] = useState<Segment | null>(null)
  const [form, setForm] = useState<SegmentFormState>(DEFAULT_FORM)
  const [previewCount, setPreviewCount] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState<Segment | null>(null)

  const [viewingSegment, setViewingSegment] = useState<Segment | null>(null)
  const [viewingContacts, setViewingContacts] = useState<Contact[]>([])
  const [contactsTotal, setContactsTotal] = useState(0)
  const [contactsPage, setContactsPage] = useState(1)
  const [loadingContacts, setLoadingContacts] = useState(false)
  const [loadingMoreContacts, setLoadingMoreContacts] = useState(false)

  const loadData = () => {
    setLoading(true)
    Promise.allSettled([
      api.segments.list().then((rows) => {
        setSegments(rows)
        const params = new URLSearchParams(window.location.search)
        const editId = params.get('edit')
        if (editId) {
          const target = rows.find((s) => s.id === editId)
          if (target) openEdit(target)
        } else if (params.get('create') === '1') {
          openCreate()
        }
      }),
      api.tags.list().then(setTags),
    ])
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (!dialogMode) return
    let active = true
    const timer = window.setTimeout(() => {
      api.segments
        .preview({
          tags: form.tags,
          matchType: form.matchType,
          status: form.status === 'All statuses' ? null : form.status,
          source: form.source === 'All sources' ? null : form.source,
        })
        .then((res) => {
          if (active) setPreviewCount(res.count)
        })
        .catch(() => {
          if (active) setPreviewCount(null)
        })
    }, 180)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [dialogMode, form])

  const openCreate = () => {
    setEditing(null)
    setForm(DEFAULT_FORM)
    setPreviewCount(null)
    setDialogMode('create')
  }

  const openEdit = (seg: Segment) => {
    setEditing(seg)
    setForm({
      name: seg.name,
      description: seg.description || '',
      tags: seg.tags,
      matchType: seg.matchType,
      status: seg.status || 'All statuses',
      source: seg.source || 'All sources',
    })
    setPreviewCount(seg.contactCount)
    setDialogMode('edit')
  }

  const handleSave = async () => {
    const trimmed = form.name.trim()
    if (!trimmed) {
      toast.error('List / segment name is required')
      return
    }
    setSaving(true)
    const payload = {
      name: trimmed,
      description: form.description.trim(),
      tags: form.tags,
      matchType: form.matchType,
      status: form.status === 'All statuses' ? null : form.status,
      source: form.source === 'All sources' ? null : form.source,
    }
    try {
      if (dialogMode === 'create') {
        const created = await api.segments.create(payload)
        setSegments((prev) => [created, ...prev])
        toast.success(`Created list "${created.name}"`)
      } else if (editing) {
        const updated = await api.segments.update(editing.id, payload)
        setSegments((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
        toast.success(`Updated list "${updated.name}"`)
      }
      setDialogMode(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save list')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (seg: Segment) => {
    try {
      await api.segments.delete(seg.id)
      setSegments((prev) => prev.filter((s) => s.id !== seg.id))
      toast.success(`Deleted list "${seg.name}"`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete list')
    }
  }

  const openContactsDrawer = async (seg: Segment) => {
    setViewingSegment(seg)
    setViewingContacts([])
    setLoadingContacts(true)
    try {
      const res = await api.segments.contactsPage(seg.id, { page: 1 })
      setViewingContacts(res.data)
      setContactsTotal(res.total)
      setContactsPage(1)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load list contacts')
    } finally {
      setLoadingContacts(false)
    }
  }

  const loadMoreContacts = async () => {
    if (!viewingSegment) return
    setLoadingMoreContacts(true)
    try {
      const next = contactsPage + 1
      const res = await api.segments.contactsPage(viewingSegment.id, { page: next })
      setViewingContacts((prev) => {
        const seen = new Set(prev.map((c) => c.id))
        return [...prev, ...res.data.filter((c) => !seen.has(c.id))]
      })
      setContactsTotal(res.total)
      setContactsPage(next)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load more contacts')
    } finally {
      setLoadingMoreContacts(false)
    }
  }

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    if (!term) return segments
    return segments.filter(
      (s) =>
        s.name.toLowerCase().includes(term) ||
        s.description?.toLowerCase().includes(term) ||
        s.tags.some((t) => t.toLowerCase().includes(term)),
    )
  }, [segments, q])

  const largestAudience = segments.reduce((max, s) => Math.max(max, s.contactCount), 0)

  return (
    <div>
      <PageHeader
        title="Lists & Segments"
        description="Build dynamic audience lists from tags, subscription status, and signup source for targeted campaigns and automation rules."
        actions={
          <>
            <Link href="/contacts/tags">
              <Button variant="outline">Manage Tags</Button>
            </Link>
            <Button onClick={openCreate}>
              <Plus className="mr-1.5 size-4" /> New List / Segment
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
        </div>
      ) : (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <KpiCard label="Total lists & segments" value={String(segments.length)} icon={Layers} />
          <KpiCard label="Largest list audience" value={String(largestAudience)} icon={Users} />
          <KpiCard label="Available workspace tags" value={String(tags.length)} icon={Tag} />
        </div>
      )}

      <FilterBar>
        <SearchInput value={q} onChange={setQ} placeholder="Search lists by name or tag…" />
        <span className="ml-auto text-xs text-muted-foreground">
          {filtered.length} {filtered.length === 1 ? 'list' : 'lists'}
        </span>
      </FilterBar>

      {loading ? (
        <TableSkeleton columns={4} rows={5} />
      ) : (
      <TableWrap>
        {filtered.length === 0 ? (
          <EmptyState
            icon={Layers}
            title={q ? 'No matching lists' : 'No lists or segments yet'}
            description={
              q
                ? 'Try a different keyword or create a new audience list.'
                : 'Group subscribers automatically by tags, subscription status, and source.'
            }
            action={
              !q ? (
                <Button size="sm" onClick={openCreate} className="mt-2">
                  <Plus className="mr-1.5 size-3.5" /> Create first list
                </Button>
              ) : undefined
            }
          />
        ) : (
          <table className="w-full border-collapse">
            <thead className="border-b border-border bg-muted/60">
              <tr>
                <th className={th}>List / Segment</th>
                <th className={th}>Rules</th>
                <th className={th}>Contacts</th>
                <th className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((seg) => (
                <tr key={seg.id} className="transition-colors hover:bg-muted/40">
                  <td className={`${td} whitespace-normal`}>
                    <div className="font-medium">{seg.name}</div>
                    {seg.description && (
                      <div className="text-xs text-muted-foreground">{seg.description}</div>
                    )}
                  </td>
                  <td className={`${td} whitespace-normal`}>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium uppercase">
                        {seg.matchType === 'all' ? 'Match All' : 'Match Any'}
                      </span>
                      {seg.tags.length > 0 ? (
                        seg.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px]"
                          >
                            {t}
                          </span>
                        ))
                      ) : (
                        <span className="text-muted-foreground">Any tag</span>
                      )}
                      {seg.status && (
                        <span className="rounded bg-accent/60 px-2 py-0.5 text-[11px]">
                          Status: {seg.status}
                        </span>
                      )}
                      {seg.source && (
                        <span className="rounded bg-accent/60 px-2 py-0.5 text-[11px]">
                          Source: {seg.source}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className={td}>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openContactsDrawer(seg)}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium hover:border-primary hover:text-primary"
                      >
                        <Users className="size-3" />
                        <span>{seg.contactCount}</span>
                      </button>
                      <Link
                        href={`/contacts?segment=${encodeURIComponent(seg.id)}`}
                        title="Open filtered view in Contacts"
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <ExternalLink className="size-3.5" />
                      </Link>
                    </div>
                  </td>
                  <td className={`${td} text-right`}>
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Edit list"
                        onClick={() => openEdit(seg)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        title="Delete list"
                        onClick={() => setToDelete(seg)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableWrap>
      )}

      <Dialog open={dialogMode !== null} onOpenChange={(o) => !o && setDialogMode(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {dialogMode === 'create' ? 'Create list / segment' : 'Edit list / segment'}
            </DialogTitle>
            <DialogDescription>
              Combine workspace tags, contact status, and acquisition source into a live audience.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="seg-name">Name</Label>
              <Input
                id="seg-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Repeat Customers"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="seg-desc">Description</Label>
              <Textarea
                id="seg-desc"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Who belongs in this audience?"
                rows={2}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>Required tags</Label>
                <div className="flex items-center gap-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, matchType: 'any' })}
                    className={`rounded px-2 py-0.5 ${
                      form.matchType === 'any' ? 'bg-primary text-primary-foreground' : 'bg-muted'
                    }`}
                  >
                    Match any
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, matchType: 'all' })}
                    className={`rounded px-2 py-0.5 ${
                      form.matchType === 'all' ? 'bg-primary text-primary-foreground' : 'bg-muted'
                    }`}
                  >
                    Match all
                  </button>
                </div>
              </div>
              <TagSelect
                mode="multi"
                tags={tags}
                onTagsChanged={setTags}
                value={form.tags}
                onChange={(nextTags) => setForm({ ...form, tags: nextTags })}
                placeholder="Any tag (optional)"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Status filter</Label>
                <NativeSelect
                  label="Status"
                  value={form.status}
                  onChange={(v) => setForm({ ...form, status: v })}
                  options={['All statuses', 'Subscribed', 'Unsubscribed', 'Pending']}
                  className="w-full"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Source filter</Label>
                <NativeSelect
                  label="Source"
                  value={form.source}
                  onChange={(v) => setForm({ ...form, source: v })}
                  options={['All sources', 'Form', 'CSV', 'Manual', 'Checkout', 'API']}
                  className="w-full"
                />
              </div>
            </div>

            {previewCount !== null && (
              <div className="rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                Live match estimate:{' '}
                <strong className="text-foreground">{previewCount}</strong>{' '}
                {previewCount === 1 ? 'contact' : 'contacts'}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogMode(null)}>
              Cancel
            </Button>
            <Button disabled={saving} onClick={handleSave}>
              {saving ? 'Saving…' : dialogMode === 'create' ? 'Create list' : 'Save changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={viewingSegment !== null} onOpenChange={(o) => !o && setViewingSegment(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{viewingSegment?.name}</DialogTitle>
            <DialogDescription>
              Contacts currently matching this list’s dynamic rules.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 overflow-y-auto divide-y divide-border rounded-md border border-border">
            {loadingContacts ? (
              <div className="p-6 text-center text-xs text-muted-foreground">Loading contacts…</div>
            ) : viewingContacts.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No contacts currently match this list.
              </div>
            ) : (
              viewingContacts.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{c.name || c.email}</div>
                    <div className="truncate text-xs text-muted-foreground">{c.email}</div>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
              ))
            )}
            <ShowMoreButton
              shown={viewingContacts.length}
              total={contactsTotal}
              loading={loadingMoreContacts}
              onClick={() => void loadMoreContacts()}
            />
          </div>
          <DialogFooter>
            {viewingSegment && (
              <Link href={`/contacts?segment=${encodeURIComponent(viewingSegment.id)}`}>
                <Button variant="outline">Open in Contacts</Button>
              </Link>
            )}
            <Button onClick={() => setViewingSegment(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete list "${toDelete?.name ?? ''}"?`}
        description="Contacts themselves will not be deleted — only the saved list/segment definition."
        onConfirm={() => {
          if (toDelete) void handleDelete(toDelete)
        }}
      />
    </div>
  )
}
