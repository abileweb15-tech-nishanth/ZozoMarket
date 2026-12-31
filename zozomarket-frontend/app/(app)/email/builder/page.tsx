'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Columns2,
  FileText,
  GripVertical,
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
import { AIEmailBuilderDock, type AIDockState } from '@/components/email-builder/ai-builder-dock'
import { AIEmailDustOverlay, type DustPhase } from '@/components/email-builder/ai-dust-overlay'
import {
  AIEmailBuilderError,
  generateEmailDesign,
  generateEmailHtml,
  type AIEmailMode,
  type AIEmailStyle,
  type AIEmailTone,
} from '@/lib/email-builder-ai-client'
import { MergeTagButton } from '@/components/app/merge-tag-button'
import { SegmentSelect } from '@/components/app/segment-select'
import {
  api,
  type CampaignStatus,
  type Contact,
  type EmailBlock,
  type LeadForm,
  type MediaAsset,
  type Segment,
  type TemplateGlobalStyle,
} from '@/lib/api'
import {
  addChildToColumn,
  applyMergeTags,
  applySampleTags,
  blankDesign,
  clearBlockFontsInTree,
  cloneBlockWithFreshIds,
  contactVariables,
  defaultGlobalStyle,
  duplicateBlockInTree,
  EMAIL_FONT_OPTIONS,
  ensureFooter,
  findBlockLocation,
  footerText,
  makeBlock,
  preserveSavedDesign,
  removeBlockFromTree,
  resizeColumnLayout,
  resolveEmailFontStack,
  SECTION_LAYOUTS,
  shiftChildInColumn,
  starterLayouts,
  updateBlockInTree,
  withDynamicFontOption,
  type Brand,
} from '@/lib/email-design'
import { cn } from '@/lib/utils'

type BlockType = EmailBlock['type']
type LeftTab = 'blocks' | 'layouts' | 'style' | 'media'

const PANEL_STORAGE_KEY = 'zozomarket:builder-panel-widths'
const DEFAULT_LEFT_WIDTH = 248
const MIN_LEFT_WIDTH = 196
const MAX_LEFT_WIDTH = 420
const DEFAULT_RIGHT_WIDTH = 320
const MIN_RIGHT_WIDTH = 240
const MAX_RIGHT_WIDTH = 480
const MIN_CANVAS_WIDTH = 360

function clampWidth(value: number, min: number, max: number) {
  return Math.min(Math.max(Math.round(value), min), max)
}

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

function formatHtmlCode(raw: string): string {
  const src = raw.trim()
  if (!src) return ''
  const voidTags = new Set(['meta', 'link', 'br', 'hr', 'img', 'input', 'source', 'area', 'base', 'col', 'wbr'])
  const inlineTags = new Set(['a', 'strong', 'b', 'em', 'i', 'u', 's', 'span', 'small', 'sub', 'sup', 'code', 'br', 'img'])
  const tokens = src.replace(/>\s+</g, '><').split(/(<[^>]+>)/g).filter(Boolean)
  const lines: string[] = []
  let depth = 0
  let inlineBuf = ''

  const flushInline = () => {
    const cleaned = inlineBuf.replace(/\s+/g, ' ').trim()
    inlineBuf = ''
    if (cleaned) lines.push(`${'  '.repeat(Math.max(0, depth))}${cleaned}`)
  }

  for (const tok of tokens) {
    if (tok.startsWith('<!')) {
      flushInline()
      lines.push(`${'  '.repeat(Math.max(0, depth))}${tok.trim()}`)
      continue
    }
    const closeMatch = tok.match(/^<\/([a-zA-Z0-9]+)\s*>$/)
    if (closeMatch) {
      const tag = closeMatch[1].toLowerCase()
      if (inlineTags.has(tag)) {
        inlineBuf += tok
      } else {
        flushInline()
        depth = Math.max(0, depth - 1)
        lines.push(`${'  '.repeat(depth)}${tok}`)
      }
      continue
    }
    const openMatch = tok.match(/^<([a-zA-Z0-9]+)(?:\s[^>]*)?(\/?)>$/)
    if (openMatch) {
      const tag = openMatch[1].toLowerCase()
      const selfClose = Boolean(openMatch[2]) || voidTags.has(tag)
      if (inlineTags.has(tag)) {
        inlineBuf += tok
      } else {
        flushInline()
        lines.push(`${'  '.repeat(Math.max(0, depth))}${tok}`)
        if (!selfClose) depth += 1
      }
      continue
    }
    inlineBuf += tok
  }
  flushInline()
  return lines.join('\n')
}

