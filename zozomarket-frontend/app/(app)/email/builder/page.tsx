'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Columns2,
  FileText,
  Heading,
  Image as ImageIcon,
  LayoutTemplate,
  Megaphone,
  Minus,
  Monitor,
  MousePointerClick,
  MoveVertical,
  Palette,
  Pilcrow,
  Redo2,
  Share2,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { NativeSelect, Segmented } from '@/components/app/shared'
import { BlockInspector } from '@/components/email-builder/block-inspector'
import { BlockView } from '@/components/email-builder/block-view'
import { ImportTemplateModal } from '@/components/email-builder/import-template-modal'
import { MergeTagButton } from '@/components/app/merge-tag-button'
import {
  api,
  type CampaignStatus,
  type Contact,
  type EmailBlock,
  type LeadForm,
  type MediaAsset,
  type TemplateGlobalStyle,
} from '@/lib/api'
import {
  addChildToColumn,
  applyMergeTags,
  applySampleTags,
  blankDesign,
  cloneBlockWithFreshIds,
  contactVariables,
  defaultGlobalStyle,
  duplicateBlockInTree,
  ensureFooter,
  findBlockLocation,
  footerText,
  makeBlock,
  preserveSavedDesign,
  removeBlockFromTree,
  resizeColumnLayout,
  SECTION_LAYOUTS,
  shiftChildInColumn,
  starterLayouts,
  updateBlockInTree,
  type Brand,
} from '@/lib/email-design'
import { cn } from '@/lib/utils'

type BlockType = EmailBlock['type']
type LeftTab = 'blocks' | 'layouts' | 'style' | 'media'

const FONT_OPTIONS = [
  'Inter',
  'Arial,Helvetica,sans-serif',
  'Georgia,serif',
  'Verdana,sans-serif',
  'Tahoma,sans-serif',
]

const palette: { type: BlockType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { type: 'heading', label: 'Heading', icon: Heading },
  { type: 'paragraph', label: 'Paragraph', icon: Pilcrow },
  { type: 'image', label: 'Image', icon: ImageIcon },
  { type: 'button', label: 'Button', icon: MousePointerClick },
  { type: 'divider', label: 'Divider', icon: Minus },
  { type: 'spacer', label: 'Spacer', icon: MoveVertical },
  { type: 'columns', label: 'Columns', icon: Columns2 },
  { type: 'social', label: 'Social icons', icon: Share2 },
  { type: 'product', label: 'Product card', icon: ShoppingBag },
  { type: 'banner', label: 'Promo banner', icon: Megaphone },
  { type: 'footer', label: 'Footer & Unsub', icon: FileText },
]

let pendingCreate: Promise<string> | null = null

function createBlank() {
  if (!pendingCreate) {
    pendingCreate = api.workspace
      .get()
      .then((workspace) =>
        api.campaigns
          .create({
            name: 'Untitled campaign',
            subject: '',
            preheader: '',
            fromName: workspace.fromName || workspace.name,
            fromEmail: workspace.fromEmail,
            replyTo: workspace.replyTo,
            design: blankDesign(workspace),
            globalStyle: defaultGlobalStyle(workspace),
          })
          .then((created) => created.id),
      )
      .catch((err) => {
        pendingCreate = null
        throw err
      })
  }
  return pendingCreate
}

function storedImage(asset: MediaAsset) {
  return asset.type === 'Image' && (asset.src.includes('/media/') || asset.src.startsWith('http'))
}

