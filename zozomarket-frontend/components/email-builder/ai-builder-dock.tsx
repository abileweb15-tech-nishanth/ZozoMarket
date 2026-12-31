'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Check, RotateCcw, Undo2, Wand2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { AIEmailMode, AIEmailStyle, AIEmailTone } from '@/lib/email-builder-ai-client'
import { cn } from '@/lib/utils'

export type AIDockState = 'idle' | 'prompt' | 'building' | 'review'

const MAX_BUILDER_PROMPT_WORDS = 250

const STYLE_OPTIONS: { value: AIEmailStyle; label: string }[] = [
  { value: 'auto', label: 'Auto Style' },
  { value: 'modern_colourful', label: 'Modern Colourful' },
  { value: 'dark_luxe', label: 'Dark Luxe' },
  { value: 'editorial', label: 'Editorial' },
  { value: 'bold_promo', label: 'Bold Promo' },
  { value: 'saas_modern', label: 'SaaS Modern' },
  { value: 'warm_organic', label: 'Warm Organic' },
  { value: 'vibrant_event', label: 'Vibrant Event' },
  { value: 'minimal_exec', label: 'Minimal' },
  { value: 'brand_exact', label: 'My Brand' },
]

function countWords(text: string): number {
  const trimmed = text.trim()
  return trimmed ? trimmed.split(/\s+/).length : 0
}

const TONES: AIEmailTone[] = ['Friendly', 'Professional', 'Urgent', 'Minimal']

const CREATE_CHIPS = [
  'Weekend 25% off flash sale email',
  'Weekly curated newsletter digest',
  'Warm welcome email for new subscribers',
  'New product launch announcement',
]

const REFINE_CHIPS = [
  'Fill placeholders with specific details',
  'Make the copy shorter and clearer',
  'Replace the CTA button text',
]

const HTML_CREATE_CHIPS = [
  'Responsive 25% off weekend sale HTML email',
  'Clean weekly newsletter HTML template',
  'Minimal welcome HTML email with CTA button',
]

const HTML_REFINE_CHIPS = [
  'Fill placeholders with specific details',
  'Replace the CTA button text and color',
  'Switch the HTML template to dark theme',
]

interface AIEmailBuilderDockProps {
  dockState: AIDockState
  targetKind?: 'visual' | 'html'
  hasExistingContent: boolean
  defaultMode?: AIEmailMode
  lastPrompt: string
  lastSummary: string
  lastThemeLabel?: string
  onOpenPrompt: (mode?: AIEmailMode) => void
  onClose: () => void
  onGenerate: (prompt: string, tone: AIEmailTone, mode: AIEmailMode, style: AIEmailStyle) => void
  onKeep: () => void
  onRegenerate: () => void
  onDiscard: () => void
}