function isStarterBlankDesign(blocks: EmailBlock[], subject: string): boolean {
  if (blocks.length === 0) return true
  if (subject.trim().length > 0) return false
  const hasStarterHeading = blocks.some(
    (b) => b.type === 'heading' && b.text.trim() === 'Your first steps start here',
  )
  const hasStarterBanner = blocks.some(
    (b) =>
      b.type === 'banner' &&
      b.bannerMeta?.headline === 'Glad to have you with us, {{first_name}}',
  )
  return hasStarterHeading && hasStarterBanner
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
  const [dialog, setDialog] = useState<null | 'test' | 'schedule' | 'send' | 'template' | 'preview' | 'import'>(null)
  const [importInitialTab, setImportInitialTab] = useState<'Starter Presets' | 'Saved Templates'>('Starter Presets')
  const [library, setLibrary] = useState<MediaAsset[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [previewContact, setPreviewContact] = useState('')
  const [previewHtml, setPreviewHtml] = useState('')
  const [templateName, setTemplateName] = useState('')
  const [templateCategory, setTemplateCategory] = useState('Newsletter')
  const [audienceMode, setAudienceMode] = useState<'all' | 'segment' | 'tags' | 'form'>('all')
  const [tagOptions, setTagOptions] = useState<{ name: string; count: number }[]>([])
  const [segments, setSegments] = useState<Segment[]>([])

  // AI Email Builder state (Google Docs–style floating prompt + dust-particle reveal)
  const [aiDockState, setAiDockState] = useState<AIDockState>('idle')
  const [aiDustPhase, setAiDustPhase] = useState<DustPhase>('idle')
  const [aiStageLabel, setAiStageLabel] = useState('Designing your email…')
  const [aiLastRequest, setAiLastRequest] = useState<{
    prompt: string
    tone: AIEmailTone
    mode: AIEmailMode
    style: AIEmailStyle
  } | null>(null)
  const [aiLastSummary, setAiLastSummary] = useState('')
  const [aiLastTheme, setAiLastTheme] = useState('')
  const [aiLastThemeLabel, setAiLastThemeLabel] = useState('')
  const [aiRevealKey, setAiRevealKey] = useState(0)
  const aiAbortRef = useRef<AbortController | null>(null)
  const aiPreSnapshotRef = useRef<{
    blocks: EmailBlock[]
    subject: string
    preheader: string
    globalStyle: TemplateGlobalStyle
    htmlSource: string
    htmlIsSource: boolean
    customHtml: boolean
  } | null>(null)
  const [forms, setForms] = useState<LeadForm[]>([])
  const [pickedSegment, setPickedSegment] = useState('')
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
  const [showDetails, setShowDetails] = useState(false)
  const [leftWidth, setLeftWidth] = useState(DEFAULT_LEFT_WIDTH)
  const [rightWidth, setRightWidth] = useState(DEFAULT_RIGHT_WIDTH)
  const [resizingSide, setResizingSide] = useState<'left' | 'right' | null>(null)

  const workspaceRef = useRef<HTMLDivElement | null>(null)
  const panelWidthsLoadedRef = useRef(false)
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
  const hasMeaningfulBlocks = blocks.length > 0 && !isStarterBlankDesign(blocks, subject)
  const hasMeaningfulHtml = Boolean(htmlSource.trim()) && (customHtml || hasMeaningfulBlocks)

  const idRef = useRef(campaignId)
  const templateRef = useRef(templateParam)
  const readyRef = useRef(false)
  const initializedRef = useRef(false)
  const creatingRef = useRef<Promise<string> | null>(null)
  if (campaignId) idRef.current = campaignId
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
    try {
      const raw = window.localStorage.getItem(PANEL_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as { left?: unknown; right?: unknown }
        if (typeof parsed.left === 'number' && Number.isFinite(parsed.left)) {
          setLeftWidth(clampWidth(parsed.left, MIN_LEFT_WIDTH, MAX_LEFT_WIDTH))
        }
        if (typeof parsed.right === 'number' && Number.isFinite(parsed.right)) {
          setRightWidth(clampWidth(parsed.right, MIN_RIGHT_WIDTH, MAX_RIGHT_WIDTH))
        }
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
    panelWidthsLoadedRef.current = true
  }, [])

  useEffect(() => {
    if (!panelWidthsLoadedRef.current) return
    try {
      window.localStorage.setItem(
        PANEL_STORAGE_KEY,
        JSON.stringify({ left: leftWidth, right: rightWidth }),
      )
    } catch {
      // Ignore storage errors
    }
  }, [leftWidth, rightWidth])

  useEffect(() => {
    const syncBounds = () => {
      const total = workspaceRef.current?.clientWidth ?? 0
      if (total <= 0) return
      setRightWidth((curRight) => {
        const maxRight = Math.max(
          MIN_RIGHT_WIDTH,
          Math.min(MAX_RIGHT_WIDTH, total - MIN_LEFT_WIDTH - MIN_CANVAS_WIDTH),
        )
        const nextRight = clampWidth(curRight, MIN_RIGHT_WIDTH, maxRight)
        setLeftWidth((curLeft) => {
          const maxLeft = Math.max(
            MIN_LEFT_WIDTH,
            Math.min(MAX_LEFT_WIDTH, total - nextRight - MIN_CANVAS_WIDTH),
          )
          return clampWidth(curLeft, MIN_LEFT_WIDTH, maxLeft)
        })
        return nextRight
      })
    }
    window.addEventListener('resize', syncBounds)
    return () => window.removeEventListener('resize', syncBounds)
  }, [])

  const updateLeftPanelWidth = (next: number) => {
    const total = workspaceRef.current?.clientWidth ?? 0
    const dynamicMax =
      total > 0
        ? Math.max(MIN_LEFT_WIDTH, Math.min(MAX_LEFT_WIDTH, total - rightWidth - MIN_CANVAS_WIDTH))
        : MAX_LEFT_WIDTH
    setLeftWidth(clampWidth(next, MIN_LEFT_WIDTH, dynamicMax))
  }

  const updateRightPanelWidth = (next: number) => {
    const total = workspaceRef.current?.clientWidth ?? 0
    const dynamicMax =
      total > 0
        ? Math.max(MIN_RIGHT_WIDTH, Math.min(MAX_RIGHT_WIDTH, total - leftWidth - MIN_CANVAS_WIDTH))
        : MAX_RIGHT_WIDTH
    setRightWidth(clampWidth(next, MIN_RIGHT_WIDTH, dynamicMax))
  }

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
        segmentId?: string | null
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
      setPickedSegment(fields.segmentId || '')
      setPickedTags(fields.audienceTags || [])
      setAudienceMode(
        fields.segmentId ? 'segment' : fields.audienceTags?.length ? 'tags' : 'all',
      )
      const baseGlobal = defaultGlobalStyle(workspace)
      const mergedGlobal: TemplateGlobalStyle = {
        ...baseGlobal,
        ...(savedStyle || {}),
      }
      mergedGlobal.fontFamily =
        resolveEmailFontStack(mergedGlobal.fontFamily) || baseGlobal.fontFamily
      mergedGlobal.headingFont =
        resolveEmailFontStack(mergedGlobal.headingFont || mergedGlobal.fontFamily) ||
        mergedGlobal.fontFamily
      setGlobalStyle(mergedGlobal)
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

    if (!campaignId) {
      api.workspace
        .get()
        .then((workspace) => {
          if (!active) return
          idRef.current = null
          initializedRef.current = false
          setSourceTemplateId(null)
          apply([], '', undefined, workspace, {
            name: 'Untitled campaign',
            subject: '',
            preheader: '',
            status: 'Draft',
          })
        })
        .catch((err: Error) => {
          if (active) toast.error(err.message)
        })
      return () => {
        active = false
      }
    }

    const load = Promise.all([api.campaigns.get(campaignId), api.workspace.get()])
    load
      .then((loaded) => {
        if (!active || !loaded) return
        const [draft, workspace] = loaded
        initializedRef.current = false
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
          segmentId: draft.segmentId ?? null,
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

  const ensureCampaignId = async (): Promise<string> => {
    if (idRef.current) return idRef.current
    if (!creatingRef.current) {
      const snap = snapshotRef.current
      creatingRef.current = api.campaigns
        .create({
          name: snap.name || 'Untitled campaign',
          subject: snap.subject,
          preheader: snap.preheader,
          fromName: snap.fromName,
          fromEmail: snap.fromEmail,
          replyTo: snap.replyTo,
          audience: 'All subscribers',
          type: 'Newsletter',
          globalStyle: snap.globalStyle,
          ...(htmlIsSourceRef.current
            ? { html: htmlSourceRef.current, design: [] as EmailBlock[] }
            : { design: snap.design ?? blocks }),
        })
        .then((created) => {
          idRef.current = created.id
          setStatus(created.status)
          if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', `/email/builder?campaign=${created.id}`)
          }
          return created.id
        })
        .finally(() => {
          creatingRef.current = null
        })
    }
    return creatingRef.current
  }

  const persist = async () => {
    if (readOnly || !readyRef.current) return
    const editing = templateRef.current
    setSaveState('saving')
    try {
      if (editing) {
        await api.templates.update(editing, templatePayload())
      } else {
        const hadId = Boolean(idRef.current)
        const id = await ensureCampaignId()
        if (hadId) {
          const saved = await api.campaigns.update(id, snapshotRef.current)
          setStatus(saved.status)
        }
      }
      setSaveState('saved')
    } catch (err) {
      setSaveState('error')
      throw err
    }
  }

  useEffect(() => {
    if (!ready || readOnly) return
    // Skip the initial post-hydration run so bare visits to /email/builder don't persist orphan drafts
    if (!initializedRef.current) {
      initializedRef.current = true
      return
    }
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

  const handleAIGenerate = async (
    promptText: string,
    tone: AIEmailTone,
    aiMode: AIEmailMode,
    style: AIEmailStyle = 'auto',
    avoidTheme?: string | null,
    baseOverride?: {
      blocks: EmailBlock[]
      subject: string
      preheader: string
      globalStyle: TemplateGlobalStyle
      htmlSource: string
    } | null,
  ) => {
    if (readOnly) return
    aiAbortRef.current?.abort()
    const controller = new AbortController()
    aiAbortRef.current = controller

    // Save pre-AI snapshot on the first generation in a review cycle so Discard reverts cleanly
    if (!aiPreSnapshotRef.current) {
      aiPreSnapshotRef.current = {
        blocks: blocks.map((b) => cloneBlockWithFreshIds(b)),
        subject,
        preheader,
        globalStyle: { ...globalStyle },
        htmlSource: htmlSourceRef.current,
        htmlIsSource: htmlIsSourceRef.current,
        customHtml,
      }
    }

    const isHtmlTarget = mode === 'code' || customHtml
    const effectiveBlocks = baseOverride?.blocks ?? blocks
    const effectiveSubject = baseOverride?.subject ?? subject
    const effectivePreheader = baseOverride?.preheader ?? preheader
    const effectiveGlobalStyle = baseOverride?.globalStyle ?? globalStyle
    const effectiveHtml = baseOverride?.htmlSource ?? htmlSourceRef.current

    setAiLastRequest({ prompt: promptText, tone, mode: aiMode, style })
    setAiDockState('building')
    setAiDustPhase('building')
    setAiStageLabel(
      aiMode === 'refine'
        ? isHtmlTarget
          ? 'Applying your HTML edits…'
          : 'Applying your edits…'
        : isHtmlTarget
          ? 'Understanding your HTML brief…'
          : 'Understanding your brief…',
    )
    setSelectedId(null)

    try {
      if (isHtmlTarget) {
        const result = await generateEmailHtml({
          prompt: promptText,
          tone,
          mode: aiMode,
          style,
          avoidTheme: avoidTheme ?? null,
          brand,
          currentHtml: effectiveHtml,
          currentSubject: effectiveSubject,
          currentPreheader: effectivePreheader,
          signal: controller.signal,
          onStage: (stage) => setAiStageLabel(stage),
        })

        htmlIsSourceRef.current = true
        htmlSourceRef.current = result.html
        setHtmlSource(result.html)
        setCustomHtml(true)
        setSubject(result.subject)
        setPreheader(result.preheader)
        setAiLastSummary(result.summary)
        setAiLastTheme(result.theme ?? '')
        setAiLastThemeLabel(result.themeLabel ?? '')
      } else {
        const result = await generateEmailDesign({
          prompt: promptText,
          tone,
          mode: aiMode,
          style,
          avoidTheme: avoidTheme ?? null,
          brand,
          currentBlocks: effectiveBlocks,
          currentSubject: effectiveSubject,
          currentPreheader: effectivePreheader,
          currentGlobalStyle: effectiveGlobalStyle,
          signal: controller.signal,
          onStage: (stage) => setAiStageLabel(stage),
        })

        htmlIsSourceRef.current = false
        htmlSourceRef.current = ''
        commit(result.blocks)
        setSubject(result.subject)
        setPreheader(result.preheader)
        setGlobalStyle(result.globalStyle)
        setAiLastSummary(result.summary)
        setAiLastTheme(result.theme ?? '')
        setAiLastThemeLabel(result.themeLabel ?? '')
        setAiRevealKey((k) => k + 1)
      }

      // Trigger dust-particle dissolve reveal, then clear overlay
      setAiDustPhase('dissolving')
      setAiDockState('review')
      window.setTimeout(() => {
        setAiDustPhase((curr) => (curr === 'dissolving' ? 'idle' : curr))
      }, 680)
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError'
      setAiDustPhase('idle')
      setAiDockState('prompt')
      if (!isAbort) {
        if (
          err instanceof AIEmailBuilderError &&
          (err.status === 402 || err.code === 'platform_ai_credits_exhausted')
        ) {
          toast.error('Platform AI credits exhausted. Add your own API key in Settings to continue.', {
            action: {
              label: 'AI Settings',
              onClick: () => router.push('/settings?section=ai'),
            },
            duration: 8000,
          })
        } else {
          toast.error(err instanceof Error ? err.message : 'Failed to build email with AI')
        }
      }
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null
      }
    }
  }

  const handleAICancel = () => {
    aiAbortRef.current?.abort()
    aiAbortRef.current = null
    setAiDustPhase('idle')
    setAiDockState('prompt')
  }

  const handleAIKeep = () => {
    if (aiLastRequest) {
      void api.ai
        .emailBuilderFeedback({
          outcome: 'kept',
          theme: aiLastTheme || 'auto',
          tone: aiLastRequest.tone,
          targetKind: mode === 'code' || customHtml ? 'html' : 'visual',
          summary: aiLastSummary,
          prompt: aiLastRequest.prompt,
        })
        .catch(() => {})
    }
    aiPreSnapshotRef.current = null
    setAiDockState('idle')
    toast.success('AI email design applied & saved to Brand Memory')
  }

  const handleAIDiscard = () => {
    if (aiLastRequest) {
      void api.ai
        .emailBuilderFeedback({
          outcome: 'discarded',
          theme: aiLastTheme || 'auto',
          tone: aiLastRequest.tone,
          targetKind: mode === 'code' || customHtml ? 'html' : 'visual',
          summary: aiLastSummary,
          prompt: aiLastRequest.prompt,
        })
        .catch(() => {})
    }
    const prev = aiPreSnapshotRef.current
    if (prev) {
      commit(prev.blocks)
      setSubject(prev.subject)
      setPreheader(prev.preheader)
      setGlobalStyle(prev.globalStyle)
      htmlIsSourceRef.current = prev.htmlIsSource
      htmlSourceRef.current = prev.htmlSource
      setHtmlSource(prev.htmlSource)
      setCustomHtml(prev.customHtml)
      aiPreSnapshotRef.current = null
    }
    setAiDustPhase('idle')
    setAiDockState('idle')
    toast.info('Reverted to previous email')
  }

  const handleAIRegenerate = () => {
    if (!aiLastRequest) return
    if (aiLastTheme) {
      void api.ai
        .emailBuilderFeedback({
          outcome: 'retried',
          theme: aiLastTheme,
          tone: aiLastRequest.tone,
          targetKind: mode === 'code' || customHtml ? 'html' : 'visual',
          summary: aiLastSummary,
          prompt: aiLastRequest.prompt,
        })
        .catch(() => {})
    }
    const isRefineRetry = aiLastRequest.mode === 'refine' && Boolean(aiPreSnapshotRef.current)
    void handleAIGenerate(
      aiLastRequest.prompt,
      aiLastRequest.tone,
      aiLastRequest.mode,
      aiLastRequest.style,
      isRefineRetry ? null : aiLastTheme || null,
      isRefineRetry && aiPreSnapshotRef.current
        ? {
            blocks: aiPreSnapshotRef.current.blocks,
            subject: aiPreSnapshotRef.current.subject,
            preheader: aiPreSnapshotRef.current.preheader,
            globalStyle: aiPreSnapshotRef.current.globalStyle,
            htmlSource: aiPreSnapshotRef.current.htmlSource,
          }
        : null,
    )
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

  const applyImportedDesign = async (payload: {
    blocks: EmailBlock[]
    mode: 'replace' | 'append'
    subject?: string
    preheader?: string
    globalStyle?: Partial<TemplateGlobalStyle>
    html?: string
    isCustomHtml?: boolean
  }) => {
    if (payload.isCustomHtml && payload.html) {
      let nextHtml = payload.html
      if (payload.mode === 'append') {
        let baseHtml = htmlIsSourceRef.current ? htmlSourceRef.current : ''
        if (!baseHtml.trim() && blocks.length > 0) {
          try {
            const rendered = await api.templates.render({
              design: blocks,
              preheader,
              globalStyle,
              substituteTags: false,
            })
            baseHtml = rendered.html
          } catch {
            baseHtml = ''
          }
        }
        if (baseHtml.trim()) {
          const bodyCloseIdx = baseHtml.toLowerCase().lastIndexOf('</body>')
          nextHtml =
            bodyCloseIdx >= 0
              ? `${baseHtml.slice(0, bodyCloseIdx)}\n${payload.html}\n${baseHtml.slice(bodyCloseIdx)}`
              : `${baseHtml}\n${payload.html}`
        }
      }
      blockHtmlRef.current = ''
      htmlSourceRef.current = nextHtml
      htmlIsSourceRef.current = true
      renderTokenRef.current += 1
      setHtmlSource(nextHtml)
      setCustomHtml(true)
      setMode('visual')
      if (payload.mode === 'replace') {
        if (payload.subject && !subject.trim()) setSubject(payload.subject)
        if (payload.preheader && !preheader.trim()) setPreheader(payload.preheader)
      }
      return
    }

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
        setGlobalStyle((cur) => {
          const nextFont =
            resolveEmailFontStack(payload.globalStyle?.fontFamily) || cur.fontFamily
          const nextHeading =
            resolveEmailFontStack(payload.globalStyle?.headingFont) ||
            (payload.globalStyle?.fontFamily ? nextFont : cur.headingFont || nextFont)
          return {
            ...cur,
            ...payload.globalStyle,
            fontFamily: nextFont,
            headingFont: nextHeading,
          }
        })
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
    const brandFont = resolveEmailFontStack(brand.font) || globalStyle.fontFamily
    const brandColor = brand.brandColor || '#4f46e5'
    const nextStyle: TemplateGlobalStyle = {
      ...globalStyle,
      fontFamily: brandFont,
      headingFont: brandFont,
      linkColor: brandColor,
      buttonBg: brandColor,
    }
    setGlobalStyle(nextStyle)
    const cleared = clearBlockFontsInTree(blocks, 'all')
    commit(
      cleared.map((block) => {
        if (block.type === 'logo') {
          return {
            ...block,
            color: brandColor,
            image: brand.logoUrl || block.image,
          }
        }
        if (block.type === 'button') {
          return { ...block, bg: brandColor, borderColor: brandColor }
        }
        if (block.type === 'banner' && block.bannerMeta) {
          return {
            ...block,
            bannerMeta: { ...block.bannerMeta, accentColor: brandColor },
          }
        }
        return block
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
    const result = templateRef.current
      ? await api.templates.test(templateRef.current, [email])
      : await api.campaigns.test(idRef.current!, [email])
    toast.success(`Test sent to ${result.affected} address`)
    setDialog(null)
  }

  const selectedAudienceTags =
    audienceMode === 'all' || audienceMode === 'segment'
      ? []
      : audienceMode === 'tags'
        ? pickedTags
        : forms.find((form) => form.id === pickedForm)?.tags ?? []

  useEffect(() => {
    if (dialog !== 'schedule' && dialog !== 'send') return
    api.contacts.tags().then(setTagOptions).catch(() => setTagOptions([]))
    api.segments.list().then(setSegments).catch(() => setSegments([]))
    api.forms.list().then(setForms).catch(() => setForms([]))
  }, [dialog])

  useEffect(() => {
    if (dialog !== 'schedule' && dialog !== 'send') return
    if (audienceMode === 'segment' && !pickedSegment) {
      setRecipientCount(0)
      return
    }
    if (audienceMode !== 'all' && audienceMode !== 'segment' && selectedAudienceTags.length === 0) {
      setRecipientCount(0)
      return
    }
    let active = true
    api.campaigns
      .estimate(
        selectedAudienceTags,
        audienceMode === 'segment' ? pickedSegment : null,
      )
      .then((result) => {
        if (active) setRecipientCount(result.recipients)
      })
      .catch(() => {
        if (active) setRecipientCount(null)
      })
    return () => {
      active = false
    }
  }, [dialog, audienceMode, pickedSegment, pickedTags, pickedForm, forms])

  const runSchedule = async (date: string, time: string) => {
    if (!subject.trim()) throw new Error('Add a subject before scheduling')
    const segment = segments.find((item) => item.id === pickedSegment)
    if (audienceMode === 'segment' && !pickedSegment) {
      throw new Error('Choose a list or segment')
    }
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
        : audienceMode === 'segment'
          ? `List: ${segment?.name || 'Selected segment'}`
          : audienceMode === 'form'
            ? form?.name || 'Form subscribers'
            : pickedTags.join(', ')
    await api.campaigns.update(idRef.current!, {
      audience,
      audienceTags: selectedAudienceTags,
      segmentId: audienceMode === 'segment' ? pickedSegment : null,
    })
    const scheduledAt = new Date(`${date}T${time}`).toISOString()
    const saved = await api.campaigns.schedule(idRef.current!, scheduledAt)
    setStatus(saved.status)
    toast.success(`Scheduled for ${saved.recipients ?? recipientCount ?? 0} subscribers`)
    setDialog(null)
  }

  const runSendNow = async () => {
    if (!subject.trim()) throw new Error('Add a subject before sending')
    const segment = segments.find((item) => item.id === pickedSegment)
    if (audienceMode === 'segment' && !pickedSegment) {
      throw new Error('Choose a list or segment')
    }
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
        : audienceMode === 'segment'
          ? `List: ${segment?.name || 'Selected segment'}`
          : audienceMode === 'form'
            ? form?.name || 'Form subscribers'
            : pickedTags.join(', ')
    await api.campaigns.update(idRef.current!, {
      audience,
      audienceTags: selectedAudienceTags,
      segmentId: audienceMode === 'segment' ? pickedSegment : null,
    })
    const saved = await api.campaigns.send(idRef.current!)
    setStatus(saved.status)
    toast.success(`Sending campaign to ${saved.recipients ?? recipientCount ?? 0} subscribers`)
    setDialog(null)
  }

  const saveTemplate = async () => {
    const fromCode = htmlIsSourceRef.current
    if (fromCode && !htmlSourceRef.current.trim()) throw new Error('Add HTML before saving this template')
    await persist()
    const desiredName = templateName.trim() || name
    const existingList = await api.templates.list().catch(() => [])
    const matchedByName = existingList.find(
      (t) => t.name.trim().toLowerCase() === desiredName.toLowerCase(),
    )
    const targetId = matchedByName?.id ?? (sourceTemplateId && !templateName.trim() ? sourceTemplateId : null)

    if (targetId) {
      await api.templates.update(targetId, {
        name: desiredName,
        category: templateCategory,
        subject,
        preheader,
        globalStyle,
        ...(fromCode ? { html: htmlSourceRef.current, design: [] } : { design: blocks }),
      })
      setSourceTemplateId(targetId)
      toast.success('Template updated')
    } else {
      const created = await api.templates.create({
        name: desiredName,
        category: templateCategory,
        subject,
        preheader,
        globalStyle,
        ...(fromCode ? { html: htmlSourceRef.current, design: [] } : { design: blocks }),
      })
      setSourceTemplateId(created.id)
      toast.success('Template saved')
    }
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

  const toggleDetails = () => {
    setShowDetails((prev) => {
      const next = !prev
      try {
        localStorage.setItem('zozomarket:builder-show-details', String(next))
      } catch {}
      return next
    })
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem('zozomarket:builder-show-details')
      if (saved === 'true') setShowDetails(true)
    } catch {}
  }, [])

  const showPreview = async (contactId: string) => {
    setPreviewContact(contactId)
    const contact = contacts.find((item) => item.id === contactId)
    const variables = contactVariables(contact)
    if (mode === 'code' || htmlIsSourceRef.current) {
      setPreviewHtml(applyMergeTags(htmlSourceRef.current, variables))
      return
    }
    try {
      const rendered = await api.templates.render({
        design: blocks,
        preheader,
        globalStyle,
        variables,
      })
      setPreviewHtml(rendered.html)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not render email preview')
    }
  }

  return (
    <div className="-mx-4 -my-6 flex min-h-[calc(100dvh-4rem)] flex-col md:-mx-8 md:-my-8 lg:h-[calc(100dvh-4rem)] lg:max-h-[calc(100dvh-4rem)] lg:overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-background px-4 py-2.5">
        <Button
          variant="ghost"
          size="sm"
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
          className="h-8 w-40 font-medium sm:w-52"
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

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant={showDetails ? 'secondary' : 'outline'}
            size="sm"
            aria-expanded={showDetails}
            onClick={toggleDetails}
            className="h-8 gap-1.5 px-2.5 text-xs"
            title={
              showDetails
                ? 'Hide subject & sender details'
                : subject.trim()
                  ? `Subject: ${subject}`
                  : 'Show subject & sender details'
            }
          >
            {!showDetails && !subject.trim() && (
              <span className="inline-block size-1.5 rounded-full bg-primary" aria-hidden />
            )}
            <span>{showDetails ? 'Hide details' : 'Details'}</span>
            {showDetails ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Undo"
            disabled={readOnly || mode === 'code' || customHtml || index === 0}
            onClick={() => setIndex((current) => current - 1)}
          >
            <Undo2 />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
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
            onClick={() => {
              setImportInitialTab('Starter Presets')
              setDialog('import')
            }}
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
                setTemplateName((prev) => prev || name)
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
          <Button variant="outline" disabled={readOnly} onClick={() => setDialog('test')}>
            Send Test
          </Button>
          {!templateParam && (
            <>
              <Button variant="outline" disabled={readOnly} onClick={() => setDialog('schedule')}>
                Schedule
              </Button>
              <Button variant="outline" disabled={readOnly} onClick={() => setDialog('send')}>
                Send now
              </Button>
            </>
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

      {showDetails && (
        <div className="shrink-0 space-y-2.5 border-b border-border bg-background px-4 py-2.5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Subject">
              <div className="flex items-center gap-2">
                <Input
                  ref={subjectRef}
                  aria-label="Subject"
                  placeholder="Write an engaging email subject…"
                  value={subject}
                  disabled={readOnly}
                  onChange={(event) => setSubject(event.target.value)}
                  className="h-8 min-w-0 flex-1 text-sm"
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
                placeholder="Short preview text shown beside the subject line…"
                value={preheader}
                disabled={readOnly}
                onChange={(event) => setPreheader(event.target.value)}
                className="h-8 text-sm"
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="From name">
              <Input
                aria-label="From name"
                value={fromName}
                disabled={readOnly}
                onChange={(event) => setFromName(event.target.value)}
                className="h-8 text-sm"
              />
            </Field>
            <Field label="From email">
              <Input
                aria-label="From email"
                type="email"
                value={fromEmail}
                disabled={readOnly}
                onChange={(event) => setFromEmail(event.target.value)}
                className="h-8 text-sm"
              />
            </Field>
            <Field label="Reply-to">
              <Input
                aria-label="Reply-to"
                type="email"
                value={replyTo}
                disabled={readOnly}
                onChange={(event) => setReplyTo(event.target.value)}
                className="h-8 text-sm"
              />
            </Field>
          </div>
        </div>
      )}

      {mode === 'code' ? (
        <section
          aria-label="HTML code"
          className="relative flex min-h-0 flex-1 flex-col gap-3 overflow-hidden bg-background p-4"
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              This HTML is what gets sent. Merge tags like {'{{first_name}}'} are replaced with each recipient&apos;s real info when sent.
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={readOnly || !htmlSource.trim()}
                onClick={() => {
                  editHtml(formatHtmlCode(htmlSourceRef.current))
                  toast.success('HTML formatted')
                }}
                className="h-8 gap-1.5 text-xs"
              >
                <Code2 className="size-3.5" />
                Format HTML
              </Button>
              <MergeTagButton
                disabled={readOnly}
                onInsert={(tag) =>
                  editHtml(insertAtCursor(codeTextareaRef.current, tag, htmlSourceRef.current))
                }
              />
            </div>
          </div>
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg">
            <AIEmailDustOverlay
              phase={aiDustPhase}
              stageLabel={aiStageLabel}
              onCancel={handleAICancel}
            />
            <Textarea
              ref={codeTextareaRef}
              aria-label="HTML code"
              spellCheck={false}
              value={htmlSource}
              disabled={readOnly}
              onChange={(event) => editHtml(event.target.value)}
              style={{ tabSize: 2 }}
              className="min-h-0 flex-1 resize-none pb-20 font-mono text-xs leading-relaxed"
            />
          </div>
          {!readOnly && (
            <AIEmailBuilderDock
              dockState={aiDockState}
              targetKind="html"
              hasExistingContent={Boolean(htmlSource.trim())}
              defaultMode={hasMeaningfulHtml ? 'refine' : 'create'}
              lastPrompt={aiLastRequest?.prompt ?? ''}
              lastSummary={aiLastSummary}
              lastThemeLabel={aiLastThemeLabel}
              onOpenPrompt={() => setAiDockState('prompt')}
              onClose={() => setAiDockState(aiPreSnapshotRef.current ? 'review' : 'idle')}
              onGenerate={(p, t, m, s) => void handleAIGenerate(p, t, m, s)}
              onKeep={handleAIKeep}
              onRegenerate={handleAIRegenerate}
              onDiscard={handleAIDiscard}
            />
          )}
        </section>
      ) : customHtml ? (
        <section
          aria-label="HTML preview"
          className="relative flex min-h-0 flex-1 flex-col gap-3 overflow-hidden bg-muted p-4 pb-20"
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              This preview is the HTML from Code. Switch back to Code and the same HTML is still there.
            </p>
            <Button variant="outline" disabled={readOnly} onClick={useBlocks}>
              Use the previous blocks
            </Button>
          </div>
          <div
            className={cn(
              'relative mx-auto min-h-0 w-full flex-1 overflow-hidden rounded-lg border border-border bg-white',
              device === 'Desktop' ? 'max-w-6xl' : 'max-w-[440px]',
            )}
          >
            <AIEmailDustOverlay
              phase={aiDustPhase}
              stageLabel={aiStageLabel}
              onCancel={handleAICancel}
            />
            <iframe
              key={`${htmlSource}-${showSampleTags}`}
              title="HTML preview"
              sandbox=""
              srcDoc={showSampleTags ? applySampleTags(htmlSource) : htmlSource}
              className="h-full min-h-[420px] w-full bg-white"
            />
          </div>
          {!readOnly && (
            <AIEmailBuilderDock
              dockState={aiDockState}
              targetKind="html"
              hasExistingContent={Boolean(htmlSource.trim())}
              defaultMode={hasMeaningfulHtml ? 'refine' : 'create'}
              lastPrompt={aiLastRequest?.prompt ?? ''}
              lastSummary={aiLastSummary}
              lastThemeLabel={aiLastThemeLabel}
              onOpenPrompt={() => setAiDockState('prompt')}
              onClose={() => setAiDockState(aiPreSnapshotRef.current ? 'review' : 'idle')}
              onGenerate={(p, t, m, s) => void handleAIGenerate(p, t, m, s)}
              onKeep={handleAIKeep}
              onRegenerate={handleAIRegenerate}
              onDiscard={handleAIDiscard}
            />
          )}
        </section>
      ) : (
        <div
          ref={workspaceRef}
          style={
            {
              '--builder-left-w': `${leftWidth}px`,
              '--builder-right-w': `${rightWidth}px`,
            } as React.CSSProperties
          }
          className={cn(
            'grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[var(--builder-left-w)_auto_minmax(0,1fr)_auto_var(--builder-right-w)] lg:overflow-hidden',
            resizingSide && 'cursor-col-resize select-none',
          )}
        >
          <aside
            aria-label="Builder toolkit"
            className="flex min-h-0 flex-col border-b border-border bg-background lg:h-full lg:overflow-hidden lg:border-b-0"
          >
            <div className="shrink-0 p-3 pb-2">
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
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-4">
              {leftTab === 'blocks' && (
                <div
                  className={cn(
                    'grid grid-cols-3 gap-2',
                    leftWidth >= 330
                      ? 'lg:grid-cols-3'
                      : leftWidth < 215
                        ? 'lg:grid-cols-1'
                        : 'lg:grid-cols-2',
                  )}
                >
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
                <div className="flex flex-col gap-3.5">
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
                  <Palette className="size-3.5 text-muted-foreground" /> Apply Brand Defaults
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
                      value={
                        resolveEmailFontStack(globalStyle.fontFamily) ||
                        EMAIL_FONT_OPTIONS[0].value
                      }
                      onChange={(fontFamily) => {
                        setGlobalStyle((g) => ({ ...g, fontFamily }))
                        commit(clearBlockFontsInTree(blocks, 'body'))
                      }}
                      options={withDynamicFontOption(
                        EMAIL_FONT_OPTIONS,
                        globalStyle.fontFamily,
                      )}
                      className="h-8 w-full text-xs"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium">Heading font</span>
                    <NativeSelect
                      label="Heading font"
                      value={
                        resolveEmailFontStack(
                          globalStyle.headingFont || globalStyle.fontFamily,
                        ) || EMAIL_FONT_OPTIONS[0].value
                      }
                      onChange={(headingFont) => {
                        setGlobalStyle((g) => ({ ...g, headingFont }))
                        commit(clearBlockFontsInTree(blocks, 'heading'))
                      }}
                      options={withDynamicFontOption(
                        EMAIL_FONT_OPTIONS,
                        globalStyle.headingFont || globalStyle.fontFamily,
                      )}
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
              <div className="flex flex-col gap-5 pb-2">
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
                      className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3 text-left transition-colors hover:border-primary hover:bg-primary/5 disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{section.name}</span>
                        <span className="shrink-0 rounded-md border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {section.cols}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        {section.description}
                      </p>
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-2.5 border-t border-border pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Starter Templates
                    </span>
                    <span className="text-[10px] font-medium text-muted-foreground tabular-nums">
                      {starterLayouts.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={readOnly}
                      onClick={() => {
                        setImportInitialTab('Starter Presets')
                        setDialog('import')
                      }}
                      className="h-8 gap-1 px-2 text-[11px]"
                    >
                      <LayoutTemplate className="size-3" />
                      Browse gallery
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={readOnly}
                      onClick={() => {
                        setImportInitialTab('Saved Templates')
                        setDialog('import')
                      }}
                      className="h-8 px-2 text-[11px]"
                    >
                      Saved templates
                    </Button>
                  </div>
                  <div className="flex flex-col gap-2">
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
                            globalStyle: layout.globalStyle(brand),
                          })
                        }
                        className="flex items-start gap-2.5 rounded-lg border border-border bg-card p-2.5 text-left transition-colors hover:border-primary hover:bg-primary/5 disabled:opacity-50"
                      >
                        <img
                          src={layout.thumbnail}
                          alt=""
                          loading="lazy"
                          className="h-12 w-10 shrink-0 rounded-md border border-border bg-muted/30 object-cover object-top"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-foreground">
                            {layout.name}
                          </span>
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                            {layout.description}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={readOnly}
                    onClick={() => {
                      setImportInitialTab('Saved Templates')
                      setDialog('import')
                    }}
                    className="mt-1 w-full text-xs"
                  >
                    Browse all saved templates…
                  </Button>
                </div>
              </div>
            )}

            {leftTab === 'media' && (
              <div className="flex flex-col gap-3">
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
                  <div
                    className={cn(
                      'grid gap-2',
                      leftWidth >= 330 ? 'grid-cols-3' : 'grid-cols-2',
                    )}
                  >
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
            </div>
          </aside>

          <PanelResizeHandle
            side="left"
            label="Resize left toolkit panel"
            value={leftWidth}
            min={MIN_LEFT_WIDTH}
            max={MAX_LEFT_WIDTH}
            defaultValue={DEFAULT_LEFT_WIDTH}
            active={resizingSide === 'left'}
            onResize={updateLeftPanelWidth}
            onDragStateChange={(dragging) => setResizingSide(dragging ? 'left' : null)}
          />

          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col lg:h-full">
            <section
              aria-label="Email canvas"
              className="min-h-0 min-w-0 flex-1 overflow-x-auto overflow-y-auto p-4 pb-24 transition-colors lg:h-full lg:p-6 lg:pb-24"
              style={{ backgroundColor: globalStyle.outerBg }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => onDrop(event, blocks.length)}
            >
              <div
                className="relative mx-auto overflow-hidden border border-border shadow-xs transition-all"
                style={{
                  maxWidth: device === 'Desktop' ? `${globalStyle.contentWidth}px` : '375px',
                  backgroundColor: globalStyle.contentBg,
                  fontFamily:
                    resolveEmailFontStack(globalStyle.fontFamily) || EMAIL_FONT_OPTIONS[0].value,
                  borderRadius: `${globalStyle.cardRadius}px`,
                  padding: `${globalStyle.contentPadding}px`,
                }}
              >
                <AIEmailDustOverlay
                  phase={aiDustPhase}
                  stageLabel={aiStageLabel}
                  onCancel={handleAICancel}
                />

                {blocks.map((block, blockIndex) => (
                  <div
                    key={`${aiRevealKey}-${block.id}`}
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
                    style={
                      aiRevealKey > 0
                        ? { animationDelay: `${Math.min(blockIndex * 55, 360)}ms` }
                        : undefined
                    }
                    className={cn(
                      'relative cursor-pointer outline-2 -outline-offset-2 outline-transparent hover:outline-primary/40 focus-visible:outline-ring',
                      block.id === selectedId && 'outline-primary',
                      aiRevealKey > 0 && 'animate-ai-materialize',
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

            {!readOnly && (
              <AIEmailBuilderDock
                dockState={aiDockState}
                hasExistingContent={blocks.length > 0}
                defaultMode={hasMeaningfulBlocks ? 'refine' : 'create'}
                lastPrompt={aiLastRequest?.prompt ?? ''}
                lastSummary={aiLastSummary}
                lastThemeLabel={aiLastThemeLabel}
                onOpenPrompt={() => setAiDockState('prompt')}
                onClose={() => setAiDockState(aiPreSnapshotRef.current ? 'review' : 'idle')}
                onGenerate={(p, t, m, s) => void handleAIGenerate(p, t, m, s)}
                onKeep={handleAIKeep}
                onRegenerate={handleAIRegenerate}
                onDiscard={handleAIDiscard}
              />
            )}
          </div>

          <PanelResizeHandle
            side="right"
            label="Resize right block settings panel"
            value={rightWidth}
            min={MIN_RIGHT_WIDTH}
            max={MAX_RIGHT_WIDTH}
            defaultValue={DEFAULT_RIGHT_WIDTH}
            active={resizingSide === 'right'}
            onResize={updateRightPanelWidth}
            onDragStateChange={(dragging) => setResizingSide(dragging ? 'right' : null)}
          />

          <aside
            aria-label="Block settings"
            className="flex min-h-0 flex-col gap-6 border-t border-border bg-background p-4 lg:h-full lg:overflow-y-auto lg:border-t-0"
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
              onMediaUploaded={(asset) =>
                setLibrary((prev) => [asset, ...prev.filter((item) => item.id !== asset.id)])
              }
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
        initialTab={importInitialTab}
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
                  ['segment', 'List or segment'],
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
            {audienceMode === 'segment' && (
              <Field label="List or segment">
                <SegmentSelect
                  segments={segments}
                  value={pickedSegment}
                  onChange={(segId) => setPickedSegment(segId)}
                  placeholder="Choose a list or segment…"
                />
                {segments.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    No lists or segments yet.{' '}
                    <Link href="/contacts/lists" className="font-medium text-primary underline">
                      Create one in Lists &amp; Segments
                    </Link>
                    .
                  </p>
                )}
              </Field>
            )}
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

      <Dialog open={dialog === 'send'} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              runSendNow().catch((err: Error) => toast.error(err.message))
            }}
          >
            <DialogHeader>
              <DialogTitle>Send campaign now</DialogTitle>
              <DialogDescription>
                Choose who receives this email and dispatch it immediately.
              </DialogDescription>
            </DialogHeader>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium">Audience</legend>
              {(
                [
                  ['all', 'All subscribers'],
                  ['segment', 'List or segment'],
                  ['tags', 'Contact tags'],
                  ['form', 'Form or landing page'],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="sendAudienceMode"
                    checked={audienceMode === value}
                    onChange={() => setAudienceMode(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            {audienceMode === 'segment' && (
              <Field label="List or segment">
                <SegmentSelect
                  segments={segments}
                  value={pickedSegment}
                  onChange={(segId) => setPickedSegment(segId)}
                  placeholder="Choose a list or segment…"
                />
              </Field>
            )}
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
                : `${recipientCount} subscribed contact${recipientCount === 1 ? '' : 's'} will receive this email immediately.`}
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit">Send now</Button>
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

function PanelResizeHandle({
  side,
  label,
  value,
  min,
  max,
  defaultValue,
  active,
  onResize,
  onDragStateChange,
}: {
  side: 'left' | 'right'
  label: string
  value: number
  min: number
  max: number
  defaultValue: number
  active: boolean
  onResize: (nextWidth: number) => void
  onDragStateChange: (dragging: boolean) => void
}) {
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null)

  const finishDrag = () => {
    if (!dragRef.current) return
    dragRef.current = null
    onDragStateChange(false)
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title={`${label} — drag to resize, double-click to reset`}
      onDoubleClick={() => onResize(defaultValue)}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        dragRef.current = { startX: event.clientX, startWidth: value }
        onDragStateChange(true)
      }}
      onPointerMove={(event) => {
        if (!dragRef.current) return
        const delta = event.clientX - dragRef.current.startX
        const nextWidth =
          side === 'left'
            ? dragRef.current.startWidth + delta
            : dragRef.current.startWidth - delta
        onResize(nextWidth)
      }}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onLostPointerCapture={finishDrag}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 32 : 16
        if (event.key === 'ArrowRight') {
          event.preventDefault()
          onResize(side === 'left' ? value + step : value - step)
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault()
          onResize(side === 'left' ? value - step : value + step)
        } else if (event.key === 'Home') {
          event.preventDefault()
          onResize(min)
        } else if (event.key === 'End') {
          event.preventDefault()
          onResize(max)
        } else if (event.key === 'Enter') {
          event.preventDefault()
          onResize(defaultValue)
        }
      }}
      className="group relative z-20 -mx-1 hidden w-2 shrink-0 cursor-col-resize touch-none select-none items-center justify-center focus-visible:outline-none lg:flex"
    >
      <div
        className={cn(
          'h-full w-px transition-colors',
          active
            ? 'w-0.5 bg-primary'
            : 'bg-border group-hover:w-0.5 group-hover:bg-primary/70 group-focus-visible:w-0.5 group-focus-visible:bg-primary',
        )}
      />
      <div
        className={cn(
          'pointer-events-none absolute flex h-8 w-3 items-center justify-center rounded-full border bg-background shadow-2xs transition-all',
          active
            ? 'scale-105 border-primary text-primary opacity-100'
            : 'border-border text-muted-foreground opacity-75 group-hover:border-primary/70 group-hover:text-primary group-hover:opacity-100 group-focus-visible:border-primary group-focus-visible:text-primary group-focus-visible:opacity-100',
        )}
      >
        <GripVertical className="size-3" />
      </div>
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
