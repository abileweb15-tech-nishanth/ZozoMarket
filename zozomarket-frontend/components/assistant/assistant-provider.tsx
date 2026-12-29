'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { api, type UserAISettings } from '@/lib/api'
import {
  AssistantStreamError,
  streamAssistantReply,
  type AssistantFeedback,
  type AssistantMessage,
  type AssistantThread,
} from '@/lib/assistant-client'
import { resolvePageContext, type AssistantPageContext } from '@/lib/assistant-context'
import { getAccessToken } from '@/lib/session'

const STORAGE_OPEN_KEY = 'zozo-assistant-open'
const STORAGE_WIDE_KEY = 'zozo-assistant-wide'

function makeTempId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

function deriveThreadTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim()
  if (cleaned.length <= 44) return cleaned
  return `${cleaned.slice(0, 44).trimEnd()}…`
}

export interface AssistantContextValue {
  isOpen: boolean
  isWide: boolean
  scope: 'page' | 'platform'
  pageContext: AssistantPageContext
  threads: AssistantThread[]
  activeThreadId: string | null
  activeThread: AssistantThread | null
  messages: AssistantMessage[]
  isStreaming: boolean
  aiSettings: UserAISettings | null
  creditsExhaustedError: boolean
  switchingKey: boolean
  open: () => void
  close: () => void
  toggle: () => void
  toggleWide: () => void
  setScope: (scope: 'page' | 'platform') => void
  sendMessage: (prompt: string) => Promise<void>
  regenerateFromMessage: (assistantMessageId: string) => Promise<void>
  stopStreaming: () => void
  startNewThread: () => void
  selectThread: (threadId: string) => void
  deleteThread: (threadId: string) => void
  submitFeedback: (messageId: string, feedback: AssistantFeedback) => void
  refreshAISettings: () => Promise<void>
  switchToOwnKey: () => Promise<void>
}

const AssistantContext = createContext<AssistantContextValue | undefined>(undefined)

