'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowUp,
  Compass,
  History,
  KeyRound,
  Maximize2,
  MessageSquare,
  Minimize2,
  Settings2,
  Sparkles,
  Square,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { loadUser, type SessionUser } from '@/lib/session'
import { cn } from '@/lib/utils'
import { AssistantMessage } from './assistant-message'
import { useAssistant } from './assistant-provider'

const MAX_PROMPT_WORDS = 150

function countWords(text: string): number {
  const trimmed = text.trim()
  return trimmed ? trimmed.split(/\s+/).length : 0
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const mins = Math.max(0, Math.floor(diffMs / 60000))
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

function AssistantPanelInner({ onMobileNavigate }: { onMobileNavigate?: () => void }) {
  const {
    isWide,
    scope,
    pageContext,
    threads,
    activeThreadId,
    messages,
    isStreaming,
    aiSettings,
    creditsExhaustedError,
    switchingKey,
    close,
    toggleWide,
    setScope,
    sendMessage,
    regenerateFromMessage,
    stopStreaming,
    startNewThread,
    selectThread,
    deleteThread,
    submitFeedback,
    switchToOwnKey,
  } = useAssistant()

  const [input, setInput] = useState('')
  const [user, setUser] = useState<SessionUser | null>(null)
  const feedEndRef = useRef<HTMLDivElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    setUser(loadUser())
  }, [])

  // Auto-scroll to latest message while streaming or sending
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth', block: 'end' })
  }, [messages, isStreaming])

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [input])

  const firstName = (user?.name || '').trim().split(' ')[0] || 'there'
  const wordCount = countWords(input)
  const isOverWordLimit = wordCount > MAX_PROMPT_WORDS

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || isStreaming || isOverWordLimit) return
    setInput('')
    await sendMessage(trimmed)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSubmit()
    }
  }

  const handleStarterClick = async (prompt: string) => {
    if (isStreaming) return
    await sendMessage(prompt)
  }

  return (
    <div className="flex h-full flex-col bg-card text-card-foreground">
      {/* Header */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background p-1 shadow-2xs dark:bg-muted/40">
            <img
              src="/zozo-ai-icon.png"
              alt="Zozo AI"
              className="size-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-sm font-semibold text-foreground">Zozo AI</h2>
              <span className="rounded-full border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                Assistant
              </span>
            </div>
            <p className="truncate text-[11px] text-muted-foreground">Platform guide & troubleshooting</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {/* Thread History */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Conversation history"
                  title="Conversation history"
                  className="cursor-pointer text-muted-foreground hover:text-foreground"
                />
              }
            >
              <History className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="flex items-center justify-between">
                  <span>Recent chats</span>
                  <span className="text-[11px] font-normal text-muted-foreground">{threads.length}</span>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              {threads.length === 0 ? (
                <div className="px-2.5 py-4 text-center text-xs text-muted-foreground">
                  No previous conversations yet.
                </div>
              ) : (
                <div className="assistant-scroll max-h-64 overflow-y-auto">
                  {threads.map((thread) => {
                    const active = thread.id === activeThreadId
                    return (
                      <DropdownMenuItem
                        key={thread.id}
                        onClick={() => selectThread(thread.id)}
                        className={cn(
                          'flex items-center justify-between gap-2 py-2',
                          active && 'bg-accent/70 font-medium',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" />
                          <div className="min-w-0">
                            <p className="truncate text-xs">{thread.title}</p>
                            <p className="text-[10px] text-muted-foreground">
                              {formatRelativeTime(thread.updatedAt)} · {thread.messages.length} msgs
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete conversation ${thread.title}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteThread(thread.id)
                          }}
                          className="shrink-0 rounded p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </DropdownMenuItem>
                    )
                  })}
                </div>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* New Chat */}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={startNewThread}
            aria-label="New conversation"
            title="New chat"
            className="cursor-pointer text-muted-foreground hover:text-foreground"
          >
            <SquarePen className="size-4" />
          </Button>

          {/* Expand/Compact Width (Desktop only) */}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={toggleWide}
            aria-label={isWide ? 'Use compact panel width' : 'Expand panel width'}
            title={isWide ? 'Compact width' : 'Expand width'}
            className="hidden cursor-pointer text-muted-foreground hover:text-foreground lg:inline-flex"
          >
            {isWide ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </Button>

          {/* Close */}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={close}
            aria-label="Close Zozo AI Assistant"
            title="Close (Ctrl+J)"
            className="cursor-pointer text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      {/* Active Page Context Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/80 bg-muted/40 px-4 py-2">
        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Compass className="size-3.5 shrink-0 text-brand-pine" />
          <span className="truncate">
            Viewing: <span className="font-medium text-foreground">{pageContext.label}</span>
          </span>
        </div>

        <div
          role="group"
          aria-label="Assistant context scope"
          className="flex shrink-0 items-center rounded-md border border-border bg-background p-0.5 text-[11px]"
        >
          <button
            type="button"
            onClick={() => setScope('page')}
            className={cn(
              'cursor-pointer rounded px-2 py-0.5 font-medium transition-colors',
              scope === 'page'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            This page
          </button>
          <button
            type="button"
            onClick={() => setScope('platform')}
            className={cn(
              'cursor-pointer rounded px-2 py-0.5 font-medium transition-colors',
              scope === 'platform'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            All platform
          </button>
        </div>
      </div>

      {/* Message Feed / Welcome State */}
      <div className="assistant-scroll flex-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col justify-between gap-6 py-2">
            <div className="space-y-4">
              <div className="rounded-xl border border-brand-peach-border bg-brand-peach/70 p-4 dark:border-primary/25 dark:bg-primary/10">
                <div className="mb-2 flex items-center gap-2">
                  <img
                    src="/zozo-ai-icon.png"
                    alt="Zozo AI"
                    className="size-5 shrink-0 object-contain"
                  />
                  <p className="text-sm font-semibold text-foreground">Hi {firstName}, how can I help?</p>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Ask me how to use any ZozoMarket feature, troubleshoot campaigns or AWS SES setup, or jump straight
                  to the right settings.
                </p>
              </div>

              <div className="space-y-2">
                <p className="px-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Suggested for {pageContext.label}
                </p>
                <div className="grid gap-2">
                  {pageContext.suggestedPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleStarterClick(prompt)}
                      className="group flex w-full cursor-pointer items-start justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2.5 text-left text-xs leading-relaxed text-foreground transition-all hover:border-primary/50 hover:bg-muted/50"
                    >
                      <span>{prompt}</span>
                      <ArrowUp className="mt-0.5 size-3.5 shrink-0 rotate-45 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
              Tip: Press <kbd className="rounded border border-border bg-background px-1 py-0.5 font-mono text-[10px]">Ctrl</kbd> +{' '}
              <kbd className="rounded border border-border bg-background px-1 py-0.5 font-mono text-[10px]">J</kbd> anytime to open or hide Zozo AI.
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => (
              <AssistantMessage
                key={msg.id}
                message={msg}
                isStreaming={isStreaming}
                onFeedback={submitFeedback}
                onRegenerate={(id) => void regenerateFromMessage(id)}
                onNavigate={onMobileNavigate}
              />
            ))}
            <div ref={feedEndRef} />
          </div>
        )}
      </div>

      {/* Composer Footer */}
      <div className="shrink-0 border-t border-border bg-card p-3">
        {/* Platform Credits Exhausted Callout */}
        {aiSettings &&
          aiSettings.keySource === 'platform' &&
          (aiSettings.creditsExhausted || creditsExhaustedError) && (
            <div className="mb-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
              <div className="flex items-start gap-2 text-amber-800 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <p className="font-semibold">Platform AI credits exhausted</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed opacity-90">
                      {aiSettings.hasOwnKey
                        ? 'Switch to your saved personal API key to keep chatting right away.'
                        : 'Add your own Gemini, OpenAI, or Anthropic API key in Settings to continue.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {aiSettings.hasOwnKey ? (
                      <>
                        <Button
                          type="button"
                          size="xs"
                          disabled={switchingKey}
                          onClick={() => void switchToOwnKey()}
                          className="cursor-pointer gap-1"
                        >
                          <KeyRound className="size-3" />
                          {switchingKey ? 'Switching…' : 'Switch to My API Key'}
                        </Button>
                        <Link
                          href="/settings?section=ai"
                          onClick={onMobileNavigate}
                          className="text-[11px] font-medium underline underline-offset-2 hover:opacity-80"
                        >
                          AI Settings
                        </Link>
                      </>
                    ) : (
                      <Link
                        href="/settings?section=ai"
                        onClick={onMobileNavigate}
                        className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:bg-primary/90"
                      >
                        <KeyRound className="size-3" />
                        Add API Key in Settings
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* Active Credits / Key Source Strip */}
        {aiSettings && (
          <div className="mb-2 flex items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
            <div className="flex min-w-0 items-center gap-1.5 truncate">
              {aiSettings.keySource === 'byok' ? (
                <>
                  <KeyRound className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="truncate font-medium text-emerald-700 dark:text-emerald-300">
                    Own Key ({(aiSettings.customProvider || aiSettings.platformProvider).toUpperCase()})
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="size-3 shrink-0 text-primary" />
                  <span className="truncate">
                    Platform Credits:{' '}
                    <span className="font-medium text-foreground">
                      {aiSettings.platformTokenLimit === 0
                        ? 'Unlimited'
                        : `${(aiSettings.remainingPlatformTokens ?? 0).toLocaleString()} left`}
                    </span>
                  </span>
                </>
              )}
            </div>
            <Link
              href="/settings?section=ai"
              onClick={onMobileNavigate}
              className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              title="Switch between Platform Credits and your own API key"
            >
              <Settings2 className="size-3" />
              Switch / Settings
            </Link>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className={cn(
            'rounded-xl border bg-background p-2 transition-all focus-within:ring-2',
            isOverWordLimit
              ? 'border-destructive focus-within:border-destructive focus-within:ring-destructive/25'
              : 'border-input focus-within:border-primary/60 focus-within:ring-ring/25',
          )}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            maxLength={1500}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              scope === 'page'
                ? `Ask about ${pageContext.label}…`
                : 'Ask anything about ZozoMarket…'
            }
            aria-label="Ask Zozo AI"
            className="assistant-scroll max-h-36 min-h-[36px] w-full resize-none bg-transparent px-1.5 py-1 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />

          <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
            <span
              className={cn(
                'text-[11px]',
                isOverWordLimit
                  ? 'font-medium text-destructive'
                  : wordCount >= 120
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-muted-foreground',
              )}
            >
              {isOverWordLimit
                ? `${wordCount} / ${MAX_PROMPT_WORDS} words — shorten your message`
                : wordCount > 0
                  ? `${wordCount} / ${MAX_PROMPT_WORDS} words`
                  : `Max ${MAX_PROMPT_WORDS} words · Enter to send`}
            </span>

            {isStreaming ? (
              <Button
                type="button"
                variant="destructive"
                size="xs"
                onClick={stopStreaming}
                className="cursor-pointer gap-1 rounded-lg px-2.5"
              >
                <Square className="size-3 fill-current" />
                Stop
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon-sm"
                disabled={!input.trim() || isOverWordLimit}
                aria-label="Send message"
                className="cursor-pointer rounded-lg"
              >
                <ArrowUp className="size-4" />
              </Button>
            )}
          </div>
        </form>

        <p className="mt-1.5 text-center text-[10px] text-muted-foreground">
          Zozo AI can make mistakes. Double-check critical sending &amp; AWS settings.
        </p>
      </div>
    </div>
  )
}

export function AssistantPanel() {
  const { isOpen, isWide, close } = useAssistant()

  if (!isOpen) return null

  return (
    <>
      {/* Desktop (lg+): Docked Push-Content Right Panel */}
      <aside
        id="zozo-ai-assistant-panel"
        aria-label="Zozo AI Platform Assistant"
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-l border-border bg-card shadow-sm transition-[width] duration-200 ease-in-out lg:flex',
          isWide ? 'w-[560px]' : 'w-[400px]',
        )}
      >
        <AssistantPanelInner />
      </aside>

      {/* Mobile & Tablet (< lg): Right-Side Overlay Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Zozo AI Platform Assistant"
        className="fixed inset-0 z-50 flex justify-end lg:hidden"
      >
        <div
          className="fixed inset-0 bg-black/25 backdrop-blur-[1px] transition-opacity"
          onClick={close}
          aria-hidden="true"
        />
        <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-xl">
          <AssistantPanelInner onMobileNavigate={close} />
        </div>
      </div>
    </>
  )
}
