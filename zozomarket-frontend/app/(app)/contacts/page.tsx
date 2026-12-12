'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import {
  Download,
  Filter,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  PageHeader,
  KpiCard,
  KpiCardSkeleton,
  SearchInput,
  NativeSelect,
  FilterBar,
  StatusBadge,
  EmptyState,
  TableSkeleton,
  TableWrap,
  ConfirmDialog,
  th,
  td,
} from '@/components/app/shared'
import { TagSelect } from '@/components/app/tag-select'
import { api, type Contact, type Segment, type WorkspaceTag } from '@/lib/api'
import { fmtDate } from '@/lib/format'

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function ContactsPage() {
  const router = useRouter()
  const [rows, setRows] = useState<Contact[]>([])
  const [segments, setSegments] = useState<Segment[]>([])
  const [loading, setLoading] = useState(true)
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null)
  const [tagCount, setTagCount] = useState(0)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('All statuses')
  const [tag, setTag] = useState('All tags')
  const [attrKey, setAttrKey] = useState('All attributes')
  const [attrValue, setAttrValue] = useState('All values')
  const [sel, setSel] = useState<string[]>([])
  const [editing, setEditing] = useState<Contact | 'new' | null>(null)
  const [formTags, setFormTags] = useState<string[]>([])
  const [workspaceTags, setWorkspaceTags] = useState<WorkspaceTag[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [toDelete, setToDelete] = useState<string[] | null>(null)
  const [dialog, setDialog] = useState<null | 'import' | 'bulkTag'>(null)
  const [bulkTagName, setBulkTagName] = useState('')
  const [segmentToDelete, setSegmentToDelete] = useState<Segment | null>(null)
  const [, startTransition] = useTransition()

  const reloadData = () => {
    setLoading(true)
    Promise.allSettled([
      api.contacts.list().then(setRows).catch((err: Error) => toast.error(err.message)),
      api.contacts.tags().then((tags) => setTagCount(tags.length)).catch(() => {}),
      api.tags.list().then(setWorkspaceTags).catch(() => {}),
      api.segments.list().then(setSegments).catch(() => {}),
    ]).finally(() => setLoading(false))
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const initialTag = params.get('tag')
    const initialSegment = params.get('segment')
    const initialAttr = params.get('attribute')
    const initialAttrValue = params.get('attributeValue')
    if (initialTag) setTag(initialTag)
    if (initialSegment) setActiveSegmentId(initialSegment)
    if (initialAttr) setAttrKey(initialAttr)
    if (initialAttrValue) setAttrValue(initialAttrValue)
    reloadData()
  }, [])

  const allTags = Array.from(new Set(rows.flatMap((r) => r.tags)))
  const allAttrKeys = Array.from(
    new Set(rows.flatMap((r) => Object.keys(r.attributes ?? {}))),
  ).sort((a, b) => a.localeCompare(b))
  const allAttrValues =
    attrKey === 'All attributes'
      ? []
      : Array.from(
          new Set(
            rows
              .map((r) => r.attributes?.[attrKey])
              .filter((v) => v != null && String(v).trim() !== '')
              .map((v) => String(v)),
          ),
        ).sort((a, b) => a.localeCompare(b))
  const activeSegment = segments.find((s) => s.id === activeSegmentId) ?? null

  // Contacts filtering: search + status + tag + attribute + active segment rules
  const list = rows.filter((r) => {
    // Basic search and dropdown filters
    const matchesSearch = (r.name + r.email).toLowerCase().includes(q.toLowerCase())
    const matchesStatus = status === 'All statuses' || r.status === status
    const matchesTag = tag === 'All tags' || r.tags.includes(tag)
    const rawAttr = r.attributes?.[attrKey]
    const matchesAttr =
      attrKey === 'All attributes' ||
      (rawAttr != null &&
        String(rawAttr).trim() !== '' &&
        (attrValue === 'All values' || String(rawAttr) === attrValue))

    if (!matchesSearch || !matchesStatus || !matchesTag || !matchesAttr) return false

    // Segment rule filtering if a segment is currently selected
    if (activeSegment) {
      if (activeSegment.status && r.status.toLowerCase() !== activeSegment.status.toLowerCase()) return false
      if (activeSegment.source) {
        const wanted = activeSegment.source.trim().toLowerCase()
        const actual = (r.source || '').trim().toLowerCase()
        const sourceOk =
          wanted === 'csv' || wanted === 'csv import'
            ? actual.includes('csv')
            : wanted === 'form' || wanted === 'forms'
              ? actual.includes('form') || actual.includes('landing page')
              : actual === wanted
        if (!sourceOk) return false
      }
      if (activeSegment.tags && activeSegment.tags.length > 0) {
        if (activeSegment.matchType === 'all') {
          const hasAll = activeSegment.tags.every((t) => r.tags.includes(t))
          if (!hasAll) return false
        } else {
          const hasAny = activeSegment.tags.some((t) => r.tags.includes(t))
          if (!hasAny) return false
        }
      }
    }

    return true
  })

  const allSelected = list.length > 0 && list.every((r) => sel.includes(r.id))

  const handleDeleteSegment = async () => {
    if (!segmentToDelete) return
    try {
      await api.segments.delete(segmentToDelete.id)
      setSegments((prev) => prev.filter((s) => s.id !== segmentToDelete.id))
      if (activeSegmentId === segmentToDelete.id) {
        setActiveSegmentId(null)
      }
      toast.success(`Segment "${segmentToDelete.name}" deleted`)
      setSegmentToDelete(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete segment')
    }
  }

  useEffect(() => {
    if (!editing) {
      setFormTags([])
      return
    }
    setFormTags(editing === 'new' ? [] : editing.tags)
  }, [editing])

  const saveContact = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const name = String(f.get('name')).trim()
    const email = String(f.get('email')).trim()
    const consent = f.get('consent') === 'on'
    const errs: Record<string, string> = {}
    if (!name) errs.name = 'Name is required.'
    if (!emailRe.test(email)) errs.email = 'Enter a valid email address.'
    else if (rows.some((r) => r.email === email && (editing === 'new' || r.id !== editing?.id))) {
      errs.email = 'This email already exists.'
    }
    setErrors(errs)
    if (Object.keys(errs).length) return
    const tags = formTags.map((t) => t.trim()).filter(Boolean)
    const contactStatus = consent ? 'Subscribed' : 'Pending'
    try {
      if (editing === 'new') {
        const created = await api.contacts.create({ name, email, tags, source: 'Manual', status: contactStatus })
        setRows((r) => [created, ...r])
        toast.success('Contact added')
      } else if (editing) {
        const updated = await api.contacts.update(editing.id, {
          name,
          email,
          tags,
          status: editing.status === 'Unsubscribed' ? 'Unsubscribed' : contactStatus,
        })
        setRows((r) => r.map((x) => (x.id === editing.id ? updated : x)))
        toast.success('Contact updated')
      }
      setEditing(null)
      api.tags.list().then(setWorkspaceTags).catch(() => {})
      api.contacts.tags().then((t) => setTagCount(t.length)).catch(() => {})
      // Refresh segments to reflect updated counts
      api.segments.list().then(setSegments).catch(() => {})
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the contact')
    }
  }

  const exportCsv = () => {
    const exportRows = list
    const csv = [
      'Name,Email,Tags,Source,Status,Added',
      ...exportRows.map((r) => [r.name, r.email, r.tags.join(';'), r.source, r.status, r.added].join(',')),
    ].join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = activeSegment ? `contacts-${activeSegment.name.toLowerCase().replace(/\s+/g, '-')}.csv` : 'contacts.csv'
    a.click()
    toast.success(`Exported ${exportRows.length} contacts`)
  }

  const current = editing && editing !== 'new' ? editing : null

  return (
    <div>
      <PageHeader
        title="Contacts & Audience"
        description="Manage your audience, create dynamic segments, and organize subscribers."
        actions={
          <>
            <Button variant="outline" onClick={() => setDialog('import')}>
              <Upload /> Import CSV
            </Button>
            <Button variant="outline" onClick={exportCsv}>
              <Download /> Export CSV
            </Button>
            <Link href="/contacts/lists?create=1">
              <Button variant="outline">
                <Layers /> Create Segment
              </Button>
            </Link>
            <Button onClick={() => { setErrors({}); setEditing('new') }}>
              <Plus /> Add Contact
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
        </div>
      ) : (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard label="Total Contacts" value={String(rows.length)} icon={Users} />
          <KpiCard label="Subscribed" value={String(rows.filter((r) => r.status === 'Subscribed').length)} icon={UserCheck} />
          <KpiCard label="Unsubscribed" value={String(rows.filter((r) => r.status === 'Unsubscribed').length)} icon={UserX} />
          <KpiCard label="Audience Segments" value={String(segments.length)} icon={Layers} />
        </div>
      )}

      {/* Segments Pill Selector Bar */}
      <div className="mb-6 rounded-xl border border-border bg-card p-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-border/60">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-primary" />
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Audience Segments
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {segments.length} saved
            </span>
          </div>
          <Link href="/contacts/lists?create=1">
            <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs text-primary">
              <Plus className="size-3.5" /> New Segment
            </Button>
          </Link>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {/* All Contacts pill */}
          <button
            type="button"
            onClick={() => setActiveSegmentId(null)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
              activeSegmentId === null
                ? 'border-primary bg-primary/10 text-primary shadow-xs'
                : 'border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground'
            }`}
          >
            <span>All Contacts</span>
            <span className="rounded-full bg-muted px-1.5 py-0.2 text-[11px] font-semibold">
              {rows.length}
            </span>
          </button>

          {/* Dynamic Segment Pills */}
          {segments.map((seg) => {
            const isActive = activeSegmentId === seg.id
            return (
              <div
                key={seg.id}
                className={`group inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all ${
                  isActive
                    ? 'border-primary bg-primary/15 text-primary shadow-xs ring-1 ring-primary/30'
                    : 'border-border bg-background hover:bg-muted/70 text-foreground'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveSegmentId(isActive ? null : seg.id)}
                  className="flex items-center gap-2"
                >
                  <span className="font-semibold">{seg.name}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[11px] font-semibold ${
                      isActive ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {seg.contactCount}
                  </span>
                </button>

                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <button
                        type="button"
                        aria-label={`Options for segment ${seg.name}`}
                        className="ml-0.5 rounded p-0.5 text-muted-foreground hover:bg-background/80 hover:text-foreground"
                      />
                    }
                  >
                    <MoreHorizontal className="size-3.5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => router.push(`/contacts/lists?edit=${encodeURIComponent(seg.id)}`)}>
                      <Pencil className="mr-2 size-3.5" /> Edit Segment
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setSegmentToDelete(seg)}
                    >
                      <Trash2 className="mr-2 size-3.5" /> Delete Segment
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )
          })}
        </div>
      </div>

      {/* Filter and Bulk Action Bar */}
      <FilterBar>
        <SearchInput value={q} onChange={setQ} placeholder="Search name or email" />
        <NativeSelect
          label="Subscription status"
          value={status}
          onChange={setStatus}
          options={['All statuses', 'Subscribed', 'Pending', 'Unsubscribed']}
        />
        <NativeSelect label="Tag" value={tag} onChange={setTag} options={['All tags', ...allTags]} />
        <NativeSelect
          label="Attribute"
          value={attrKey}
          onChange={(next) => {
            setAttrKey(next)
            setAttrValue('All values')
          }}
          options={['All attributes', ...allAttrKeys]}
        />
        {attrKey !== 'All attributes' && (
          <NativeSelect
            label="Attribute value"
            value={attrValue}
            onChange={setAttrValue}
            options={['All values', ...allAttrValues]}
          />
        )}

        {activeSegment && (
          <div className="flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs text-primary">
            <Filter className="size-3.5" />
            <span>
              Segment: <strong>{activeSegment.name}</strong> ({list.length} contacts)
            </span>
            <button
              type="button"
              onClick={() => setActiveSegmentId(null)}
              className="ml-1 rounded hover:bg-primary/20 p-0.5"
              aria-label="Clear active segment filter"
            >
              <X className="size-3" />
            </button>
          </div>
        )}

        {sel.length > 0 && (
          <div className="flex items-center gap-2 sm:ml-auto">
            <span className="text-sm text-muted-foreground">{sel.length} selected</span>
            <Button variant="outline" onClick={() => { setBulkTagName(''); setDialog('bulkTag') }}>
              Add tag
            </Button>
            <Button variant="destructive" onClick={() => setToDelete(sel)}>
              Delete
            </Button>
          </div>
        )}
      </FilterBar>

      {/* Contacts Table */}
      {loading ? (
        <TableSkeleton columns={9} rows={6} />
      ) : (
      <TableWrap>
        <table className="w-full">
          <thead className="border-b border-border bg-muted/60">
            <tr>
              <th scope="col" className={th}>
                <Checkbox
                  aria-label="Select all"
                  checked={allSelected}
                  onCheckedChange={(c) => setSel(c ? list.map((r) => r.id) : [])}
                />
              </th>
              {['Name', 'Email', 'Attributes', 'Tags', 'Source', 'Subscription', 'Date Added'].map((h) => (
                <th key={h} scope="col" className={th}>
                  {h}
                </th>
              ))}
              <th scope="col" className={th}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {list.map((c) => (
                <tr key={c.id} className="transition-colors hover:bg-muted/40">
                  <td className={td}>
                    <Checkbox
                      aria-label={`Select ${c.name}`}
                      checked={sel.includes(c.id)}
                      onCheckedChange={(v) =>
                        setSel((s) => (v ? [...s, c.id] : s.filter((x) => x !== c.id)))
                      }
                    />
                  </td>
                  <td className={`${td} font-medium`}>{c.name || '—'}</td>
                  <td className={`${td} text-muted-foreground`}>{c.email}</td>
                  <td className={`${td} text-muted-foreground`}>
                    {Object.entries(c.attributes ?? {})
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(', ') || '—'}
                  </td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-1">
                      {c.tags.length > 0
                        ? c.tags.map((t) => (
                            <span key={t} className="rounded-md border border-border px-1.5 py-0.5 text-xs">
                              {t}
                            </span>
                          ))
                        : <span className="text-xs text-muted-foreground">—</span>}
                    </div>
                  </td>
                  <td className={`${td} text-muted-foreground`}>{c.source}</td>
                  <td className={td}>
                    <StatusBadge status={c.status} />
                  </td>
                  <td className={`${td} text-muted-foreground`}>{fmtDate(c.added)}</td>
                  <td className={td}>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${c.name}`}
                          />
                        }
                      >
                        <MoreHorizontal />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => {
                            setErrors({})
                            setEditing(c)
                          }}
                        >
                          Edit
                        </DropdownMenuItem>
                        {c.status !== 'Unsubscribed' ? (
                          <DropdownMenuItem
                            onClick={async () => {
                              try {
                                const updated = await api.contacts.update(c.id, {
                                  status: 'Unsubscribed',
                                })
                                setRows((r) => r.map((x) => (x.id === c.id ? updated : x)))
                                toast.success('Marked as unsubscribed')
                                api.segments.list().then(setSegments).catch(() => {})
                              } catch (err) {
                                toast.error(
                                  err instanceof Error ? err.message : 'Could not update contact'
                                )
                              }
                            }}
                          >
                            Mark unsubscribed
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem disabled>
                            Resubscribe requires new consent
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => setToDelete([c.id])}
                        >
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {list.length === 0 && (
          <EmptyState
            icon={Users}
            title="No contacts found"
            description="No contacts match the active filters or segment."
          />
        )}
      </TableWrap>
      )}

      {/* Delete Segment Confirmation */}
      <ConfirmDialog
        open={!!segmentToDelete}
        onOpenChange={(o) => !o && setSegmentToDelete(null)}
        title={`Delete segment "${segmentToDelete?.name}"?`}
        description="The contacts in this segment will not be deleted. Only the segment definition is removed."
        onConfirm={handleDeleteSegment}
      />

      {/* Contact Edit / Create Dialog */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <form noValidate onSubmit={saveContact} className="flex flex-col gap-4" key={current?.id ?? 'new'}>
            <DialogHeader>
              <DialogTitle>{current ? 'Edit contact' : 'Add contact'}</DialogTitle>
              <DialogDescription>Only add people who have agreed to receive email.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="c-name">Full name</Label>
              <Input
                id="c-name"
                name="name"
                defaultValue={current?.name}
                aria-invalid={!!errors.name}
                aria-describedby="c-name-err"
              />
              {errors.name && <p id="c-name-err" className="text-xs text-destructive">{errors.name}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="c-email">Email</Label>
              <Input
                id="c-email"
                name="email"
                type="email"
                defaultValue={current?.email}
                aria-invalid={!!errors.email}
                aria-describedby="c-email-err"
              />
              {errors.email && <p id="c-email-err" className="text-xs text-destructive">{errors.email}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Tags</Label>
              <TagSelect
                mode="multi"
                tags={workspaceTags}
                onTagsChanged={setWorkspaceTags}
                value={formTags}
                onChange={setFormTags}
                placeholder="Select existing tags or type to create…"
              />
              <p className="text-xs text-muted-foreground">Pick from existing tags or type a new name to create one.</p>
            </div>
            {current && Object.keys(current.attributes ?? {}).length > 0 && (
              <div className="flex flex-col gap-1.5">
                <Label>Custom attributes &amp; milestones</Label>
                <div className="flex flex-wrap gap-1.5 rounded-lg border border-border bg-muted/40 p-2.5">
                  {Object.entries(current.attributes).map(([k, v]) => (
                    <span
                      key={k}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-xs"
                    >
                      <span className="font-medium text-muted-foreground">{k}:</span>
                      <span className="font-semibold text-foreground">{String(v)}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="consent"
                defaultChecked={current?.status === 'Subscribed'}
                className="mt-0.5 size-4 accent-[var(--primary)]"
              />
              <span>Contact has given explicit consent to receive marketing email.</span>
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Import CSV dialog */}
      <Dialog open={dialog === 'import'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import contacts</DialogTitle>
            <DialogDescription>
              Upload a CSV file with name and email columns. Existing contacts are updated by email.
            </DialogDescription>
          </DialogHeader>
          <Input
            type="file"
            accept=".csv,text/csv"
            aria-label="CSV file"
            onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                if (!importFile) {
                  toast.error('Choose a CSV file first')
                  return
                }
                try {
                  const result = await api.contacts.importCsv(importFile)
                  setRows(await api.contacts.list())
                  api.segments.list().then(setSegments).catch(() => {})
                  toast.success(`Imported ${result.created} new, updated ${result.updated}`)
                  setImportFile(null)
                  setDialog(null)
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Import failed')
                }
              }}
            >
              Import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk add tag dialog */}
      <Dialog open={dialog === 'bulkTag'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const tagName = bulkTagName.trim()
              if (!tagName) {
                toast.error('Select or enter a tag name')
                return
              }
              try {
                await api.contacts.bulkAddTag(sel, tagName)
                setRows((r) =>
                  r.map((x) =>
                    sel.includes(x.id)
                      ? { ...x, tags: Array.from(new Set([...x.tags, tagName])) }
                      : x
                  )
                )
                api.tags.list().then(setWorkspaceTags).catch(() => {})
                api.contacts.tags().then((tags) => setTagCount(tags.length)).catch(() => {})
                api.segments.list().then(setSegments).catch(() => {})
                toast.success(`Tag "${tagName}" added to ${sel.length} contact(s)`)
                setBulkTagName('')
                setDialog(null)
              } catch (err) {
                toast.error(err instanceof Error ? err.message : 'Could not add tag')
              }
            }}
            className="flex flex-col gap-4"
          >
            <DialogHeader>
              <DialogTitle>Add tag to {sel.length} contact(s)</DialogTitle>
              <DialogDescription>The tag will be applied to all selected contacts.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1.5">
              <Label>Tag name</Label>
              <TagSelect
                mode="single"
                tags={workspaceTags}
                onTagsChanged={setWorkspaceTags}
                value={bulkTagName}
                onChange={setBulkTagName}
                placeholder="Select existing tag or type to create…"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit">Add tag</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Selected Contacts Confirmation */}
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete ${toDelete?.length ?? 0} contact(s)?`}
        description="Deleted contacts are removed from all lists and segments."
        onConfirm={async () => {
          if (!toDelete) return
          await api.contacts.bulkDelete(toDelete)
          setRows((r) => r.filter((x) => !toDelete.includes(x.id)))
          setSel([])
          api.segments.list().then(setSegments).catch(() => {})
          toast.success('Deleted')
        }}
      />
    </div>
  )
}