function EmailBuilder() {
  const router = useRouter()
  const params = useSearchParams()
  const campaignId = params.get('campaign')
  const templateParam = params.get('template')

  const [brand, setBrand] = useState<Partial<Brand>>({})
  const [name, setName] = useState('Untitled campaign')
  const [subject, setSubject] = useState('')
  const [preheader, setPreheader] = useState('')
  const [fromName, setFromName] = useState('')
  const [fromEmail, setFromEmail] = useState('')
  const [replyTo, setReplyTo] = useState('')
  const [status, setStatus] = useState<CampaignStatus>('Draft')
  const [history, setHistory] = useState<EmailBlock[][]>([[]])
  const [index, setIndex] = useState(0)
  const [globalStyle, setGlobalStyle] = useState<TemplateGlobalStyle>(() => defaultGlobalStyle())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [leftTab, setLeftTab] = useState<LeftTab>('blocks')
  const [device, setDevice] = useState<'Desktop' | 'Mobile'>('Desktop')
  const [dialog, setDialog] = useState<null | 'test' | 'schedule' | 'template' | 'preview' | 'import'>(null)
  const [library, setLibrary] = useState<MediaAsset[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [previewContact, setPreviewContact] = useState('')
  const [previewHtml, setPreviewHtml] = useState('')
  const [templateName, setTemplateName] = useState('')
  const [templateCategory, setTemplateCategory] = useState('Newsletter')
  const [audienceMode, setAudienceMode] = useState<'all' | 'tags' | 'form'>('all')
  const [tagOptions, setTagOptions] = useState<{ name: string; count: number }[]>([])
  const [forms, setForms] = useState<LeadForm[]>([])
  const [pickedTags, setPickedTags] = useState<string[]>([])
  const [pickedForm, setPickedForm] = useState('')
  const [recipientCount, setRecipientCount] = useState<number | null>(null)
  const [ready, setReady] = useState(false)
  const [sourceTemplateId, setSourceTemplateId] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [mode, setMode] = useState<'visual' | 'code'>('visual')
  const [htmlSource, setHtmlSource] = useState('')
  const [customHtml, setCustomHtml] = useState(false)
  const [showSampleTags, setShowSampleTags] = useState(true)

  const blockHtmlRef = useRef('')
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const codeTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const subjectRef = useRef<HTMLInputElement | null>(null)
  const htmlSourceRef = useRef('')
  const htmlIsSourceRef = useRef(false)
  const renderTokenRef = useRef(0)

  const blocks = history[index] ?? []
  const selectedLoc = findBlockLocation(blocks, selectedId)
  const selected = selectedLoc?.block ?? null
  const readOnly = status === 'Sending' || status === 'Sent' || status === 'Failed'

  const idRef = useRef(campaignId)
  const templateRef = useRef(templateParam)
  const readyRef = useRef(false)
  idRef.current = campaignId
  templateRef.current = templateParam
  readyRef.current = ready

  useEffect(() => {
    if (campaignId) pendingCreate = null
  }, [campaignId])

  useEffect(() => {
    api.media.list().then((rows) => setLibrary(rows.filter(storedImage))).catch(() => setLibrary([]))
    api.contacts.list().then(setContacts).catch(() => setContacts([]))
  }, [])

  useEffect(() => {
    let active = true
    setReady(false)
    const apply = (
      designIn: EmailBlock[],
      savedHtml: string,
      savedStyle: Partial<TemplateGlobalStyle> | undefined,
      workspace: Partial<Brand>,
      fields: {
        name: string
        subject: string
        preheader: string
        fromName?: string | null
        fromEmail?: string | null
        replyTo?: string | null
        status?: CampaignStatus
        audienceTags?: string[]
      },
    ) => {
      setBrand(workspace)
      setName(fields.name)
      setSubject(fields.subject)
      setPreheader(fields.preheader)
      setFromName(fields.fromName || workspace.fromName || workspace.name || '')
      setFromEmail(fields.fromEmail || workspace.fromEmail || '')
      setReplyTo(fields.replyTo || workspace.replyTo || '')
      setStatus(fields.status || 'Draft')
      setPickedTags(fields.audienceTags || [])
      setAudienceMode(fields.audienceTags?.length ? 'tags' : 'all')
      setGlobalStyle({ ...defaultGlobalStyle(workspace), ...(savedStyle || {}) })
      const hasBlocks = designIn.length > 0
      const design = preserveSavedDesign(hasBlocks ? designIn : blankDesign(workspace), workspace)
      setHistory([design])
      setIndex(0)
      setSelectedId(design.find((block) => block.type === 'paragraph')?.id ?? design[0]?.id ?? null)
      const pasted = !hasBlocks && savedHtml.trim().length > 0
      htmlSourceRef.current = savedHtml
      htmlIsSourceRef.current = pasted
      renderTokenRef.current += 1
      setHtmlSource(savedHtml)
      setCustomHtml(pasted)
      setMode(pasted ? 'code' : 'visual')
      setReady(true)
    }

    if (templateParam) {
      Promise.all([api.templates.get(templateParam), api.workspace.get()])
        .then(([detail, workspace]) => {
          if (!active) return
          setSourceTemplateId(null)
          apply(detail.design || [], detail.html || '', detail.globalStyle, workspace, {
            name: detail.name,
            subject: detail.subject || '',
            preheader: detail.preheader || '',
          })
        })
        .catch((err: Error) => {
          if (active) toast.error(err.message)
        })
      return () => {
        active = false
      }
    }

    const load = campaignId
      ? Promise.all([api.campaigns.get(campaignId), api.workspace.get()])
      : createBlank().then((id) => {
          router.replace(`/email/builder?campaign=${id}`)
          return null
        })
    load
      .then((loaded) => {
        if (!active || !loaded) return
        const [draft, workspace] = loaded
        setSourceTemplateId(draft.templateId)
        apply(draft.design, draft.html || '', draft.globalStyle, workspace, {
          name: draft.name,
          subject: draft.subject,
          preheader: draft.preheader,
          fromName: draft.fromName,
          fromEmail: draft.fromEmail,
          replyTo: draft.replyTo,
          status: draft.status,
          audienceTags: draft.audienceTags || [],
        })
      })
      .catch((err: Error) => {
        if (active) toast.error(err.message)
      })
    return () => {
      active = false
    }
  }, [campaignId, templateParam, router])

  const snapshot = () => ({
    name,
    subject,
    preheader,
    fromName,
    fromEmail: fromEmail || null,
    replyTo: replyTo || null,
    globalStyle,
    ...(htmlIsSourceRef.current
      ? { html: htmlSourceRef.current, design: [] as EmailBlock[] }
      : { design: blocks }),
  })
  const snapshotRef = useRef(snapshot())
  snapshotRef.current = snapshot()

  const templatePayload = () => {
    const snap = snapshotRef.current
    return {
      name: snap.name,
      subject: snap.subject,
      preheader: snap.preheader,
      globalStyle: snap.globalStyle,
      ...(htmlIsSourceRef.current
        ? { html: htmlSourceRef.current, design: [] as EmailBlock[] }
        : { design: snap.design ?? blocks }),
    }
  }

  const persist = async () => {
    if (readOnly || !readyRef.current) return
    const editing = templateRef.current
    const id = idRef.current
    if (!editing && !id) return
    setSaveState('saving')
    try {
      if (editing) {
        await api.templates.update(editing, templatePayload())
      } else {
        const saved = await api.campaigns.update(id!, snapshotRef.current)
        setStatus(saved.status)
      }
      setSaveState('saved')
    } catch (err) {
      setSaveState('error')
      throw err
    }
  }

  useEffect(() => {
    if (!ready || readOnly || (!campaignId && !templateParam)) return
    const timer = window.setTimeout(() => {
      persist().catch((err: Error) => toast.error(err.message))
    }, 700)
    return () => window.clearTimeout(timer)
  }, [
    ready,
    readOnly,
    campaignId,
    templateParam,
    name,
    subject,
    preheader,
    fromName,
    fromEmail,
    replyTo,
    blocks,
    globalStyle,
    mode,
    htmlSource,
    customHtml,
  ])

  const openCode = async () => {
    if (mode === 'code') return
    if (htmlIsSourceRef.current && htmlSourceRef.current.trim()) {
      setMode('code')
      return
    }
    const token = ++renderTokenRef.current
    try {
      const rendered = await api.templates.render({
        design: blocks,
        preheader,
        globalStyle,
        substituteTags: false,
      })
      if (token !== renderTokenRef.current || htmlIsSourceRef.current) return
      blockHtmlRef.current = rendered.html
      htmlSourceRef.current = rendered.html
      setHtmlSource(rendered.html)
      setCustomHtml(false)
      setMode('code')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open the HTML')
    }
  }

  const editHtml = (value: string) => {
    htmlSourceRef.current = value
    const edited = value !== blockHtmlRef.current
    htmlIsSourceRef.current = edited
    renderTokenRef.current += 1
    setHtmlSource(value)
    setCustomHtml(edited)
  }

  const useBlocks = () => {
    htmlIsSourceRef.current = false
    renderTokenRef.current += 1
    setCustomHtml(false)
    setMode('visual')
  }

  const commit = (next: EmailBlock[]) => {
    if (readOnly) return
    setHistory((current) => [...current.slice(0, index + 1), next])
    setIndex((current) => current + 1)
  }

  const updateSelected = (patch: Partial<EmailBlock>) => {
    if (!selected) return
    commit(updateBlockInTree(blocks, selected.id, (block) => ({ ...block, ...patch })))
  }

  const paintSelected = (patch: Partial<EmailBlock>) => {
    if (!selected || readOnly) return
    setHistory((current) =>
      current.map((frame, frameIndex) =>
        frameIndex === index
          ? updateBlockInTree(frame, selected.id, (block) => ({ ...block, ...patch }))
          : frame,
      ),
    )
  }

  const add = (
    type: BlockType,
    at = selected && !selectedLoc?.parentId
      ? blocks.indexOf(selected) + 1
      : Math.max(blocks.length - 1, 0),
  ) => {
    if (type === 'footer' && blocks.some((block) => block.type === 'footer')) return
    const block = makeBlock(type, brand, type === 'footer' ? { text: footerText(brand) } : undefined)
    commit([...blocks.slice(0, at), block, ...blocks.slice(at)])
    setSelectedId(block.id)
  }

  const addColumnChild = (columnBlockId: string, colIndex: number, type: BlockType) => {
    const child = makeBlock(type, brand, { bg: '#f9fafb', padding: 8, align: 'left' })
    commit(addChildToColumn(blocks, columnBlockId, colIndex, child))
    setSelectedId(child.id)
  }

  const move = (id: string, to: number) => {
    const from = blocks.findIndex((block) => block.id === id)
    if (from < 0 || from === to) return
    const next = [...blocks]
    const [item] = next.splice(from, 1)
    next.splice(from < to ? to - 1 : to, 0, item)
    commit(next)
  }

  const onDrop = (event: React.DragEvent, indexAt: number) => {
    event.preventDefault()
    const payload = event.dataTransfer.getData('text/plain')
    if (payload.startsWith('move:')) move(payload.slice(5), indexAt)
    if (payload.startsWith('add:')) add(payload.slice(4) as BlockType, indexAt)
  }

  const del = () => {
    if (!selected || selected.type === 'footer') return
    commit(removeBlockFromTree(blocks, selected.id))
    setSelectedId(selectedLoc?.parentId ?? null)
  }

  const dup = () => {
    if (!selected || selected.type === 'footer') return
    const { next, createdId } = duplicateBlockInTree(blocks, selected.id)
    commit(next)
    if (createdId) setSelectedId(createdId)
  }

  const shift = (dir: -1 | 1) => {
    if (!selected) return
    if (selectedLoc?.parentId && selectedLoc.colIndex !== null) {
      commit(shiftChildInColumn(blocks, selectedLoc.parentId, selectedLoc.colIndex, selected.id, dir))
      return
    }
    const from = blocks.findIndex((b) => b.id === selected.id)
    move(selected.id, from + (dir > 0 ? 2 : -1))
  }

  const applyImportedDesign = (payload: {
    blocks: EmailBlock[]
    mode: 'replace' | 'append'
    subject?: string
    preheader?: string
    globalStyle?: Partial<TemplateGlobalStyle>
  }) => {
    htmlIsSourceRef.current = false
    setCustomHtml(false)
    setMode('visual')
    if (payload.mode === 'replace') {
      const next = ensureFooter(payload.blocks, brand)
      commit(next)
      setSelectedId(next[0]?.id ?? null)
      if (payload.subject && !subject.trim()) setSubject(payload.subject)
      if (payload.preheader && !preheader.trim()) setPreheader(payload.preheader)
      if (payload.globalStyle) {
        setGlobalStyle((cur) => ({ ...cur, ...payload.globalStyle }))
      }
    } else {
      const nonFooterIncoming = payload.blocks.filter((b) => b.type !== 'footer')
      const footerIdx = blocks.findIndex((b) => b.type === 'footer')
      const insertAt = footerIdx >= 0 ? footerIdx : blocks.length
      const next = [
        ...blocks.slice(0, insertAt),
        ...nonFooterIncoming,
        ...blocks.slice(insertAt),
      ]
      commit(next)
      if (nonFooterIncoming[0]) setSelectedId(nonFooterIncoming[0].id)
    }
  }

  const applyWorkspaceBrandDefaults = () => {
    const nextStyle: TemplateGlobalStyle = {
      ...globalStyle,
      fontFamily: brand.font || globalStyle.fontFamily,
      linkColor: brand.brandColor || globalStyle.linkColor,
    }
    setGlobalStyle(nextStyle)
    const brandColor = brand.brandColor || '#4f46e5'
    commit(
      blocks.map((block) => {
        if (block.type === 'logo') {
          return {
            ...block,
            color: brandColor,
            font: brand.font || block.font,
            image: brand.logoUrl || block.image,
          }
        }
        if (block.type === 'button') {
          return { ...block, bg: brandColor, borderColor: brandColor, font: brand.font || block.font }
        }
        if (block.type === 'banner' && block.bannerMeta) {
          return {
            ...block,
            bannerMeta: { ...block.bannerMeta, accentColor: brandColor },
          }
        }
        return { ...block, font: brand.font || block.font }
      }),
    )
    toast.success('Applied workspace brand color, font, and logo')
  }

  const insertAtCursor = (
    el: HTMLTextAreaElement | HTMLInputElement | null,
    value: string,
    currentText: string,
  ): string => {
    if (!el) return currentText + value
    const start = el.selectionStart ?? currentText.length
    const end = el.selectionEnd ?? currentText.length
    return currentText.slice(0, start) + value + currentText.slice(end)
  }

  const runTest = async (email: string) => {
    if (!subject.trim()) throw new Error('Add a subject before sending a test')
    await persist()
    const result = await api.campaigns.test(idRef.current!, [email])
    toast.success(`Test sent to ${result.affected} address`)
    setDialog(null)
  }

  const selectedAudienceTags =
    audienceMode === 'all'
      ? []
      : audienceMode === 'tags'
        ? pickedTags
        : forms.find((form) => form.id === pickedForm)?.tags ?? []

  useEffect(() => {
    if (dialog !== 'schedule') return
    api.contacts.tags().then(setTagOptions).catch(() => setTagOptions([]))
    api.forms.list().then(setForms).catch(() => setForms([]))
  }, [dialog])

  useEffect(() => {
    if (dialog !== 'schedule') return
    if (audienceMode !== 'all' && selectedAudienceTags.length === 0) {
      setRecipientCount(0)
      return
    }
    let active = true
    api.campaigns
      .estimate(selectedAudienceTags)
      .then((result) => {
        if (active) setRecipientCount(result.recipients)
      })
      .catch(() => {
        if (active) setRecipientCount(null)
      })
    return () => {
      active = false
    }
  }, [dialog, audienceMode, pickedTags, pickedForm, forms])

  const runSchedule = async (date: string, time: string) => {
    if (!subject.trim()) throw new Error('Add a subject before scheduling')
    if (audienceMode === 'tags' && pickedTags.length === 0) throw new Error('Choose at least one contact tag')
    const form = forms.find((item) => item.id === pickedForm)
    if (audienceMode === 'form' && !form) throw new Error('Choose a form or landing page')
    if (audienceMode === 'form' && selectedAudienceTags.length === 0) {
      throw new Error('This form has no tags yet. Add tags on the form so its subscribers can be selected.')
    }
    await persist()
    const audience =
      audienceMode === 'all'
        ? 'All subscribers'
        : audienceMode === 'form'
          ? form?.name || 'Form subscribers'
          : pickedTags.join(', ')
    await api.campaigns.update(idRef.current!, { audience, audienceTags: selectedAudienceTags })
    const scheduledAt = new Date(`${date}T${time}`).toISOString()
    const saved = await api.campaigns.schedule(idRef.current!, scheduledAt)
    setStatus(saved.status)
    toast.success(`Scheduled for ${recipientCount ?? 0} subscribers`)
    setDialog(null)
  }

  const saveTemplate = async () => {
    const fromCode = htmlIsSourceRef.current
    if (fromCode && !htmlSourceRef.current.trim()) throw new Error('Add HTML before saving this template')
    await persist()
    await api.templates.create({
      name: templateName.trim() || name,
      category: templateCategory,
      subject,
      preheader,
      globalStyle,
      ...(fromCode ? { html: htmlSourceRef.current, design: [] } : { design: blocks }),
    })
    toast.success('Template saved')
    setDialog(null)
  }

  const updateSourceTemplate = async () => {
    if (!sourceTemplateId) return
    const fromCode = htmlIsSourceRef.current
    if (fromCode && !htmlSourceRef.current.trim()) throw new Error('Add HTML before updating this template')
    await api.templates.update(sourceTemplateId, {
      subject,
      preheader,
      globalStyle,
      ...(fromCode ? { html: htmlSourceRef.current, design: [] } : { design: blocks }),
    })
    toast.success('Template updated')
  }

  const showPreview = async (contactId: string) => {
    setPreviewContact(contactId)
    const contact = contacts.find((item) => item.id === contactId)
    const variables = contactVariables(contact)
    if (mode === 'code' || htmlIsSourceRef.current) {
      setPreviewHtml(applyMergeTags(htmlSourceRef.current, variables))
      return
    }
    const rendered = await api.templates.render({
      design: blocks,
      preheader,
      globalStyle,
      variables,
    })
    setPreviewHtml(rendered.html)
  }

  return (
    <div className="-mx-4 -my-6 flex min-h-[calc(100dvh-4rem)] flex-col md:-mx-8 md:-my-8">
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-background px-4 py-3">
        <Button
          variant="ghost"
          onClick={() => {
            persist().finally(() =>
              router.push(templateParam ? '/email/templates' : '/email/campaigns'),
            )
          }}
        >
          <ArrowLeft />{' '}
          <span className="hidden sm:inline">
            {templateParam ? 'Back to Templates' : 'Back to Campaigns'}
          </span>
        </Button>
        <Input
          aria-label={templateParam ? 'Template name' : 'Campaign name'}
          value={name}
          disabled={readOnly}
          onChange={(event) => setName(event.target.value)}
          className="h-9 w-44 font-medium sm:w-56"
        />
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Check className="size-3.5 text-success" aria-hidden />
          {templateParam
            ? saveState === 'saving'
              ? 'Saving…'
              : saveState === 'error'
                ? 'Not saved'
                : 'Template'
            : readOnly
              ? status
              : saveState === 'saving'
                ? 'Saving…'
                : saveState === 'error'
                  ? 'Not saved'
                  : status}
        </span>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Undo"
            disabled={readOnly || mode === 'code' || customHtml || index === 0}
            onClick={() => setIndex((current) => current - 1)}
          >
            <Undo2 />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Redo"
            disabled={readOnly || mode === 'code' || customHtml || index === history.length - 1}
            onClick={() => setIndex((current) => current + 1)}
          >
            <Redo2 />
          </Button>
          <Segmented
            label="Editor"
            value={mode === 'visual' ? 'Visual' : 'Code'}
            onChange={(value) => {
              if (value === 'Code') void openCode()
              else {
                if (htmlIsSourceRef.current) setCustomHtml(true)
                setMode('visual')
              }
            }}
            options={['Visual', 'Code'] as const}
          />
          <div role="group" aria-label="Preview device" className="flex rounded-lg border border-border p-0.5">
            <Button
              variant={device === 'Desktop' ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label="Desktop preview"
              aria-pressed={device === 'Desktop'}
              onClick={() => setDevice('Desktop')}
            >
              <Monitor />
            </Button>
            <Button
              variant={device === 'Mobile' ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label="Mobile preview"
              aria-pressed={device === 'Mobile'}
              onClick={() => setDevice('Mobile')}
            >
              <Smartphone />
            </Button>
          </div>
          <button
            type="button"
            aria-pressed={showSampleTags}
            onClick={() => setShowSampleTags((v) => !v)}
            title={showSampleTags ? 'Showing sample tag values' : 'Showing raw merge tags'}
            className="flex h-8 items-center gap-1.5 rounded-md border border-input bg-background px-2 text-xs text-muted-foreground hover:border-foreground/40"
          >
            <span
              className={cn(
                'inline-block size-2 rounded-full',
                showSampleTags ? 'bg-green-500' : 'bg-muted-foreground/40',
              )}
              aria-hidden
            />
            {showSampleTags ? 'Sample tags' : 'Raw tags'}
          </button>
          <Button
            variant="outline"
            disabled={readOnly}
            onClick={() => setDialog('import')}
          >
            <Upload className="size-3.5" /> Import template
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setDialog('preview')
              void showPreview(previewContact || contacts[0]?.id || '')
            }}
          >
            Preview
          </Button>
          {!templateParam && (
            <Button
              variant="outline"
              disabled={readOnly}
              onClick={() => {
                setTemplateName(name)
                setDialog('template')
              }}
            >
              Save as template
            </Button>
          )}
          {sourceTemplateId && !templateParam && (
            <Button
              variant="outline"
              disabled={readOnly}
              onClick={() => {
                updateSourceTemplate().catch((err: Error) => toast.error(err.message))
              }}
            >
              Update template
            </Button>
          )}
          {!templateParam && (
            <Button variant="outline" disabled={readOnly} onClick={() => setDialog('test')}>
              Send Test
            </Button>
          )}
          {!templateParam && (
            <Button variant="outline" disabled={readOnly} onClick={() => setDialog('schedule')}>
              Schedule
            </Button>
          )}
          <Button
            disabled={readOnly}
            onClick={() => {
              persist()
                .then(() => {
                  if (templateParam) {
                    toast.success('Template saved')
                    router.push('/email/templates')
                    return
                  }
                  toast.success(status === 'Scheduled' ? 'Campaign saved' : 'Saved as draft')
                  router.push('/email/campaigns')
                })
                .catch((err: Error) => toast.error(err.message))
            }}
          >
            {templateParam ? 'Save template' : 'Save draft'}
          </Button>
        </div>
      </div>

      <div className="grid gap-2 border-b border-border bg-background px-4 py-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Subject">
          <div className="flex gap-1">
            <Input
              ref={subjectRef}
              aria-label="Subject"
              value={subject}
              disabled={readOnly}
              onChange={(event) => setSubject(event.target.value)}
              className="flex-1"
            />
            <MergeTagButton
              onInsert={(tag) => setSubject((s) => insertAtCursor(subjectRef.current, tag, s))}
              disabled={readOnly}
            />
          </div>
        </Field>
        <Field label="Preheader">
          <Input
            aria-label="Preheader"
            value={preheader}
            disabled={readOnly}
            onChange={(event) => setPreheader(event.target.value)}
          />
        </Field>
        <Field label="From name">
          <Input
            aria-label="From name"
            value={fromName}
            disabled={readOnly}
            onChange={(event) => setFromName(event.target.value)}
          />
        </Field>
        <Field label="From email">
          <Input
            aria-label="From email"
            type="email"
            value={fromEmail}
            disabled={readOnly}
            onChange={(event) => setFromEmail(event.target.value)}
          />
        </Field>
        <Field label="Reply-to">
          <Input
            aria-label="Reply-to"
            type="email"
            value={replyTo}
            disabled={readOnly}
            onChange={(event) => setReplyTo(event.target.value)}
          />
        </Field>
      </div>

      {mode === 'code' ? (
        <section aria-label="HTML code" className="flex flex-1 flex-col gap-3 bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              This HTML is what gets sent. Merge tags like {'{{first_name}}'} are replaced with each recipient&apos;s real info when sent.
            </p>
            <MergeTagButton
              disabled={readOnly}
              onInsert={(tag) =>
                editHtml(insertAtCursor(codeTextareaRef.current, tag, htmlSourceRef.current))
              }
            />
          </div>
          <Textarea
            ref={codeTextareaRef}
            aria-label="HTML code"
            spellCheck={false}
            value={htmlSource}
            disabled={readOnly}
            onChange={(event) => editHtml(event.target.value)}
            className="min-h-[480px] flex-1 font-mono text-xs"
          />
        </section>
      ) : customHtml ? (
        <section aria-label="HTML preview" className="flex flex-1 flex-col gap-3 bg-muted p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              This preview is the HTML from Code. Switch back to Code and the same HTML is still there.
            </p>
            <Button variant="outline" disabled={readOnly} onClick={useBlocks}>
              Use the previous blocks
            </Button>
          </div>
          <div
            className={cn(
              'mx-auto w-full flex-1 overflow-hidden rounded-lg border border-border bg-white',
              device === 'Desktop' ? 'max-w-6xl' : 'max-w-[440px]',
            )}
          >
            <iframe
              key={`${htmlSource}-${showSampleTags}`}
              title="HTML preview"
              sandbox=""
              srcDoc={showSampleTags ? applySampleTags(htmlSource) : htmlSource}
              className="h-[calc(100dvh-12rem)] min-h-[680px] w-full bg-white"
            />
          </div>
        </section>
      ) : (
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-[240px_1fr_320px]">
          <aside
            aria-label="Builder toolkit"
            className="flex flex-col gap-4 border-b border-border bg-background p-4 lg:border-r lg:border-b-0"
          >
            <div className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-muted/40 p-1">
              {(
                [
                  { id: 'blocks', label: 'Blocks' },
                  { id: 'layouts', label: 'Layouts' },
                  { id: 'style', label: 'Style' },
                  { id: 'media', label: 'Media' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLeftTab(tab.id)}
                  className={cn(
                    'rounded-md py-1.5 text-[11px] font-medium transition-colors',
                    leftTab === tab.id
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {leftTab === 'blocks' && (
              <div className="grid grid-cols-3 gap-2 lg:grid-cols-2">
                {palette.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    disabled={readOnly}
                    onClick={() => add(item.type)}
                    draggable={!readOnly}
                    onDragStart={(event) => event.dataTransfer.setData('text/plain', `add:${item.type}`)}
                    className="flex flex-col items-center gap-1.5 rounded-lg border border-border p-2.5 text-center text-xs hover:border-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
                  >
                    <item.icon className="size-4 text-muted-foreground" />
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            {leftTab === 'style' && (
              <div className="flex flex-col gap-3.5 overflow-y-auto pr-0.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Palette className="size-3.5" /> Global Email Style
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={readOnly}
                  onClick={applyWorkspaceBrandDefaults}
                  className="w-full justify-start text-xs"
                >
                  <Sparkles className="size-3.5 text-primary" /> Apply Brand Defaults
                </Button>
                <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/20 p-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Canvas &amp; Container
                  </span>
                  <label className="flex items-center justify-between text-xs font-medium">
                    <span>Outer canvas bg</span>
                    <input
                      type="color"
                      disabled={readOnly}
                      value={globalStyle.outerBg}
                      onChange={(e) => setGlobalStyle((g) => ({ ...g, outerBg: e.target.value }))}
                      className="h-7 w-10 rounded border border-input p-0.5"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs font-medium">
                    <span>Email card bg</span>
                    <input
                      type="color"
                      disabled={readOnly}
                      value={globalStyle.contentBg}
                      onChange={(e) => setGlobalStyle((g) => ({ ...g, contentBg: e.target.value }))}
                      className="h-7 w-10 rounded border border-input p-0.5"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium">
                    <span className="flex justify-between">
                      <span>Email width</span>
                      <span className="text-muted-foreground">{globalStyle.contentWidth}px</span>
                    </span>
                    <input
                      type="range"
                      min={480}
                      max={720}
                      step={20}
                      disabled={readOnly}
                      value={globalStyle.contentWidth}
                      onChange={(e) =>
                        setGlobalStyle((g) => ({ ...g, contentWidth: Number(e.target.value) }))
                      }
                      className="accent-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium">
                    <span className="flex justify-between">
                      <span>Content padding</span>
                      <span className="text-muted-foreground">{globalStyle.contentPadding}px</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={48}
                      disabled={readOnly}
                      value={globalStyle.contentPadding}
                      onChange={(e) =>
                        setGlobalStyle((g) => ({ ...g, contentPadding: Number(e.target.value) }))
                      }
                      className="accent-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium">
                    <span className="flex justify-between">
                      <span>Card corner radius</span>
                      <span className="text-muted-foreground">{globalStyle.cardRadius}px</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      disabled={readOnly}
                      value={globalStyle.cardRadius}
                      onChange={(e) =>
                        setGlobalStyle((g) => ({ ...g, cardRadius: Number(e.target.value) }))
                      }
                      className="accent-primary"
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/20 p-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Typography &amp; Links
                  </span>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium">Body font</span>
                    <NativeSelect
                      label="Global font"
                      value={globalStyle.fontFamily}
                      onChange={(fontFamily) => setGlobalStyle((g) => ({ ...g, fontFamily }))}
                      options={FONT_OPTIONS}
                      className="h-8 w-full text-xs"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium">Heading font</span>
                    <NativeSelect
                      label="Heading font"
                      value={globalStyle.headingFont || globalStyle.fontFamily}
                      onChange={(headingFont) => setGlobalStyle((g) => ({ ...g, headingFont }))}
                      options={FONT_OPTIONS}
                      className="h-8 w-full text-xs"
                    />
                  </div>
                  <label className="flex items-center justify-between text-xs font-medium">
                    <span>Body text color</span>
                    <input
                      type="color"
                      disabled={readOnly}
                      value={globalStyle.textColor}
                      onChange={(e) => setGlobalStyle((g) => ({ ...g, textColor: e.target.value }))}
                      className="h-7 w-10 rounded border border-input p-0.5"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs font-medium">
                    <span>Heading color</span>
                    <input
                      type="color"
                      disabled={readOnly}
                      value={globalStyle.headingColor || globalStyle.textColor}
                      onChange={(e) =>
                        setGlobalStyle((g) => ({ ...g, headingColor: e.target.value }))
                      }
                      className="h-7 w-10 rounded border border-input p-0.5"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium">
                    <span className="flex justify-between">
                      <span>Base font size</span>
                      <span className="text-muted-foreground">{globalStyle.fontSize ?? 15}px</span>
                    </span>
                    <input
                      type="range"
                      min={12}
                      max={22}
                      disabled={readOnly}
                      value={globalStyle.fontSize ?? 15}
                      onChange={(e) =>
                        setGlobalStyle((g) => ({ ...g, fontSize: Number(e.target.value) }))
                      }
                      className="accent-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium">
                    <span className="flex justify-between">
                      <span>Line height</span>
                      <span className="text-muted-foreground">
                        {(globalStyle.lineHeight ?? 1.5).toFixed(1)}
                      </span>
                    </span>
                    <input
                      type="range"
                      min={1.1}
                      max={2.2}
                      step={0.1}
                      disabled={readOnly}
                      value={globalStyle.lineHeight ?? 1.5}
                      onChange={(e) =>
                        setGlobalStyle((g) => ({ ...g, lineHeight: Number(e.target.value) }))
                      }
                      className="accent-primary"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs font-medium">
                    <span>Link &amp; accent color</span>
                    <input
                      type="color"
                      disabled={readOnly}
                      value={globalStyle.linkColor}
                      onChange={(e) => setGlobalStyle((g) => ({ ...g, linkColor: e.target.value }))}
                      className="h-7 w-10 rounded border border-input p-0.5"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={globalStyle.linkUnderline !== false}
                      disabled={readOnly}
                      onChange={(e) =>
                        setGlobalStyle((g) => ({ ...g, linkUnderline: e.target.checked }))
                      }
                    />
                    Underline links
                  </label>
                </div>

                <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/20 p-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Default Buttons
                  </span>
                  <label className="flex items-center justify-between text-xs font-medium">
                    <span>Button background</span>
                    <input
                      type="color"
                      disabled={readOnly}
                      value={globalStyle.buttonBg || globalStyle.linkColor}
                      onChange={(e) => setGlobalStyle((g) => ({ ...g, buttonBg: e.target.value }))}
                      className="h-7 w-10 rounded border border-input p-0.5"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs font-medium">
                    <span>Button text</span>
                    <input
                      type="color"
                      disabled={readOnly}
                      value={globalStyle.buttonColor || '#ffffff'}
                      onChange={(e) =>
                        setGlobalStyle((g) => ({ ...g, buttonColor: e.target.value }))
                      }
                      className="h-7 w-10 rounded border border-input p-0.5"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium">
                    <span className="flex justify-between">
                      <span>Button radius</span>
                      <span className="text-muted-foreground">{globalStyle.buttonRadius ?? 6}px</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={32}
                      disabled={readOnly}
                      value={globalStyle.buttonRadius ?? 6}
                      onChange={(e) =>
                        setGlobalStyle((g) => ({ ...g, buttonRadius: Number(e.target.value) }))
                      }
                      className="accent-primary"
                    />
                  </label>
                </div>
              </div>
            )}

            {leftTab === 'layouts' && (
              <div className="flex flex-col gap-4 overflow-y-auto pr-0.5">
                <div className="flex flex-col gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Insert Section Layout
                  </span>
                  {SECTION_LAYOUTS.map((section) => (
                    <button
                      key={section.key}
                      type="button"
                      disabled={readOnly}
                      onClick={() => {
                        const row = section.create(brand)
                        const insertAt =
                          selected && !selectedLoc?.parentId
                            ? blocks.indexOf(selected) + 1
                            : Math.max(blocks.length - 1, 0)
                        commit([...blocks.slice(0, insertAt), row, ...blocks.slice(insertAt)])
                        setSelectedId(row.id)
                      }}
                      className="flex flex-col gap-1 rounded-lg border border-border p-2.5 text-left transition-colors hover:border-primary hover:bg-primary/5 disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{section.name}</span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {section.cols}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-muted-foreground">
                        {section.description}
                      </p>
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-2 border-t border-border pt-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Full Starter Templates (Replaces Canvas)
                  </span>
                  {starterLayouts.map((layout) => (
                    <button
                      key={layout.key}
                      type="button"
                      disabled={readOnly}
                      onClick={() =>
                        applyImportedDesign({
                          blocks: layout.design(brand).map(cloneBlockWithFreshIds),
                          mode: 'replace',
                          subject: layout.subject,
                          preheader: layout.preheader,
                        })
                      }
                      className="flex flex-col gap-1 rounded-lg border border-border p-2.5 text-left transition-colors hover:border-primary hover:bg-primary/5 disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{layout.name}</span>
                        <LayoutTemplate className="size-3.5 text-muted-foreground" />
                      </div>
                      <p className="text-[11px] leading-snug text-muted-foreground">
                        {layout.description}
                      </p>
                    </button>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={readOnly}
                    onClick={() => setDialog('import')}
                    className="mt-1 w-full text-xs"
                  >
                    Browse all saved templates…
                  </Button>
                </div>
              </div>
            )}

            {leftTab === 'media' && (
              <div className="flex flex-col gap-3 overflow-y-auto pr-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Workspace Media
                  </span>
                  <Link href="/media" className="text-[11px] font-medium text-primary hover:underline">
                    Manage
                  </Link>
                </div>
                {library.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No media uploaded yet.{' '}
                    <Link href="/media" className="font-medium text-primary underline">
                      Upload in Media Library
                    </Link>
                    .
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {library.map((asset) => (
                      <button
                        key={asset.id}
                        type="button"
                        disabled={readOnly}
                        title={asset.name}
                        onClick={() => {
                          if (
                            selected &&
                            (selected.type === 'image' ||
                              selected.type === 'logo' ||
                              selected.type === 'product')
                          ) {
                            updateSelected({ image: asset.src })
                            toast.success(`Applied ${asset.name}`)
                            return
                          }
                          const imgBlock = makeBlock('image', brand, {
                            image: asset.src,
                            text: asset.name,
                          })
                          const insertAt =
                            selected && !selectedLoc?.parentId
                              ? blocks.indexOf(selected) + 1
                              : Math.max(blocks.length - 1, 0)
                          commit([
                            ...blocks.slice(0, insertAt),
                            imgBlock,
                            ...blocks.slice(insertAt),
                          ])
                          setSelectedId(imgBlock.id)
                        }}
                        className="group flex flex-col overflow-hidden rounded-lg border border-border bg-muted/20 text-left transition-colors hover:border-primary"
                      >
                        <img
                          src={asset.src}
                          alt={asset.name}
                          className="aspect-square w-full object-cover"
                        />
                        <span className="truncate px-1.5 py-1 text-[10px] text-muted-foreground group-hover:text-foreground">
                          {asset.name}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>

          <section
            aria-label="Email canvas"
            className="overflow-y-auto p-6 transition-colors"
            style={{ backgroundColor: globalStyle.outerBg }}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => onDrop(event, blocks.length)}
          >
            <div
              className="mx-auto overflow-hidden border border-border shadow-xs transition-all"
              style={{
                maxWidth: device === 'Desktop' ? `${globalStyle.contentWidth}px` : '375px',
                backgroundColor: globalStyle.contentBg,
                fontFamily: globalStyle.fontFamily,
                borderRadius: `${globalStyle.cardRadius}px`,
                padding: `${globalStyle.contentPadding}px`,
              }}
            >
              {blocks.map((block, blockIndex) => (
                <div
                  key={block.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Select ${block.type} block`}
                  aria-pressed={block.id === selectedId}
                  draggable={!readOnly}
                  onDragStart={(event) => {
                    event.stopPropagation()
                    event.dataTransfer.setData('text/plain', `move:${block.id}`)
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.stopPropagation()
                    onDrop(event, blockIndex)
                  }}
                  onClick={() => setSelectedId(block.id)}
                  onKeyDown={(event) =>
                    (event.key === 'Enter' || event.key === ' ') &&
                    (event.preventDefault(), setSelectedId(block.id))
                  }
                  className={cn(
                    'relative cursor-pointer outline-2 -outline-offset-2 outline-transparent hover:outline-primary/40 focus-visible:outline-ring',
                    block.id === selectedId && 'outline-primary',
                  )}
                >
                  <BlockView
                    block={block}
                    showSampleTags={showSampleTags}
                    globalStyle={globalStyle}
                    selectedId={selectedId}
                    readOnly={readOnly}
                    onSelectBlock={(id) => setSelectedId(id)}
                    onAddColumnChild={addColumnChild}
                  />
                </div>
              ))}
            </div>
          </section>

          <aside
            aria-label="Block settings"
            className="flex flex-col gap-6 overflow-y-auto border-t border-border bg-background p-4 lg:border-t-0 lg:border-l"
          >
            <BlockInspector
              selected={selected}
              parentId={selectedLoc?.parentId ?? null}
              readOnly={readOnly}
              library={library}
              textareaRef={textareaRef}
              onSelectBlock={(id) => setSelectedId(id)}
              onUpdate={updateSelected}
              onPaint={paintSelected}
              onShift={shift}
              onDuplicate={dup}
              onDelete={del}
              onChangeColumnLayout={(layout) => {
                if (!selected) return
                commit(
                  updateBlockInTree(blocks, selected.id, (block) =>
                    resizeColumnLayout(block, layout, brand),
                  ),
                )
              }}
            />
          </aside>
        </div>
      )}

      <ImportTemplateModal
        open={dialog === 'import'}
        brand={brand}
        onClose={() => setDialog(null)}
        onImport={applyImportedDesign}
      />

      <Dialog open={dialog === 'test'} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              runTest(String(new FormData(event.currentTarget).get('email'))).catch((err: Error) =>
                toast.error(err.message),
              )
            }}
          >
            <DialogHeader>
              <DialogTitle>Send test email</DialogTitle>
              <DialogDescription>
                Sends the saved draft through the configured email provider.
              </DialogDescription>
            </DialogHeader>
            <Field label="Email address">
              <Input name="email" type="email" required defaultValue={fromEmail} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit">Send test</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'schedule'} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              runSchedule(String(form.get('date')), String(form.get('time'))).catch((err: Error) =>
                toast.error(err.message),
              )
            }}
          >
            <DialogHeader>
              <DialogTitle>Schedule campaign</DialogTitle>
              <DialogDescription>
                Choose who receives this email, then when it should go out.
              </DialogDescription>
            </DialogHeader>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium">Audience</legend>
              {(
                [
                  ['all', 'All subscribers'],
                  ['tags', 'Contact tags'],
                  ['form', 'Form or landing page'],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="audienceMode"
                    checked={audienceMode === value}
                    onChange={() => setAudienceMode(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            {audienceMode === 'tags' && (
              <div className="flex flex-col gap-2">
                {tagOptions.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No tags yet. Tag contacts, or use all subscribers.
                  </p>
                ) : (
                  tagOptions.map((tag) => (
                    <label key={tag.name} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={pickedTags.includes(tag.name)}
                        onChange={(event) =>
                          setPickedTags((current) =>
                            event.target.checked
                              ? [...current, tag.name]
                              : current.filter((item) => item !== tag.name),
                          )
                        }
                      />
                      {tag.name} ({tag.count})
                    </label>
                  ))
                )}
              </div>
            )}
            {audienceMode === 'form' && (
              <Field label="Form or landing page">
                <select
                  aria-label="Form or landing page"
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={pickedForm}
                  onChange={(event) => setPickedForm(event.target.value)}
                >
                  <option value="">Choose one</option>
                  {forms.map((form) => (
                    <option key={form.id} value={form.id}>
                      {form.name}
                      {form.tags.length ? ` · ${form.tags.join(', ')}` : ' · no tags'}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <p className="text-sm text-muted-foreground">
              {recipientCount === null
                ? 'Checking subscribers…'
                : `${recipientCount} subscribed contact${recipientCount === 1 ? '' : 's'} will receive this email.`}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date">
                <Input name="date" type="date" required />
              </Field>
              <Field label="Time">
                <Input name="time" type="time" required defaultValue="09:00" />
              </Field>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit">Schedule</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'template'} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              saveTemplate().catch((err: Error) => toast.error(err.message))
            }}
          >
            <DialogHeader>
              <DialogTitle>Save as template</DialogTitle>
              <DialogDescription>
                {mode === 'code' || customHtml
                  ? 'Stores this HTML for the current workspace.'
                  : 'Stores this design and global style for the current workspace.'}
              </DialogDescription>
            </DialogHeader>
            <Field label="Template name">
              <Input
                value={templateName}
                required
                onChange={(event) => setTemplateName(event.target.value)}
              />
            </Field>
            <Field label="Category">
              <NativeSelect
                label="Category"
                value={templateCategory}
                onChange={setTemplateCategory}
                options={['Newsletter', 'Promotional', 'Welcome Email', 'General']}
              />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit">Save template</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'preview'} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Preview as contact</DialogTitle>
            <DialogDescription>
              Merge tags are filled from the selected contact.
            </DialogDescription>
          </DialogHeader>
          <select
            aria-label="Contact"
            className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
            value={previewContact}
            onChange={(event) => {
              void showPreview(event.target.value)
            }}
          >
            <option value="">Sample contact</option>
            {contacts.map((contact) => (
              <option key={contact.id} value={contact.id}>
                {contact.name ? `${contact.name} (${contact.email})` : contact.email}
              </option>
            ))}
          </select>
          <iframe
            key={previewHtml}
            title="Email preview"
            sandbox=""
            srcDoc={previewHtml}
            className="h-[60vh] w-full rounded-md border border-border bg-white"
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
      {label}
      {children}
    </label>
  )
}

export default function EmailBuilderPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 p-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <Skeleton className="h-9 w-56" />
            <div className="flex gap-2">
              <Skeleton className="h-9 w-24" />
              <Skeleton className="h-9 w-28" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr_320px]">
            <Skeleton className="h-[520px] rounded-xl" />
            <Skeleton className="h-[520px] rounded-xl" />
            <Skeleton className="h-[520px] rounded-xl" />
          </div>
        </div>
      }
    >
      <EmailBuilder />
    </Suspense>
  )
}
