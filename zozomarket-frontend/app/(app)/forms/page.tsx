'use client'

import { Suspense, useEffect, useState, type FormEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GripVertical,
  Laptop,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Smartphone,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { EmbedOptions } from '@/components/forms/embed-options'
import { copyToClipboard } from '@/lib/clipboard'
import { FormRenderer } from '@/components/forms/form-renderer'
import {
  ConfirmDialog,
  EmptyState,
  FilterBar,
  NativeSelect,
  PageHeader,
  SearchInput,
  Segmented,
  ShowMoreButton,
  StatusBadge,
  TableSkeleton,
  TableWrap,
  td,
  tdRight,
  th,
  thRight,
} from '@/components/app/shared'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  api,
  DEFAULT_FORM_DESIGN,
  type FormDesign,
  type FormField,
  type FormSubmission,
  type LeadForm,
} from '@/lib/api'
import { cn } from '@/lib/utils'
import { useDebouncedValue, usePagedList } from '@/lib/use-paged-list'

const kindFilters = ['All Forms', 'Signup Forms', 'Embedded Forms', 'Popup Forms'] as const
type KindFilter = (typeof kindFilters)[number]

const formTypes: Array<'Signup Forms' | 'Embedded Forms' | 'Popup Forms'> = [
  'Signup Forms',
  'Embedded Forms',
  'Popup Forms',
]

const builderTabs = [
  { id: 'fields', label: 'Fields', icon: SlidersHorizontal },
  { id: 'design', label: 'Design', icon: Palette },
  { id: 'settings', label: 'Settings', icon: Settings2 },
  { id: 'embed', label: 'Publish', icon: Code2 },
] as const
type BuilderTab = (typeof builderTabs)[number]['id']

const FIELD_TYPES: Array<{ value: FormField['type']; label: string }> = [
  { value: 'text', label: 'Text' },
  { value: 'textarea', label: 'Long text' },
  { value: 'email', label: 'Email' },
  { value: 'tel', label: 'Phone' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'select', label: 'Dropdown' },
  { value: 'radio', label: 'Multiple choice' },
  { value: 'checkbox', label: 'Checkbox' },
]

function visitorLink(slug: string) {
  if (typeof window === 'undefined') return `/f/${slug}`
  return `${window.location.origin}/f/${slug}`
}

function slugifyText(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
}

function sanitizeSlugDraft(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+/, '')
    .slice(0, 100)
}