export function AssistantProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/dashboard'
  const pageContext = useMemo(() => resolvePageContext(pathname), [pathname])

  const [isOpen, setIsOpen] = useState(false)
  const [isWide, setIsWide] = useState(false)
  const [scope, setScope] = useState<'page' | 'platform'>('page')
  const [threads, setThreads] = useState<AssistantThread[]>([])
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null)
  const [isStreaming, setIsStreaming] = useState(false)
  const [aiSettings, setAiSettings] = useState<UserAISettings | null>(null)
  const [creditsExhaustedError, setCreditsExhaustedError] = useState(false)
  const [switchingKey, setSwitchingKey] = useState(false)

  const abortRef = useRef<AbortController | null>(null)

  const refreshAISettings = useCallback(async () => {
    if (!getAccessToken()) return
    try {
      const data = await api.ai.settings()
      setAiSettings(data)
      if (!data.creditsExhausted || data.keySource === 'byok') {
        setCreditsExhaustedError(false)
      }
    } catch {
      // Ignore transient errors
    }
  }, [])

  const switchToOwnKey = useCallback(async () => {
    setSwitchingKey(true)
    try {
      const updated = await api.ai.updateSettings({ keySource: 'byok' })
      setAiSettings(updated)
      setCreditsExhaustedError(false)
      window.dispatchEvent(new Event('zozo-ai-settings-updated'))
    } finally {
      setSwitchingKey(false)
    }
  }, [])

  const refreshConversations = useCallback(async () => {
    if (!getAccessToken()) return
    try {
      const res = await api.ai.conversations({ page: 1, pageSize: 20 })
      setThreads((prev) => {
        const existingMap = new Map(prev.map((t) => [t.id, t]))
        return res.data.map((c) => {
          const prevThread = existingMap.get(c.id)
          return {
            id: c.id,
            title: c.title,
            updatedAt: c.updatedAt,
            messages: prevThread?.messages ?? [],
            loaded: prevThread?.loaded ?? false,
          }
        })
      })
    } catch {
      // Ignore transient load errors when backend is unavailable
    }
  }, [])

  // Hydrate UI preferences + server conversation list on mount
  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_OPEN_KEY) === 'true') setIsOpen(true)
      if (localStorage.getItem(STORAGE_WIDE_KEY) === 'true') setIsWide(true)
    } catch {}
    void refreshConversations()
    void refreshAISettings()
  }, [refreshConversations, refreshAISettings])

  useEffect(() => {
    const onSettingsUpdated = () => {
      void refreshAISettings()
    }
    window.addEventListener('zozo-ai-settings-updated', onSettingsUpdated)
    return () => window.removeEventListener('zozo-ai-settings-updated', onSettingsUpdated)
  }, [refreshAISettings])

  const setOpenPersisted = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setIsOpen((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next
      try {
        localStorage.setItem(STORAGE_OPEN_KEY, String(resolved))
      } catch {}
      return resolved
    })
  }, [])

  const open = useCallback(() => {
    setOpenPersisted(true)
    void refreshConversations()
    void refreshAISettings()
  }, [setOpenPersisted, refreshConversations, refreshAISettings])
  const close = useCallback(() => setOpenPersisted(false), [setOpenPersisted])
  const toggle = useCallback(() => {
    setOpenPersisted((prev) => {
      const next = !prev
      if (next) {
        void refreshConversations()
        void refreshAISettings()
      }
      return next
    })
  }, [setOpenPersisted, refreshConversations, refreshAISettings])

  const toggleWide = useCallback(() => {
    setIsWide((prev) => {
      const next = !prev
      try {
        localStorage.setItem(STORAGE_WIDE_KEY, String(next))
      } catch {}
      return next
    })
  }, [])

  // Global keyboard shortcut: Ctrl+J / Cmd+J toggles Zozo AI
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j' && !e.shiftKey && !e.altKey) {
        e.preventDefault()
        toggle()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggle])

  const stopStreaming = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
    setIsStreaming(false)
  }, [])

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [threads, activeThreadId],
  )

  const messages = useMemo(() => activeThread?.messages ?? [], [activeThread])

  const runStreamForThread = useCallback(
    async (
      localThreadId: string,
      serverConversationId: string | null,
      prompt: string,
      assistantMsgId: string,
    ) => {
      if (abortRef.current) {
        abortRef.current.abort()
      }
      const controller = new AbortController()
      abortRef.current = controller
      setIsStreaming(true)

      let currentThreadId = localThreadId

      try {
        await streamAssistantReply({
          prompt,
          conversationId: serverConversationId,
          scope,
          pageContext,
          signal: controller.signal,
          onInit: ({ conversationId, title }) => {
            if (conversationId && conversationId !== currentThreadId) {
              const oldId = currentThreadId
              currentThreadId = conversationId
              setThreads((prev) =>
                prev.map((t) => (t.id === oldId ? { ...t, id: conversationId, title, loaded: true } : t)),
              )
              setActiveThreadId((prev) => (prev === oldId ? conversationId : prev))
            }
          },
          onToken: (chunk) => {
            setThreads((prev) =>
              prev.map((t) => {
                if (t.id !== currentThreadId) return t
                return {
                  ...t,
                  updatedAt: new Date().toISOString(),
                  messages: t.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, content: m.content + chunk } : m,
                  ),
                }
              }),
            )
          },
          onMetadata: (meta) => {
            setThreads((prev) =>
              prev.map((t) => {
                if (t.id !== currentThreadId) return t
                return {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          id: meta.messageId || m.id,
                          citations: meta.citations ?? m.citations,
                          actions: meta.actions ?? m.actions,
                        }
                      : m,
                  ),
                }
              }),
            )
          },
        })

        setThreads((prev) =>
          prev.map((t) => {
            if (t.id !== currentThreadId) return t
            return {
              ...t,
              updatedAt: new Date().toISOString(),
              messages: t.messages.map((m) =>
                m.status === 'streaming' ? { ...m, status: 'complete' } : m,
              ),
            }
          }),
        )
      } catch (err) {
        const isAbort = err instanceof DOMException && err.name === 'AbortError'
        const isCreditsExhausted =
          err instanceof AssistantStreamError &&
          (err.status === 402 || err.code === 'platform_ai_credits_exhausted')
        if (isCreditsExhausted) {
          setCreditsExhaustedError(true)
        }
        const errText = err instanceof Error ? err.message : 'Unable to complete the AI response.'
        setThreads((prev) =>
          prev.map((t) => {
            if (t.id !== currentThreadId) return t
            return {
              ...t,
              messages: t.messages.map((m) =>
                m.id === assistantMsgId || m.status === 'streaming'
                  ? {
                      ...m,
                      status: isAbort ? 'stopped' : 'error',
                      content: isAbort
                        ? m.content
                        : !m.content
                          ? errText
                          : `${m.content}\n\n---\n*Response interrupted: ${errText}*`,
                    }
                  : m,
              ),
            }
          }),
        )
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
        }
        setIsStreaming(false)
        void refreshAISettings()
      }
    },
    [pageContext, scope, refreshAISettings],
  )

  const sendMessage = useCallback(
    async (rawPrompt: string) => {
      const prompt = rawPrompt.trim()
      if (!prompt || isStreaming) return

      const now = new Date().toISOString()
      const userMsg: AssistantMessage = {
        id: makeTempId('msg'),
        role: 'user',
        content: prompt,
        createdAt: now,
        pageLabel: pageContext.label,
        status: 'complete',
      }
      const assistantMsg: AssistantMessage = {
        id: makeTempId('msg'),
        role: 'assistant',
        content: '',
        createdAt: now,
        pageLabel: pageContext.label,
        status: 'streaming',
        feedback: null,
      }

      const existing = activeThreadId ? threads.find((t) => t.id === activeThreadId) : null
      let localThreadId: string
      let serverConvId: string | null = null

      if (!existing) {
        localThreadId = makeTempId('temp_thread')
        const newThread: AssistantThread = {
          id: localThreadId,
          title: deriveThreadTitle(prompt),
          updatedAt: now,
          messages: [userMsg, assistantMsg],
          loaded: true,
        }
        setThreads((prev) => [newThread, ...prev])
        setActiveThreadId(localThreadId)
      } else {
        localThreadId = existing.id
        serverConvId = existing.id.startsWith('temp_thread_') ? null : existing.id
        setThreads((prev) => {
          const updated = prev.map((t) =>
            t.id === localThreadId
              ? {
                  ...t,
                  title: t.messages.length === 0 ? deriveThreadTitle(prompt) : t.title,
                  updatedAt: now,
                  messages: [...t.messages, userMsg, assistantMsg],
                }
              : t,
          )
          const active = updated.find((t) => t.id === localThreadId)
          const rest = updated.filter((t) => t.id !== localThreadId)
          return active ? [active, ...rest] : updated
        })
      }

      await runStreamForThread(localThreadId, serverConvId, prompt, assistantMsg.id)
    },
    [activeThreadId, isStreaming, pageContext.label, runStreamForThread, threads],
  )

  const regenerateFromMessage = useCallback(
    async (assistantMessageId: string) => {
      if (isStreaming || !activeThread) return
      const idx = activeThread.messages.findIndex((m) => m.id === assistantMessageId)
      if (idx <= 0) return

      let userPrompt = ''
      for (let i = idx - 1; i >= 0; i--) {
        if (activeThread.messages[i].role === 'user') {
          userPrompt = activeThread.messages[i].content
          break
        }
      }
      if (!userPrompt) return

      const serverConvId = activeThread.id.startsWith('temp_thread_') ? null : activeThread.id
      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== activeThread.id) return t
          return {
            ...t,
            updatedAt: new Date().toISOString(),
            messages: t.messages.map((m) =>
              m.id === assistantMessageId
                ? {
                    ...m,
                    content: '',
                    citations: undefined,
                    actions: undefined,
                    feedback: null,
                    status: 'streaming',
                  }
                : m,
            ),
          }
        }),
      )

      await runStreamForThread(activeThread.id, serverConvId, userPrompt, assistantMessageId)
    },
    [activeThread, isStreaming, runStreamForThread],
  )

  const startNewThread = useCallback(() => {
    stopStreaming()
    setActiveThreadId(null)
  }, [stopStreaming])

  const selectThread = useCallback(
    (threadId: string) => {
      stopStreaming()
      setActiveThreadId(threadId)
      const found = threads.find((t) => t.id === threadId)
      if (found && !found.loaded && !threadId.startsWith('temp_thread_')) {
        void api.ai
          .conversation(threadId)
          .then((detail) => {
            setThreads((prev) =>
              prev.map((t) =>
                t.id === threadId
                  ? {
                      ...t,
                      title: detail.title,
                      updatedAt: detail.updatedAt,
                      loaded: true,
                      messages: detail.messages.map((m) => ({
                        id: m.id,
                        role: m.role,
                        content: m.content,
                        createdAt: m.createdAt,
                        pageLabel: m.pageLabel ?? undefined,
                        citations: m.citations,
                        actions: m.actions,
                        feedback: m.feedback,
                        status: m.status,
                      })),
                    }
                  : t,
              ),
            )
          })
          .catch(() => {})
      }
    },
    [stopStreaming, threads],
  )

  const deleteThread = useCallback(
    (threadId: string) => {
      if (activeThreadId === threadId) {
        stopStreaming()
      }
      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== threadId)
        if (activeThreadId === threadId) {
          setActiveThreadId(next[0]?.id ?? null)
        }
        return next
      })
      if (!threadId.startsWith('temp_thread_')) {
        void api.ai.deleteConversation(threadId).catch(() => {})
      }
    },
    [activeThreadId, stopStreaming],
  )

  const submitFeedback = useCallback(
    (messageId: string, feedback: AssistantFeedback) => {
      if (!activeThreadId) return
      let nextFeedback: AssistantFeedback = feedback
      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== activeThreadId) return t
          return {
            ...t,
            messages: t.messages.map((m) => {
              if (m.id !== messageId) return m
              nextFeedback = m.feedback === feedback ? null : feedback
              return { ...m, feedback: nextFeedback }
            }),
          }
        }),
      )
      if (!messageId.startsWith('msg_')) {
        void api.ai.feedback(messageId, nextFeedback).catch(() => {})
      }
    },
    [activeThreadId],
  )

  const value = useMemo<AssistantContextValue>(
    () => ({
      isOpen,
      isWide,
      scope,
      pageContext,
      threads,
      activeThreadId,
      activeThread,
      messages,
      isStreaming,
      aiSettings,
      creditsExhaustedError,
      switchingKey,
      open,
      close,
      toggle,
      toggleWide,
      setScope,
      sendMessage,
      regenerateFromMessage,
      stopStreaming,
      startNewThread,
      selectThread,
      deleteThread,
      submitFeedback,
      refreshAISettings,
      switchToOwnKey,
    }),
    [
      isOpen,
      isWide,
      scope,
      pageContext,
      threads,
      activeThreadId,
      activeThread,
      messages,
      isStreaming,
      open,
      close,
      toggle,
      toggleWide,
      sendMessage,
      regenerateFromMessage,
      stopStreaming,
      startNewThread,
      selectThread,
      deleteThread,
      submitFeedback,
    ],
  )

  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>
}

export function useAssistant(): AssistantContextValue {
  const context = useContext(AssistantContext)
  if (!context) {
    throw new Error('useAssistant must be used within an AssistantProvider')
  }
  return context
}
