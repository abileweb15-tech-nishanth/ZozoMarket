'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ExternalLink, Pencil, Plus, Tag as TagIcon, Trash2, Users } from 'lucide-react'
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
  PageHeader,
  SearchInput,
  TableSkeleton,
  TableWrap,
  td,
  th,
} from '@/components/app/shared'
import { api, WorkspaceTag } from '@/lib/api'

const TAG_PALETTE = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#14b8a6',
]

export default function TagsPage() {
  const [tags, setTags] = useState<WorkspaceTag[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<WorkspaceTag | 'new' | null>(null)
  const [name, setName] = useState('')
  const [color, setColor] = useState('#6366f1')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState<WorkspaceTag | null>(null)

  const loadTags = () => {
    setLoading(true)
    api.tags
      .list()
      .then(setTags)
      .catch((err: Error) => toast.error(err.message || 'Failed to load tags'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadTags()
  }, [])

  const openCreate = () => {
    setEditing('new')
    setName('')
    setColor(TAG_PALETTE[tags.length % TAG_PALETTE.length])
    setDescription('')
  }

  const openEdit = (tag: WorkspaceTag) => {
    setEditing(tag)
    setName(tag.name)
    setColor(tag.color || '#6366f1')
    setDescription(tag.description || '')
  }

  const handleSave = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      toast.error('Tag name is required')
      return
    }
    setSaving(true)
    try {
      if (editing === 'new') {
        const created = await api.tags.create({
          name: trimmed,
          color,
          description: description.trim(),
        })
        setTags((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
        toast.success(`Tag "${created.name}" created`)
      } else if (editing) {
        const updated = await api.tags.update(editing.id, {
          name: trimmed,
          color,
          description: description.trim(),
        })
        setTags((prev) =>
          prev
            .map((t) => (t.id === updated.id ? updated : t))
            .sort((a, b) => a.name.localeCompare(b.name)),
        )
        toast.success(`Tag "${updated.name}" updated`)
      }
      setEditing(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save tag')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (tag: WorkspaceTag) => {
    try {
      await api.tags.delete(tag.id)
      setTags((prev) => prev.filter((t) => t.id !== tag.id))
      toast.success(`Deleted tag "${tag.name}"`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete tag')
    }
  }

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    if (!term) return tags
    return tags.filter(
      (t) => t.name.toLowerCase().includes(term) || t.description?.toLowerCase().includes(term),
    )
  }, [tags, q])

  const totalAssignments = tags.reduce((acc, t) => acc + t.count, 0)
  const unusedCount = tags.filter((t) => t.count === 0).length

  return (
    <div>
      <PageHeader
        title="Tags"
        description="Organize contacts with reusable workspace tags. Renaming or removing a tag updates every tagged contact, campaign filter, and automation rule."
        actions={
          <>
            <Link href="/contacts">
              <Button variant="outline">
                <Users className="mr-1.5 size-4" /> View Contacts
              </Button>
            </Link>
            <Button onClick={openCreate}>
              <Plus className="mr-1.5 size-4" /> New Tag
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
          <KpiCard label="Total tags" value={String(tags.length)} icon={TagIcon} />
          <KpiCard label="Tagged contact assignments" value={String(totalAssignments)} icon={Users} />
          <KpiCard label="Unused tags" value={String(unusedCount)} />
        </div>
      )}

      <FilterBar>
        <SearchInput value={q} onChange={setQ} placeholder="Search tags by name or note…" />
        <span className="ml-auto text-xs text-muted-foreground">
          {filtered.length} {filtered.length === 1 ? 'tag' : 'tags'}
        </span>
      </FilterBar>

      {loading ? (
        <TableSkeleton columns={4} rows={5} />
      ) : (
      <TableWrap>
        {filtered.length === 0 ? (
          <EmptyState
            icon={TagIcon}
            title={q ? 'No matching tags' : 'No tags yet'}
            description={
              q
                ? 'Try a different search term or create a new tag.'
                : 'Create tags to classify leads, VIP buyers, newsletter subscribers, and automation triggers.'
            }
            action={
              !q ? (
                <Button size="sm" onClick={openCreate} className="mt-2">
                  <Plus className="mr-1.5 size-3.5" /> Create first tag
                </Button>
              ) : undefined
            }
          />
        ) : (
          <table className="w-full border-collapse">
            <thead className="border-b border-border bg-muted/60">
              <tr>
                <th className={th}>Tag</th>
                <th className={th}>Description</th>
                <th className={th}>Contacts</th>
                <th className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((tag) => (
                <tr key={tag.id} className="transition-colors hover:bg-muted/40">
                  <td className={td}>
                    <div className="flex items-center gap-2.5 font-medium">
                      <span
                        className="h-3 w-3 rounded-full shrink-0 border border-black/10"
                        style={{ backgroundColor: tag.color || '#6366f1' }}
                      />
                      <span>{tag.name}</span>
                    </div>
                  </td>
                  <td className={`${td} max-w-md whitespace-normal text-muted-foreground`}>
                    {tag.description ? (
                      <span className="text-xs">{tag.description}</span>
                    ) : (
                      <span className="text-xs italic text-muted-foreground/60">No description</span>
                    )}
                  </td>
                  <td className={td}>
                    <Link
                      href={`/contacts?tag=${encodeURIComponent(tag.name)}`}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium hover:border-primary hover:text-primary"
                    >
                      <span>{tag.count}</span>
                      <ExternalLink className="size-3 opacity-60" />
                    </Link>
                  </td>
                  <td className={`${td} text-right`}>
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Edit tag"
                        onClick={() => openEdit(tag)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        title="Delete tag"
                        onClick={() => setToDelete(tag)}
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

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'Create tag' : 'Edit tag'}</DialogTitle>
            <DialogDescription>
              {editing === 'new'
                ? 'Tags are shared across Contacts, Campaigns, Segments, and Automations.'
                : 'Renaming a tag automatically updates every contact currently carrying it.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="tag-name">Tag name</Label>
              <Input
                id="tag-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. VIP Buyers"
                maxLength={80}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Badge color</Label>
              <div className="flex flex-wrap items-center gap-2">
                {TAG_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    className={`h-7 w-7 rounded-full border-2 transition-transform ${
                      color.toLowerCase() === hex ? 'scale-110 border-foreground' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select color ${hex}`}
                  />
                ))}
                <Input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-8 w-12 cursor-pointer p-1"
                  aria-label="Custom tag color"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tag-desc">Description (optional)</Label>
              <Textarea
                id="tag-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="When should team members apply this tag?"
                rows={2}
                maxLength={255}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button disabled={saving} onClick={handleSave}>
              {saving ? 'Saving…' : editing === 'new' ? 'Create tag' : 'Save changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete tag "${toDelete?.name ?? ''}"?`}
        description="This removes the tag from your workspace and unlinks it from all contacts."
        onConfirm={() => {
          if (toDelete) void handleDelete(toDelete)
        }}
      />
    </div>
  )
}