function fieldKey(label: string) {
  const words = label.replace(/[^A-Za-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean)
  const name = words
    .map((word, index) => {
      const lower = word.toLowerCase()
      return index === 0 ? lower : lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join('')
  return (name || 'field').replace(/^\d/, 'f')
}

function FormsPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const urlFormId = searchParams.get('form')

  const [kindFilter, setKindFilter] = useState<KindFilter>('All Forms')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [q, setQ] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<LeadForm | null>(null)

  // Builder state
  const [viewMode, setViewMode] = useState<'builder' | 'submissions'>('builder')
  const [builderTab, setBuilderTab] = useState<BuilderTab>('fields')
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createKind, setCreateKind] = useState<'Signup Forms' | 'Embedded Forms' | 'Popup Forms'>('Signup Forms')
  const [createCustomSlug, setCreateCustomSlug] = useState('')
  const [createSlugTouched, setCreateSlugTouched] = useState(false)

  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [formKind, setFormKind] = useState<'Signup Forms' | 'Embedded Forms' | 'Popup Forms'>('Signup Forms')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [successMessage, setSuccessMessage] = useState('Thanks for subscribing!')
  const [redirectUrl, setRedirectUrl] = useState('')
  const [tags, setTags] = useState('')
  const [doubleOptIn, setDoubleOptIn] = useState(false)
  const [allowedDomainsText, setAllowedDomainsText] = useState('')
  const [design, setDesign] = useState<FormDesign>(DEFAULT_FORM_DESIGN)
  const [fields, setFields] = useState<FormField[]>([])
  const [expandedField, setExpandedField] = useState<string | null>(null)

  // Add field form state
  const [newFieldLabel, setNewFieldLabel] = useState('')
  const [newFieldType, setNewFieldType] = useState<FormField['type']>('text')
  const [newFieldRequired, setNewFieldRequired] = useState(false)
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null)
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)

  // Submissions paging
  const [submissionsEpoch, setSubmissionsEpoch] = useState(0)

  const dq = useDebouncedValue(q, 300)
  const { rows: items, setRows: setItems, total, loading, loadingMore, error, loadMore } = usePagedList<LeadForm>(
    (page) =>
      api.forms.listPage({
        page,
        q: dq || undefined,
        kind: kindFilter === 'All Forms' ? undefined : kindFilter,
        status: statusFilter === 'All statuses' ? undefined : statusFilter,
      }),
    [dq, kindFilter, statusFilter],
  )

  const {
    rows: submissions,
    total: submissionsTotal,
    loading: loadingSubmissions,
    loadingMore: loadingMoreSubmissions,
    loadMore: loadMoreSubmissions,
  } = usePagedList<FormSubmission>(
    (page) =>
      selectedId
        ? api.forms.submissionsPage(selectedId, { page }).then((res) => ({
            ...res,
            data: (res.data ?? []).filter((sub): sub is FormSubmission => Boolean(sub && sub.id)),
          }))
        : Promise.resolve({ data: [], total: 0, page: 1, pageSize: 25, pages: 0 }),
    [selectedId, submissionsEpoch],
  )

  const hydrateBuilder = (form: LeadForm) => {
    if (!form?.id) return
    setSelectedId(form.id)
    setName(form.name)
    setSlug(form.slug)
    setFormKind(form.kind === 'Landing Pages' ? 'Signup Forms' : form.kind)
    setTitle(form.title || form.name)
    setDescription(form.description || '')
    setSuccessMessage(form.successMessage || 'Thanks for subscribing!')
    setRedirectUrl(form.redirectUrl || '')
    setTags((form.tags ?? []).join(', '))
    setDoubleOptIn(form.doubleOptIn)
    setAllowedDomainsText((form.allowedDomains ?? []).join('\n'))
    setDesign({ ...DEFAULT_FORM_DESIGN, ...(form.design ?? {}) })
    setFields(form.fields ?? [])
    setExpandedField(null)
    setViewMode('builder')
  }

  const openForm = (form: LeadForm, syncUrl = true) => {
    if (!form?.id) return
    hydrateBuilder(form)
    setSubmissionsEpoch((n) => n + 1)
    if (syncUrl) {
      router.replace(`/forms?form=${encodeURIComponent(form.id)}`, { scroll: false })
    }
  }

  const closeBuilder = () => {
    setSelectedId(null)
    router.replace('/forms', { scroll: false })
  }

  useEffect(() => {
    if (error) toast.error(error)
  }, [error])

  useEffect(() => {
    if (!urlFormId) return
    api.forms.get(urlFormId).then(hydrateBuilder).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlFormId])

  const selected = (selectedId ? items.find((item) => item?.id === selectedId) : null) ?? null
  const filteredList = items

  const patchDesign = (patch: Partial<FormDesign>) => {
    setDesign((prev) => ({ ...prev, ...patch }))
  }

  const updateFieldAt = (idx: number, patch: Partial<FormField>) => {
    setFields((current) => current.map((f, i) => (i === idx ? { ...f, ...patch } : f)))
  }

  const moveField = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= fields.length) return
    setFields((current) => {
      const updated = [...current]
      const [moved] = updated.splice(fromIdx, 1)
      updated.splice(toIdx, 0, moved)
      return updated
    })
  }

  const addField = (event: FormEvent) => {
    event.preventDefault()
    const label = newFieldLabel.trim()
    if (!label) return
    let baseKey = fieldKey(label)
    let key = baseKey
    let suffix = 2
    while (fields.some((f) => f.name === key) || key === 'email' || key === 'name' || key === 'website' || key === 'consent') {
      key = `${baseKey}${suffix}`
      suffix += 1
    }
    const needsOptions = newFieldType === 'select' || newFieldType === 'radio'
    const created: FormField = {
      name: key,
      label,
      type: newFieldType,
      required: newFieldRequired,
      placeholder: '',
      helpText: '',
      options: needsOptions ? ['Option 1', 'Option 2'] : undefined,
    }
    setFields((current) => [...current, created])
    setNewFieldLabel('')
    setNewFieldRequired(false)
    setExpandedField(key)
  }

  const saveChanges = async (nextStatus?: LeadForm['status']) => {
    if (!selected) return
    const cleanSlug = slug.replace(/^-+|-+$/g, '')
    if (!cleanSlug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
      toast.error('URL slug must contain lowercase letters, numbers, and hyphens.')
      setBuilderTab('settings')
      return
    }
    const invalidChoice = fields.find(
      (f) => (f.type === 'select' || f.type === 'radio') && !(f.options ?? []).filter((o) => o.trim()).length,
    )
    if (invalidChoice) {
      toast.error(`Field "${invalidChoice.label}" needs at least one option.`)
      setBuilderTab('fields')
      setExpandedField(invalidChoice.name)
      return
    }

    setSaving(true)
    try {
      const cleanFields = fields.map((f) => ({
        ...f,
        placeholder: f.placeholder?.trim() || null,
        helpText: f.helpText?.trim() || null,
        options:
          f.type === 'select' || f.type === 'radio'
            ? (f.options ?? []).map((o) => o.trim()).filter(Boolean)
            : null,
      }))
      const domains = allowedDomainsText
        .split(/[\n,]+/)
        .map((d) => d.trim())
        .filter(Boolean)

      const saved = await api.forms.update(selected.id, {
        name: name.trim() || selected.name,
        ...(cleanSlug !== selected.slug ? { slug: cleanSlug } : {}),
        kind: formKind,
        title,
        description,
        successMessage: successMessage.trim() || 'Thanks for subscribing!',
        redirectUrl: redirectUrl.trim() || null,
        tags: tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        fields: cleanFields,
        design,
        allowedDomains: domains,
        doubleOptIn,
        ...(nextStatus ? { status: nextStatus } : {}),
      })
      setItems((rows) => rows.filter(Boolean).map((row) => (row.id === saved.id ? saved : row)))
      hydrateBuilder(saved)
      toast.success(
        nextStatus === 'Live' ? 'Form published and live' : nextStatus === 'Paused' ? 'Form paused' : 'Form saved',
      )
    } catch (error) {
      console.error('[Forms] saveChanges failed:', error)
      const message = error instanceof Error ? error.message : 'Could not save the form'
      if (message.toLowerCase().includes('slug')) {
        setBuilderTab('settings')
      }
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const removeForm = async () => {
    if (!toDelete?.id) return
    try {
      await api.forms.delete(toDelete.id)
      setItems((rows) => rows.filter((row) => Boolean(row?.id) && row.id !== toDelete.id))
      if (selectedId === toDelete.id) closeBuilder()
      toast.success(`${toDelete.name} deleted`)
    } catch (error) {
      console.error('[Forms] removeForm failed:', error)
      toast.error(error instanceof Error ? error.message : 'Could not delete the form')
    }
  }

  const exportSubmissions = async () => {
    if (!selected?.id) return
    try {
      toast.info('Exporting submissions...')
      await api.forms.exportCsv(selected.id, selected.name)
      toast.success('Submissions downloaded')
    } catch (error) {
      console.error('[Forms] exportSubmissions failed:', error)
      toast.error(error instanceof Error ? error.message : 'Could not export submissions')
    }
  }

  const openCreateDialog = () => {
    const targetKind = kindFilter === 'All Forms' ? 'Signup Forms' : kindFilter
    setCreateKind(targetKind)
    setCreateName('')
    setCreateCustomSlug('')
    setCreateSlugTouched(false)
    setCreateDialogOpen(true)
  }

  const createNewForm = async (event?: FormEvent) => {
    event?.preventDefault()
    if (creating) return
    const trimmedName = createName.trim()
    if (!trimmedName) {
      toast.error('Please enter a name for your form.')
      return
    }
    const explicitSlug = createSlugTouched ? createCustomSlug.replace(/^-+|-+$/g, '') : ''
    if (createSlugTouched && (!explicitSlug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(explicitSlug))) {
      toast.error('Custom URL slug must use lowercase letters, numbers, and hyphens.')
      return
    }

    setCreating(true)
    try {
      const created = await api.forms.create({
        name: trimmedName,
        kind: createKind,
        ...(explicitSlug ? { slug: explicitSlug } : {}),
        tags: [trimmedName],
        title: trimmedName,
        successMessage: 'Thanks for subscribing!',
        design: DEFAULT_FORM_DESIGN,
      })
      if (!created?.id) {
        throw new Error('Could not create the form: empty response from server.')
      }
      setCreateDialogOpen(false)
      setItems((rows) => [created, ...rows.filter(Boolean)])
      openForm(created)
      toast.success(`${created.name} created at /f/${created.slug}`)
    } catch (error) {
      console.error('[Forms] createNewForm failed:', error)
      toast.error(error instanceof Error ? error.message : 'Could not create the form')
    } finally {
      setCreating(false)
    }
  }

  if (selected) {
    const publicLink = visitorLink(selected.slug)
    const labelMap = new Map(fields.map((f) => [f.name, f.label]))

    return (
      <div className="flex flex-col gap-4">
        {/* Builder Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <Button type="button" variant="ghost" size="sm" onClick={closeBuilder} className="px-2">
              <ArrowLeft className="mr-1 size-4" /> Forms
            </Button>
            <div className="h-5 w-px bg-border" />
            <Input
              aria-label="Form name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-8 w-48 sm:w-64 font-semibold"
            />
            <StatusBadge status={selected.status} />
            <button
              type="button"
              onClick={() => {
                setViewMode('builder')
                setBuilderTab('settings')
              }}
              title="Click to customize public URL slug in Settings"
              className="hidden sm:inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-2 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              /f/{selected.slug}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-muted p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('builder')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  viewMode === 'builder' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Builder
              </button>
              <button
                type="button"
                onClick={() => setViewMode('submissions')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  viewMode === 'submissions' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Submissions ({submissionsTotal || submissions.length})
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (selected.status !== 'Live') {
                  toast.info('Publish this form first so visitors can open the public link.')
                  return
                }
                window.open(publicLink, '_blank', 'noopener,noreferrer')
              }}
            >
              <ExternalLink className="mr-1 size-3.5" /> Preview on site
            </Button>

            {selected.status === 'Live' ? (
              <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => void saveChanges('Paused')}>
                Pause
              </Button>
            ) : (
              <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => void saveChanges('Live')}>
                Publish
              </Button>
            )}

            <Button type="button" size="sm" disabled={saving} onClick={() => void saveChanges()}>
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </div>

        {viewMode === 'builder' ? (
          <div className="grid grid-cols-1 gap-4 lg:h-[calc(100vh-12.5rem)] lg:min-h-[600px] lg:grid-cols-[440px_1fr]">
            {/* Left Settings Panel */}
            <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
              <div className="grid grid-cols-4 border-b border-border bg-muted/40 p-1">
                {builderTabs.map((tab) => {
                  const Icon = tab.icon
                  const active = builderTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setBuilderTab(tab.id)}
                      className={cn(
                        'flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors',
                        active ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Icon className="size-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  )
                })}
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                {builderTab === 'fields' && (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Form Fields
                      </span>
                      <span className="text-[11px] text-muted-foreground">Drag or click a field to edit</span>
                    </div>

                    {/* System Name & Email */}
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
                        <div className="flex items-center gap-2">
                          <Lock className="size-3.5 text-muted-foreground" />
                          <span className="font-medium">Email</span>
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            email
                          </span>
                        </div>
                        <span className="text-[11px] text-muted-foreground">Always required</span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
                        <span className="font-medium">Name</span>
                        <div className="flex items-center gap-3">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={design.showName}
                              onChange={(e) => patchDesign({ showName: e.target.checked })}
                              className="size-3.5 accent-[var(--primary)]"
                            />
                            Show
                          </label>
                          <label className={cn('flex items-center gap-1.5 cursor-pointer', !design.showName && 'opacity-40')}>
                            <input
                              type="checkbox"
                              disabled={!design.showName}
                              checked={design.nameRequired}
                              onChange={(e) => patchDesign({ nameRequired: e.target.checked })}
                              className="size-3.5 accent-[var(--primary)]"
                            />
                            Required
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Custom Fields */}
                    <div className="flex flex-col gap-2">
                      {fields.map((field, idx) => {
                        const isOpen = expandedField === field.name
                        return (
                          <div
                            key={field.name}
                            draggable
                            onDragStart={() => setDraggedIdx(idx)}
                            onDragOver={(e) => {
                              e.preventDefault()
                              setDragOverIdx(idx)
                            }}
                            onDragLeave={() => {
                              if (dragOverIdx === idx) setDragOverIdx(null)
                            }}
                            onDrop={(e) => {
                              e.preventDefault()
                              if (draggedIdx !== null && draggedIdx !== idx) {
                                moveField(draggedIdx, idx)
                              }
                              setDraggedIdx(null)
                              setDragOverIdx(null)
                            }}
                            onDragEnd={() => {
                              setDraggedIdx(null)
                              setDragOverIdx(null)
                            }}
                            className={cn(
                              'rounded-lg border border-border bg-background transition-colors',
                              draggedIdx === idx && 'opacity-40 border-dashed border-primary',
                              dragOverIdx === idx && draggedIdx !== idx && 'border-primary ring-1 ring-primary',
                            )}
                          >
                            <div className="flex items-center gap-2 px-2.5 py-2">
                              <span className="cursor-grab text-muted-foreground hover:text-foreground">
                                <GripVertical className="size-4" />
                              </span>
                              <button
                                type="button"
                                onClick={() => setExpandedField(isOpen ? null : field.name)}
                                className="flex flex-1 items-center gap-2 text-left min-w-0"
                              >
                                <span className="truncate text-xs font-medium">{field.label}</span>
                                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                  {field.type}
                                </span>
                                {field.required && (
                                  <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-[10px] font-medium text-destructive">
                                    Required
                                  </span>
                                )}
                                <ChevronDown className={cn('ml-auto size-3.5 text-muted-foreground transition-transform', isOpen && 'rotate-180')} />
                              </button>
                              <div className="flex items-center">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  disabled={idx === 0}
                                  aria-label="Move up"
                                  onClick={() => moveField(idx, idx - 1)}
                                >
                                  <ArrowUp className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  disabled={idx === fields.length - 1}
                                  aria-label="Move down"
                                  onClick={() => moveField(idx, idx + 1)}
                                >
                                  <ArrowDown className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Remove ${field.label}`}
                                  onClick={() => setFields((cur) => cur.filter((_, i) => i !== idx))}
                                >
                                  <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                                </Button>
                              </div>
                            </div>

                            {isOpen && (
                              <div className="flex flex-col gap-3 border-t border-border bg-muted/20 p-3 text-xs">
                                <div className="grid grid-cols-2 gap-2">
                                  <div className="flex flex-col gap-1">
                                    <Label className="text-[11px]">Label</Label>
                                    <Input
                                      value={field.label}
                                      onChange={(e) => updateFieldAt(idx, { label: e.target.value })}
                                      className="h-8 text-xs"
                                    />
                                  </div>
                                  <div className="flex flex-col gap-1">
                                    <Label className="text-[11px]">Field type</Label>
                                    <select
                                      value={field.type}
                                      onChange={(e) => {
                                        const nextType = e.target.value as FormField['type']
                                        const needsOpts = nextType === 'select' || nextType === 'radio'
                                        updateFieldAt(idx, {
                                          type: nextType,
                                          options: needsOpts
                                            ? field.options?.length
                                              ? field.options
                                              : ['Option 1', 'Option 2']
                                            : undefined,
                                        })
                                      }}
                                      className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                                    >
                                      {FIELD_TYPES.map((t) => (
                                        <option key={t.value} value={t.value}>
                                          {t.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <div className="flex flex-col gap-1">
                                    <Label className="text-[11px]">Attribute key</Label>
                                    <Input
                                      value={field.name}
                                      onChange={(e) => {
                                        const cleaned = e.target.value.replace(/[^A-Za-z0-9_]/g, '')
                                        if (cleaned) {
                                          updateFieldAt(idx, { name: cleaned })
                                          setExpandedField(cleaned)
                                        }
                                      }}
                                      className="h-8 font-mono text-xs"
                                    />
                                  </div>
                                  <div className="flex flex-col gap-1">
                                    <Label className="text-[11px]">Placeholder</Label>
                                    <Input
                                      value={field.placeholder ?? ''}
                                      onChange={(e) => updateFieldAt(idx, { placeholder: e.target.value })}
                                      placeholder="Optional hint..."
                                      className="h-8 text-xs"
                                    />
                                  </div>
                                </div>

                                <div className="flex flex-col gap-1">
                                  <Label className="text-[11px]">Help text</Label>
                                  <Input
                                    value={field.helpText ?? ''}
                                    onChange={(e) => updateFieldAt(idx, { helpText: e.target.value })}
                                    placeholder="Shown beneath field"
                                    className="h-8 text-xs"
                                  />
                                </div>

                                {(field.type === 'select' || field.type === 'radio') && (
                                  <div className="flex flex-col gap-1">
                                    <Label className="text-[11px]">Options (one per line)</Label>
                                    <Textarea
                                      rows={3}
                                      value={(field.options ?? []).join('\n')}
                                      onChange={(e) =>
                                        updateFieldAt(idx, { options: e.target.value.split('\n') })
                                      }
                                      placeholder={'Starter\nPro\nEnterprise'}
                                      className="text-xs"
                                    />
                                  </div>
                                )}

                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={field.required}
                                    onChange={(e) => updateFieldAt(idx, { required: e.target.checked })}
                                    className="size-3.5 accent-[var(--primary)]"
                                  />
                                  <span>Required field</span>
                                </label>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>

                    {/* Add Field Box */}
                    <form onSubmit={addField} className="flex flex-col gap-2.5 rounded-lg border border-dashed border-border bg-muted/20 p-3">
                      <p className="text-xs font-medium">Add custom field</p>
                      <div className="flex gap-2">
                        <Input
                          aria-label="New field label"
                          placeholder="e.g. Company, Plan, Phone"
                          value={newFieldLabel}
                          onChange={(e) => setNewFieldLabel(e.target.value)}
                          className="h-8 flex-1 text-xs"
                        />
                        <select
                          aria-label="New field type"
                          value={newFieldType}
                          onChange={(e) => setNewFieldType(e.target.value as FormField['type'])}
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                        >
                          {FIELD_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newFieldRequired}
                            onChange={(e) => setNewFieldRequired(e.target.checked)}
                            className="size-3.5 accent-[var(--primary)]"
                          />
                          Required
                        </label>
                        <Button type="submit" size="sm" variant="outline" disabled={!newFieldLabel.trim()} className="h-7 text-xs">
                          <Plus className="mr-1 size-3.5" /> Add field
                        </Button>
                      </div>
                    </form>
                  </div>
                )}

                {builderTab === 'design' && (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="f-title" className="text-xs">Headline</Label>
                      <Input id="f-title" value={title} onChange={(e) => setTitle(e.target.value)} className="h-9 text-sm" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="f-desc" className="text-xs">Description</Label>
                      <Textarea id="f-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="text-sm" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="f-btn-text" className="text-xs">Submit button label</Label>
                      <Input
                        id="f-btn-text"
                        value={design.buttonText}
                        onChange={(e) => patchDesign({ buttonText: e.target.value })}
                        className="h-9 text-sm"
                      />
                    </div>

                    <div className="flex flex-col gap-2 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium">Colors</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-muted-foreground"
                          onClick={() =>
                            patchDesign({
                              buttonColor: DEFAULT_FORM_DESIGN.buttonColor,
                              textColor: DEFAULT_FORM_DESIGN.textColor,
                              backgroundColor: DEFAULT_FORM_DESIGN.backgroundColor,
                            })
                          }
                        >
                          <RotateCcw className="mr-1 size-3" /> Reset brand
                        </Button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <label className="flex flex-col gap-1 rounded-lg border border-border p-2 text-[11px]">
                          <span className="text-muted-foreground">Button</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={design.buttonColor}
                              onChange={(e) => patchDesign({ buttonColor: e.target.value })}
                              className="h-6 w-8 cursor-pointer rounded border border-border bg-transparent p-0"
                            />
                            <span className="font-mono text-[10px]">{design.buttonColor}</span>
                          </div>
                        </label>
                        <label className="flex flex-col gap-1 rounded-lg border border-border p-2 text-[11px]">
                          <span className="text-muted-foreground">Text</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={design.textColor}
                              onChange={(e) => patchDesign({ textColor: e.target.value })}
                              className="h-6 w-8 cursor-pointer rounded border border-border bg-transparent p-0"
                            />
                            <span className="font-mono text-[10px]">{design.textColor}</span>
                          </div>
                        </label>
                        <label className="flex flex-col gap-1 rounded-lg border border-border p-2 text-[11px]">
                          <span className="text-muted-foreground">Surface</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={design.backgroundColor}
                              onChange={(e) => patchDesign({ backgroundColor: e.target.value })}
                              className="h-6 w-8 cursor-pointer rounded border border-border bg-transparent p-0"
                            />
                            <span className="font-mono text-[10px]">{design.backgroundColor}</span>
                          </div>
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1.5">
                        <Label className="text-xs">Corner radius</Label>
                        <select
                          value={design.radius}
                          onChange={(e) => patchDesign({ radius: e.target.value as FormDesign['radius'] })}
                          className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                        >
                          <option value="none">Square (0px)</option>
                          <option value="sm">Subtle (4px)</option>
                          <option value="md">Rounded (8px)</option>
                          <option value="lg">Pill card (14px)</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label className="text-xs">Layout</Label>
                        <select
                          value={design.layout}
                          onChange={(e) => patchDesign({ layout: e.target.value as FormDesign['layout'] })}
                          className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                        >
                          <option value="stacked">Stacked (vertical)</option>
                          <option value="inline">Inline (footer / bar)</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 border-t border-border pt-3">
                      <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={design.showConsent}
                          onChange={(e) => patchDesign({ showConsent: e.target.checked })}
                          className="size-3.5 accent-[var(--primary)]"
                        />
                        Show marketing consent checkbox
                      </label>
                      {design.showConsent && (
                        <Textarea
                          rows={2}
                          value={design.consentText}
                          onChange={(e) => patchDesign({ consentText: e.target.value })}
                          className="text-xs"
                        />
                      )}
                    </div>
                  </div>
                )}

                {builderTab === 'settings' && (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="f-slug" className="text-xs">Public URL slug</Label>
                        <button
                          type="button"
                          onClick={() => {
                            const generated = slugifyText(name)
                            if (generated) setSlug(generated)
                          }}
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          Match form name
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="flex flex-1 items-center overflow-hidden rounded-lg border border-input bg-background focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
                          <span className="border-r border-border bg-muted/60 px-2.5 py-2 font-mono text-xs text-muted-foreground select-none">
                            /f/
                          </span>
                          <input
                            id="f-slug"
                            value={slug}
                            onChange={(e) => setSlug(sanitizeSlugDraft(e.target.value))}
                            placeholder="summer-vip-waitlist"
                            className="h-9 w-full bg-transparent px-2.5 font-mono text-xs text-foreground focus:outline-none"
                          />
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          title="Copy public link"
                          onClick={() => {
                            void copyToClipboard(
                              visitorLink(slug.replace(/^-+|-+$/g, '') || selected.slug),
                            ).then((ok) =>
                              ok
                                ? toast.success('Public link copied')
                                : toast.error('Could not copy to clipboard'),
                            )
                          }}
                        >
                          <Copy className="size-3.5" />
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Unique across ZozoMarket. All signups on this URL are stored strictly in your workspace.
                      </p>
                      {selected.status === 'Live' && slug.replace(/^-+|-+$/g, '') !== selected.slug && (
                        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                          Changing a live form&apos;s slug updates its <span className="font-mono">/f/...</span> URL and embed snippet. Remember to update any code already pasted on your website after saving.
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label className="text-xs">Form type</Label>
                      <NativeSelect
                        label="Form type"
                        value={formKind}
                        onChange={(value) => setFormKind(value as 'Signup Forms' | 'Embedded Forms' | 'Popup Forms')}
                        options={[...formTypes]}
                      />
                    </div>

                    {formKind === 'Popup Forms' && (
                      <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3">
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">Delay (seconds)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={120}
                            value={design.popupDelaySeconds}
                            onChange={(e) => patchDesign({ popupDelaySeconds: Math.max(0, Number(e.target.value) || 0) })}
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">Frequency</Label>
                          <select
                            value={design.popupFrequency}
                            onChange={(e) => patchDesign({ popupFrequency: e.target.value as FormDesign['popupFrequency'] })}
                            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                          >
                            <option value="once">Once per visitor</option>
                            <option value="session">Once per session</option>
                            <option value="always">Every page view</option>
                          </select>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="f-success" className="text-xs">Success message</Label>
                      <Input
                        id="f-success"
                        value={successMessage}
                        onChange={(e) => setSuccessMessage(e.target.value)}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="f-redirect" className="text-xs">Redirect URL after submit (optional)</Label>
                      <Input
                        id="f-redirect"
                        type="url"
                        value={redirectUrl}
                        onChange={(e) => setRedirectUrl(e.target.value)}
                        placeholder="https://yoursite.com/thank-you"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="f-tags" className="text-xs">Tags applied to contacts (comma separated)</Label>
                      <Input
                        id="f-tags"
                        value={tags}
                        onChange={(e) => setTags(e.target.value)}
                        placeholder="newsletter, wordpress"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={doubleOptIn}
                        onChange={(e) => setDoubleOptIn(e.target.checked)}
                        className="size-4 accent-[var(--primary)]"
                      />
                      Require email confirmation (Double opt-in)
                    </label>

                    <div className="flex flex-col gap-1.5 border-t border-border pt-3">
                      <Label htmlFor="f-domains" className="text-xs">Allowed website domains (optional)</Label>
                      <Textarea
                        id="f-domains"
                        rows={3}
                        value={allowedDomainsText}
                        onChange={(e) => setAllowedDomainsText(e.target.value)}
                        placeholder={'Leave empty to allow any website.\nExample:\nmyblog.com\nshop.myblog.com'}
                        className="font-mono text-xs"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        When set, submissions from other domains are rejected (403). Subdomains match automatically.
                      </p>
                    </div>

                    <div className="border-t border-border pt-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setToDelete(selected)}
                      >
                        <Trash2 className="mr-1 size-3.5" /> Delete form
                      </Button>
                    </div>
                  </div>
                )}

                {builderTab === 'embed' && (
                  <EmbedOptions
                    form={selected}
                    slug={slug}
                    fields={fields}
                    design={design}
                    title={title}
                    kind={formKind}
                    publishing={saving}
                    onPublish={() => void saveChanges('Live')}
                  />
                )}
              </div>
            </div>

            {/* Right Live Preview Pane */}
            <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-muted/30">
              <div className="flex items-center justify-between border-b border-border bg-card px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold">Live Renderer Preview</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                    Preview submits don&apos;t save contacts
                  </span>
                </div>
                <div className="inline-flex rounded-lg border border-border bg-muted p-0.5">
                  <button
                    type="button"
                    aria-label="Desktop preview"
                    onClick={() => setPreviewDevice('desktop')}
                    className={cn(
                      'rounded-md p-1.5 text-xs',
                      previewDevice === 'desktop' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground',
                    )}
                  >
                    <Laptop className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Mobile preview"
                    onClick={() => setPreviewDevice('mobile')}
                    className={cn(
                      'rounded-md p-1.5 text-xs',
                      previewDevice === 'mobile' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground',
                    )}
                  >
                    <Smartphone className="size-3.5" />
                  </button>
                </div>
              </div>

              <div
                className={cn(
                  'flex flex-1 items-center justify-center overflow-y-auto p-6 sm:p-10',
                  formKind === 'Popup Forms' && 'bg-slate-900/45',
                )}
              >
                <div
                  className={cn(
                    'flex w-full justify-center transition-all',
                    previewDevice === 'mobile' && 'max-w-[375px]',
                    formKind === 'Embedded Forms' && 'rounded-xl border-2 border-dashed border-border/80 bg-background/60 p-4',
                  )}
                >
                  <FormRenderer
                    mode="preview"
                    form={{
                      slug: selected.slug,
                      kind: formKind,
                      title,
                      description,
                      fields,
                      design,
                      successMessage,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Submissions View */
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold">Submissions for &ldquo;{selected.name}&rdquo;</h3>
                <p className="text-sm text-muted-foreground">
                  Responses collected from your website embeds and hosted form link.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={loadingSubmissions}
                  onClick={() => setSubmissionsEpoch((n) => n + 1)}
                >
                  <RefreshCw className={cn('mr-1 size-3.5', loadingSubmissions && 'animate-spin')} /> Refresh
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  disabled={submissions.length === 0}
                  onClick={() => void exportSubmissions()}
                >
                  <Download className="mr-1 size-3.5" /> Export CSV
                </Button>
              </div>
            </div>

            <TableWrap>
              <table className="w-full">
                <thead className="border-b border-border bg-muted/60">
                  <tr>
                    {['Submitted At', 'Name', 'Email', 'Form Responses', 'IP Address'].map((heading) => (
                      <th key={heading} scope="col" className={th}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {submissions.map((sub) => {
                    const customEntries = Object.entries(sub.data || {}).filter(([k]) => k !== 'website')
                    return (
                      <tr key={sub.id}>
                        <td className={`${td} whitespace-nowrap text-xs text-muted-foreground`}>
                          {new Date(sub.createdAt).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className={`${td} font-medium`}>{sub.name || '—'}</td>
                        <td className={td}>
                          <span className="font-mono text-xs">{sub.email}</span>
                        </td>
                        <td className={td}>
                          {customEntries.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {customEntries.map(([key, val]) => (
                                <span
                                  key={key}
                                  className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-xs"
                                >
                                  <span className="font-medium text-foreground">{labelMap.get(key) ?? key}:</span>
                                  <span className="text-muted-foreground">{String(val)}</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Standard signup</span>
                          )}
                        </td>
                        <td className={`${td} font-mono text-xs text-muted-foreground`}>
                          {sub.ipAddress || '—'}
                        </td>
                      </tr>
                    )
                  })}
                  {submissions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-sm text-muted-foreground">
                        {loadingSubmissions ? (
                          <span>Loading submissions...</span>
                        ) : (
                          <div className="flex flex-col items-center gap-2">
                            <FileText className="size-8 text-muted-foreground/50" />
                            <p className="font-medium">No submissions recorded yet.</p>
                            <p className="text-xs">
                              Open <span className="font-mono text-foreground">{publicLink}</span> or embed the snippet on your website.
                            </p>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableWrap>
            <ShowMoreButton
              shown={submissions.length}
              total={submissionsTotal}
              loading={loadingMoreSubmissions}
              onClick={() => void loadMoreSubmissions()}
            />
          </div>
        )}

        <ConfirmDialog
          open={!!toDelete}
          onOpenChange={(open) => {
            if (!open) setToDelete(null)
          }}
          title={`Delete ${toDelete?.name ?? 'form'}?`}
          description="The form stops collecting signups. Contacts already stored stay in Contacts."
          onConfirm={() => {
            void removeForm()
          }}
        />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Forms & Landing Pages"
        description="Build embeddable signup forms for WordPress and any website. Signups save directly to Contacts."
        actions={
          <Button id="create-form-btn" type="button" disabled={creating} onClick={openCreateDialog}>
            <Plus /> Create Form
          </Button>
        }
      />

      <FilterBar>
        <Segmented label="Type" value={kindFilter} onChange={setKindFilter} options={kindFilters} />
        <NativeSelect label="Status" value={statusFilter} onChange={setStatusFilter} options={['All statuses', 'Live', 'Draft', 'Paused']} />
        <SearchInput value={q} onChange={setQ} placeholder="Search forms" className="sm:ml-auto" />
      </FilterBar>

      {loading ? (
        <TableSkeleton columns={7} rows={5} />
      ) : (
        <TableWrap>
          <table className="w-full">
            <thead className="border-b border-border bg-muted/60">
              <tr>
                <th scope="col" className={th}>Name</th>
                <th scope="col" className={th}>Type</th>
                <th scope="col" className={th}>Status</th>
                <th scope="col" className={thRight}>Views</th>
                <th scope="col" className={thRight}>Signups</th>
                <th scope="col" className={thRight}>Conversion</th>
                <th scope="col" className={thRight}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredList.map((item) => {
                const link = visitorLink(item.slug)
                return (
                  <tr key={item.id} className="transition-colors hover:bg-muted/40">
                    <td className={`${td} font-medium`}>
                      <div>{item.name}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">/f/{item.slug}</div>
                    </td>
                    <td className={`${td} text-muted-foreground`}>{item.kind === 'Landing Pages' ? 'Signup Forms' : item.kind}</td>
                    <td className={td}>
                      <StatusBadge status={item.status} />
                    </td>
                    <td className={tdRight}>{item.views.toLocaleString()}</td>
                    <td className={tdRight}>{item.subs.toLocaleString()}</td>
                    <td className={tdRight}>
                      {item.conversionRate === null ? '—' : `${item.conversionRate}%`}
                    </td>
                    <td className={tdRight}>
                      <div className="inline-flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            void copyToClipboard(link).then((ok) =>
                              ok
                                ? toast.success('Public link copied')
                                : toast.error('Could not copy to clipboard'),
                            )
                          }}
                        >
                          <Copy className="mr-1 size-3" /> Copy link
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openForm(item)}>
                          Manage
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setToDelete(item)}>
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {filteredList.length === 0 && (
            <EmptyState
              icon={FileText}
              title={`No ${kindFilter.toLowerCase()} yet`}
              description="Create a form to embed on WordPress, Webflow, or share as a hosted signup page."
            />
          )}
        </TableWrap>
      )}
      <ShowMoreButton shown={filteredList.length} total={total} loading={loadingMore} onClick={() => void loadMore()} />

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={(e) => void createNewForm(e)} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Create a Form or Landing Page</DialogTitle>
              <DialogDescription>
                Give your form a clear name to generate its dedicated hosted link and website embed snippet.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="create-form-name" className="text-xs font-medium">
                  Form name
                </Label>
                <Input
                  id="create-form-name"
                  autoFocus
                  placeholder="e.g. Weekly Newsletter or VIP Launch Waitlist"
                  value={createName}
                  onChange={(e) => {
                    const next = e.target.value
                    setCreateName(next)
                    if (!createSlugTouched) {
                      setCreateCustomSlug(slugifyText(next))
                    }
                  }}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label className="text-xs font-medium">Form type</Label>
                <NativeSelect
                  label="Form type"
                  value={createKind}
                  onChange={(value) => setCreateKind(value as 'Signup Forms' | 'Embedded Forms' | 'Popup Forms')}
                  options={[...formTypes]}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="create-form-slug" className="text-xs font-medium">
                    Public URL slug {createSlugTouched ? '(custom)' : '(auto-generated)'}
                  </Label>
                  {createSlugTouched && (
                    <button
                      type="button"
                      onClick={() => {
                        setCreateSlugTouched(false)
                        setCreateCustomSlug(slugifyText(createName))
                      }}
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      Reset to auto
                    </button>
                  )}
                </div>
                <div className="flex items-center overflow-hidden rounded-lg border border-input bg-background focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
                  <span className="border-r border-border bg-muted/60 px-2.5 py-2 font-mono text-xs text-muted-foreground select-none">
                    /f/
                  </span>
                  <input
                    id="create-form-slug"
                    value={createSlugTouched ? createCustomSlug : slugifyText(createName)}
                    onChange={(e) => {
                      setCreateSlugTouched(true)
                      setCreateCustomSlug(sanitizeSlugDraft(e.target.value))
                    }}
                    placeholder="weekly-newsletter"
                    className="h-9 w-full bg-transparent px-2.5 font-mono text-xs text-foreground focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {createSlugTouched
                    ? 'Exact custom slug requested. Must not already be in use.'
                    : 'If another workspace already uses this URL, ZozoMarket automatically adds a short unique suffix.'}
                </p>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)} disabled={creating}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating || !createName.trim()}>
                {creating ? 'Creating…' : 'Create & Open Builder'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(open) => {
          if (!open) setToDelete(null)
        }}
        title={`Delete ${toDelete?.name ?? 'form'}?`}
        description="The form stops collecting signups. Contacts already stored stay in Contacts."
        onConfirm={() => {
          void removeForm()
        }}
      />
    </div>
  )
}

export default function FormsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading forms…</div>}>
      <FormsPageContent />
    </Suspense>
  )
}
