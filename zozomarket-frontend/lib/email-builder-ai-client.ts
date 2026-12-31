import { API_BASE, type EmailBlock, type TemplateGlobalStyle } from '@/lib/api'
import type { Brand } from '@/lib/email-design'
import { getAccessToken } from '@/lib/session'

export type AIEmailTone = 'Friendly' | 'Professional' | 'Urgent' | 'Minimal'
export type AIEmailMode = 'create' | 'refine'
export type AIEmailStyle =
  | 'auto'
  | 'modern_colourful'
  | 'dark_luxe'
  | 'editorial'
  | 'bold_promo'
  | 'saas_modern'
  | 'warm_organic'
  | 'vibrant_event'
  | 'minimal_exec'
  | 'brand_exact'

export class AIEmailBuilderError extends Error {
  status?: number
  code?: string

  constructor(message: string, status?: number, code?: string) {
    super(message)
    this.name = 'AIEmailBuilderError'
    this.status = status
    this.code = code
  }
}

export interface AIEmailGenerateRequest {
  prompt: string
  tone: AIEmailTone
  mode: AIEmailMode
  style?: AIEmailStyle
  avoidTheme?: string | null
  brand: Partial<Brand>
  currentBlocks: EmailBlock[]
  currentSubject: string
  currentPreheader: string
  currentGlobalStyle: TemplateGlobalStyle
  signal?: AbortSignal
  onStage?: (stageLabel: string) => void
}

export interface AIEmailGenerateResult {
  subject: string
  preheader: string
  blocks: EmailBlock[]
  globalStyle: TemplateGlobalStyle
  summary: string
  theme?: string
  themeLabel?: string
  qualityScore?: number
}

export interface AIEmailHtmlRequest {
  prompt: string
  tone: AIEmailTone
  mode: AIEmailMode
  style?: AIEmailStyle
  avoidTheme?: string | null
  brand: Partial<Brand>
  currentHtml: string
  currentSubject: string
  currentPreheader: string
  signal?: AbortSignal
  onStage?: (stageLabel: string) => void
}

export interface AIEmailHtmlResult {
  subject: string
  preheader: string
  html: string
  summary: string
  theme?: string
  themeLabel?: string
  qualityScore?: number
}

const BUILD_STAGES = [
  'Understanding your brief…',
  'Structuring email layout…',
  'Writing headline & persuasive copy…',
  'Applying brand colors & finishing touches…',
]

const REFINE_STAGES = [
  'Reading your current email…',
  'Applying your requested edits & replacements…',
  'Preserving layout & card styling…',
  'Verifying updated content…',
]

const HTML_BUILD_STAGES = [
  'Understanding your HTML brief…',
  'Building responsive table layout…',
  'Inlining brand styles & merge tags…',
  'Polishing email-client compatibility…',
]

const HTML_REFINE_STAGES = [
  'Reading your current HTML…',
  'Applying your requested edits & replacements…',
  'Preserving responsive layout & styles…',
  'Verifying updated HTML…',
]

function startStageTicker(
  stages: string[],
  onStage?: (label: string) => void,
): () => void {
  if (!onStage || stages.length === 0) return () => {}
  let idx = 0
  onStage(stages[0])
  const timer = window.setInterval(() => {
    if (idx < stages.length - 1) {
      idx += 1
      onStage(stages[idx])
    }
  }, 1350)
  return () => window.clearInterval(timer)
}

async function postEmailBuilder<T>(
  path: string,
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const token = getAccessToken()
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })

  const body = (await response.json().catch(() => null)) as
    | { success?: boolean; data?: T; error?: string; detail?: string; code?: string }
    | null

  if (!response.ok || !body?.success || !body.data) {
    const message =
      body?.error || body?.detail || 'Something went wrong while building your email. Please try again.'
    throw new AIEmailBuilderError(message, response.status, body?.code)
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('zozo-ai-settings-updated'))
  }
  return body.data
}

/**
 * Generates or refines visual Email Builder blocks via FastAPI (`POST /api/v1/ai/email-builder/blocks`).
 */
export async function generateEmailDesign(
  req: AIEmailGenerateRequest,
): Promise<AIEmailGenerateResult> {
  const stopStages = startStageTicker(
    req.mode === 'refine' ? REFINE_STAGES : BUILD_STAGES,
    req.onStage,
  )
  try {
    return await postEmailBuilder<AIEmailGenerateResult>(
      '/ai/email-builder/blocks',
      {
        prompt: req.prompt,
        tone: req.tone,
        mode: req.mode,
        style: req.style ?? 'auto',
        avoidTheme: req.avoidTheme ?? null,
        currentSubject: req.currentSubject,
        currentPreheader: req.currentPreheader,
        currentBlocks: req.mode === 'refine' ? req.currentBlocks : [],
        currentGlobalStyle: req.currentGlobalStyle,
      },
      req.signal,
    )
  } finally {
    stopStages()
  }
}

/**
 * Generates or refines raw responsive email HTML via FastAPI (`POST /api/v1/ai/email-builder/html`).
 */
export async function generateEmailHtml(
  req: AIEmailHtmlRequest,
): Promise<AIEmailHtmlResult> {
  const stopStages = startStageTicker(
    req.mode === 'refine' ? HTML_REFINE_STAGES : HTML_BUILD_STAGES,
    req.onStage,
  )
  try {
    return await postEmailBuilder<AIEmailHtmlResult>(
      '/ai/email-builder/html',
      {
        prompt: req.prompt,
        tone: req.tone,
        mode: req.mode,
        style: req.style ?? 'auto',
        avoidTheme: req.avoidTheme ?? null,
        currentSubject: req.currentSubject,
        currentPreheader: req.currentPreheader,
        currentHtml: req.mode === 'refine' ? req.currentHtml : '',
      },
      req.signal,
    )
  } finally {
    stopStages()
  }
}
