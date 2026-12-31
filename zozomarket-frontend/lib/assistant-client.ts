import { API_BASE } from '@/lib/api'
import type { AssistantPageContext } from '@/lib/assistant-context'
import { getAccessToken } from '@/lib/session'

export class AssistantStreamError extends Error {
  status?: number
  code?: string

  constructor(message: string, status?: number, code?: string) {
    super(message)
    this.name = 'AssistantStreamError'
    this.status = status
    this.code = code
  }
}

export interface AssistantCitation {
  label: string
  href: string
  external?: boolean
}

export interface AssistantActionLink {
  label: string
  href: string
}

export type AssistantFeedback = 'up' | 'down' | null

export interface AssistantMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  pageLabel?: string
  citations?: AssistantCitation[]
  actions?: AssistantActionLink[]
  feedback?: AssistantFeedback
  status?: 'streaming' | 'complete' | 'stopped' | 'error'
}

export interface AssistantThread {
  id: string
  title: string
  updatedAt: string
  messages: AssistantMessage[]
  loaded?: boolean
}

export interface StreamAssistantParams {
  prompt: string
  conversationId?: string | null
  scope: 'page' | 'platform'
  pageContext: AssistantPageContext
  history?: AssistantMessage[]
  signal?: AbortSignal
  onInit?: (init: { conversationId: string; title: string }) => void
  onToken: (chunk: string) => void
  onMetadata?: (meta: {
    conversationId?: string
    messageId?: string | null
    citations?: AssistantCitation[]
    actions?: AssistantActionLink[]
  }) => void
}

/**
 * Streams an AI Platform Assistant response from FastAPI (`POST /api/v1/ai/assistant/chat`)
 * using Server-Sent Events (`event: meta_init | token | metadata | error | done`).
 */
export async function streamAssistantReply({
  prompt,
  conversationId,
  scope,
  pageContext,
  signal,
  onInit,
  onToken,
  onMetadata,
}: StreamAssistantParams): Promise<void> {
  const token = getAccessToken()

  const response = await fetch(`${API_BASE}/ai/assistant/chat`, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      message: prompt,
      conversationId: conversationId ?? null,
      pageKey: pageContext.pageKey,
      pageLabel: pageContext.label,
      scope,
    }),
  })

  if (!response.ok) {
    let message = 'Something went wrong. Please try again in a moment.'
    let code: string | undefined
    try {
      const body = (await response.json()) as { error?: string; detail?: string; code?: string }
      message = body.error || body.detail || message
      code = body.code
    } catch {
      // Ignore JSON parse error
    }
    throw new AssistantStreamError(message, response.status, code)
  }

  if (!response.body) {
    throw new Error('Lost connection to Zozo AI. Please try again.')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  const processBlock = (rawBlock: string) => {
    const lines = rawBlock.split(/\r?\n/)
    let eventName = 'message'
    const dataLines: string[] = []
    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim()
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim())
      }
    }
    if (dataLines.length === 0) return

    let payload: Record<string, unknown>
    try {
      payload = JSON.parse(dataLines.join('\n')) as Record<string, unknown>
    } catch {
      return
    }

    if (eventName === 'meta_init') {
      const cid = typeof payload.conversationId === 'string' ? payload.conversationId : ''
      const title = typeof payload.title === 'string' ? payload.title : 'New chat'
      if (cid) onInit?.({ conversationId: cid, title })
    } else if (eventName === 'token') {
      const text = typeof payload.text === 'string' ? payload.text : ''
      if (text) onToken(text)
    } else if (eventName === 'metadata') {
      onMetadata?.({
        conversationId: typeof payload.conversationId === 'string' ? payload.conversationId : undefined,
        messageId: typeof payload.messageId === 'string' ? payload.messageId : null,
        citations: Array.isArray(payload.citations) ? (payload.citations as AssistantCitation[]) : undefined,
        actions: Array.isArray(payload.actions) ? (payload.actions as AssistantActionLink[]) : undefined,
      })
    } else if (eventName === 'error') {
      const msg =
        typeof payload.message === 'string'
          ? payload.message
          : 'Something went wrong while generating a reply. Please try again.'
      throw new Error(msg)
    }
  }

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    let boundary = buffer.indexOf('\n\n')
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary).trim()
      buffer = buffer.slice(boundary + 2)
      if (block) {
        processBlock(block)
      }
      boundary = buffer.indexOf('\n\n')
    }
  }

  if (buffer.trim()) {
    processBlock(buffer.trim())
  }
}