export function AIEmailBuilderDock({
  dockState,
  targetKind = 'visual',
  hasExistingContent,
  defaultMode,
  lastPrompt,
  lastSummary,
  lastThemeLabel,
  onOpenPrompt,
  onClose,
  onGenerate,
  onKeep,
  onRegenerate,
  onDiscard,
}: AIEmailBuilderDockProps) {
  const resolvedDefaultMode: AIEmailMode =
    defaultMode ?? (hasExistingContent ? 'refine' : 'create')
  const [prompt, setPrompt] = useState('')
  const [tone, setTone] = useState<AIEmailTone>('Friendly')
  const [mode, setMode] = useState<AIEmailMode>(resolvedDefaultMode)
  const [style, setStyle] = useState<AIEmailStyle>('auto')
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (!hasExistingContent && mode === 'refine') {
      setMode('create')
    }
  }, [hasExistingContent, mode])

  useEffect(() => {
    if (dockState === 'prompt') {
      setTimeout(() => textareaRef.current?.focus(), 40)
    }
  }, [dockState])

  // Auto-resize textarea cleanly (compact vertical cap)
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 76)}px`
  }, [prompt])

  // Esc closes the prompt bar
  useEffect(() => {
    if (dockState !== 'prompt') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dockState, onClose])

  if (dockState === 'building') {
    return null
  }

  const wordCount = countWords(prompt)
  const isOverWordLimit = wordCount > MAX_BUILDER_PROMPT_WORDS

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault()
    const trimmed = prompt.trim()
    if (!trimmed || isOverWordLimit) return
    onGenerate(trimmed, tone, mode, style)
    setPrompt('')
  }

  const handleChipClick = (chip: string) => {
    setPrompt(chip)
    textareaRef.current?.focus()
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-4">
      {/* Collapsed Floating AI Icon Trigger (Google Docs style) */}
      {dockState === 'idle' && (
        <button
          type="button"
          onClick={() => {
            setMode(resolvedDefaultMode)
            onOpenPrompt(resolvedDefaultMode)
          }}
          aria-label="Build email with Zozo AI"
          title={
            resolvedDefaultMode === 'refine'
              ? 'Refine or rebuild email with Zozo AI'
              : 'Build email with Zozo AI'
          }
          className="pointer-events-auto group flex cursor-pointer items-center gap-2 rounded-full border border-border bg-card/95 py-1.5 pr-3.5 pl-2 text-xs font-medium text-foreground shadow-lg ring-1 ring-black/5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-xl hover:ring-primary/20 dark:ring-white/10"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-brand-peach p-1 transition-transform duration-200 group-hover:scale-105 dark:bg-primary/15">
            <img
              src="/zozo-ai-icon.png"
              alt="Zozo AI"
              className="size-full object-contain"
            />
          </span>
          <span>{targetKind === 'html' ? 'Build HTML with AI' : 'Help me build'}</span>
        </button>
      )}

      {/* Expanded Google Docs "Help me write" Floating Prompt Bar (wide & compact) */}
      {dockState === 'prompt' && (
        <form
          onSubmit={handleSubmit}
          className="pointer-events-auto w-full max-w-3xl animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 duration-150 rounded-2xl border border-primary/40 bg-card/95 px-3.5 py-2.5 shadow-2xl ring-4 ring-primary/10 backdrop-blur-xl"
        >
          {/* Main Horizontal Input Row */}
          <div className="flex items-center gap-2.5">
            <img
              src="/zozo-ai-icon.png"
              alt="Zozo AI"
              className="size-6 shrink-0 object-contain"
            />

            <div
              className={cn(
                'min-w-0 flex-1 rounded-xl border bg-background/90 px-3 py-1.5 focus-within:ring-2',
                isOverWordLimit
                  ? 'border-destructive focus-within:border-destructive focus-within:ring-destructive/25'
                  : 'border-input focus-within:border-primary/60 focus-within:ring-ring/25',
              )}
            >
              <textarea
                ref={textareaRef}
                rows={1}
                value={prompt}
                maxLength={2500}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSubmit()
                  }
                }}
                placeholder={
                  targetKind === 'html'
                    ? mode === 'refine'
                      ? 'Describe what to fill, replace, or edit in this HTML email (e.g., “Fill Role: Frontend Intern, Start Date: July 1”)…'
                      : 'Describe the HTML email you want to generate (e.g., “Responsive weekend sale email”)…'
                    : mode === 'refine'
                      ? 'Describe what to fill, replace, or edit (e.g., “Fill Role: Frontend Intern, Start Date: July 1, Stipend: ₹20,000”)…'
                      : 'Describe the email you want to build (e.g., “Internship offer letter for Frontend Intern”)…'
                }
                aria-label="Email builder AI prompt"
                className="assistant-scroll block max-h-20 min-h-[24px] w-full resize-none bg-transparent text-sm leading-6 text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
            </div>

            <Button
              type="submit"
              size="sm"
              disabled={!prompt.trim() || isOverWordLimit}
              className="h-9 shrink-0 cursor-pointer gap-1.5 rounded-full px-4 text-xs font-semibold shadow-sm"
            >
              <span>{mode === 'refine' ? 'Refine' : 'Create'}</span>
              <ArrowUp className="size-3.5" />
            </Button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI prompt"
              title="Close (Esc)"
              className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>

          {/* Compact Controls & Quick Chips Row */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {hasExistingContent && (
                <div className="mr-1 inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setMode('refine')}
                    className={cn(
                      'cursor-pointer rounded px-2 py-0.5 font-medium transition-colors',
                      mode === 'refine'
                        ? 'bg-primary/15 font-semibold text-primary ring-1 ring-primary/30'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Refine current
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('create')}
                    className={cn(
                      'cursor-pointer rounded px-2 py-0.5 font-medium transition-colors',
                      mode === 'create'
                        ? 'bg-background font-semibold text-foreground shadow-2xs ring-1 ring-border'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Create new
                  </button>
                </div>
              )}

              {(targetKind === 'html'
                ? mode === 'refine'
                  ? HTML_REFINE_CHIPS
                  : HTML_CREATE_CHIPS
                : mode === 'refine'
                  ? REFINE_CHIPS
                  : CREATE_CHIPS
              )
                .slice(0, 3)
                .map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleChipClick(chip)}
                  className="cursor-pointer rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:bg-brand-peach/60 hover:text-foreground dark:hover:bg-primary/15"
                >
                  {chip}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {wordCount > 0 && (
                <span
                  className={cn(
                    'text-[11px]',
                    isOverWordLimit
                      ? 'font-medium text-destructive'
                      : wordCount >= 210
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-muted-foreground',
                  )}
                >
                  {wordCount}/{MAX_BUILDER_PROMPT_WORDS}w
                </span>
              )}
              <label className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <span>Style:</span>
                <select
                  aria-label="Email design style"
                  value={style}
                  onChange={(e) => setStyle(e.target.value as AIEmailStyle)}
                  className="h-6 cursor-pointer rounded-md border border-border bg-background px-1.5 text-[11px] font-medium text-foreground focus:border-primary focus:outline-none"
                >
                  {STYLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.value === 'auto' && mode === 'refine' ? 'Keep Current' : opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center gap-1">
                <span className="mr-0.5 text-[11px] font-medium text-muted-foreground">Tone:</span>
                {TONES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTone(t)}
                    className={cn(
                      'cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                      tone === t
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Post-Generation Google Docs Review Bar (Keep / Refine / Regenerate / Discard) */}
      {dockState === 'review' && (
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 animate-in fade-in-0 slide-in-from-bottom-2 duration-200 rounded-full border border-primary/40 bg-card/95 py-1.5 pr-2 pl-3 shadow-xl ring-4 ring-primary/10 backdrop-blur-xl">
          <div className="flex items-center gap-2 pr-1">
            <img
              src="/zozo-ai-icon.png"
              alt="Zozo AI"
              className="size-4 shrink-0 object-contain"
            />
            {lastThemeLabel && (
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                {lastThemeLabel}
              </span>
            )}
            <span className="max-w-52 truncate text-xs font-medium text-foreground" title={lastPrompt}>
              {lastSummary || 'Email generated'}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="xs"
              onClick={onKeep}
              className="h-7 cursor-pointer gap-1 rounded-full px-3 text-xs font-semibold"
            >
              <Check className="size-3.5" />
              Keep
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                setMode('refine')
                onOpenPrompt('refine')
              }}
              className="h-7 cursor-pointer gap-1 rounded-full px-2.5 text-xs"
            >
              <Wand2 className="size-3" />
              Refine
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onRegenerate}
              title="Generate another variation"
              className="h-7 cursor-pointer gap-1 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="size-3" />
              Retry
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onDiscard}
              title="Revert to previous email"
              className="h-7 cursor-pointer gap-1 rounded-full px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Undo2 className="size-3" />
              Discard
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
