'use client'

import { useState } from 'react'
import Link from 'next/link'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import type { AssistantFeedback, AssistantMessage as AssistantMessageType } from '@/lib/assistant-client'

interface AssistantMessageProps {
  message: AssistantMessageType
  isStreaming: boolean
  onFeedback: (messageId: string, feedback: AssistantFeedback) => void
  onRegenerate: (messageId: string) => void
  onNavigate?: () => void
}

function cleanLatexExpression(expr: string): string {
  let out = expr.trim()
  // Unwrap \text{...}, \mathrm{...}, \mathbf{...}
  for (let i = 0; i < 4; i++) {
    out = out.replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, '$1')
    out = out.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1 ÷ $2)')
  }
  out = out
    .replace(/\\left\s*\(/g, '(')
    .replace(/\\right\s*\)/g, ')')
    .replace(/\\left\s*\[/g, '[')
    .replace(/\\right\s*\]/g, ']')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\approx/g, '≈')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\%/g, '%')
    .replace(/\\,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return out
}

function formatReadableContent(content: string): string {
  if (!content.includes('$') && !content.includes('\\frac') && !content.includes('\\text')) {
    return content
  }
  // Convert display math $$...$$ into a clean fenced formula block
  let formatted = content.replace(/\$\$([\s\S]*?)\$\$/g, (_m, inner: string) => {
    const clean = cleanLatexExpression(inner)
    return `\n\`\`\`text\n${clean}\n\`\`\`\n`
  })
  // Convert inline LaTeX math $...$ containing backslash commands into inline code
  formatted = formatted.replace(/\$([^$\n]*\\[^$\n]*)\$/g, (_m, inner: string) => {
    return `\`${cleanLatexExpression(inner)}\``
  })
  return formatted
}

export function AssistantMessage({
  message,
  isStreaming,
  onFeedback,
  onRegenerate,
  onNavigate,
}: AssistantMessageProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      toast.success('Response copied to clipboard')
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Could not copy response')
    }
  }

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2.5 text-sm leading-relaxed text-primary-foreground shadow-xs">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    )
  }

  const isThinking = message.status === 'streaming' && !message.content
  const showFooterActions = message.status !== 'streaming' && Boolean(message.content)

  return (
    <div className="group flex items-start gap-2.5">
      <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-background p-0.5 shadow-2xs dark:bg-muted/40">
        <img
          src="/zozo-ai-icon.png"
          alt="Zozo AI"
          className="size-full object-contain"
        />
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="rounded-2xl rounded-tl-sm border border-border bg-background px-3.5 py-2.5 text-sm text-foreground shadow-2xs">
          {isThinking ? (
            <div className="flex items-center gap-1.5 py-1 text-xs text-muted-foreground">
              <span className="inline-flex gap-1">
                <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.25s]" />
                <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.12s]" />
                <span className="size-1.5 animate-bounce rounded-full bg-primary" />
              </span>
              <span>Thinking…</span>
            </div>
          ) : (
            <div className="assistant-markdown space-y-2 leading-relaxed break-words">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  h1: ({ children }) => <h3 className="text-sm font-semibold text-foreground">{children}</h3>,
                  h2: ({ children }) => <h3 className="text-sm font-semibold text-foreground">{children}</h3>,
                  h3: ({ children }) => <h4 className="text-sm font-semibold text-foreground">{children}</h4>,
                  p: ({ children }) => <p className="text-sm leading-relaxed text-foreground/95">{children}</p>,
                  ul: ({ children }) => <ul className="list-disc space-y-1 pl-4 text-sm">{children}</ul>,
                  ol: ({ children }) => <ol className="list-decimal space-y-1 pl-4 text-sm">{children}</ol>,
                  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                  blockquote: ({ children }) => (
                    <blockquote className="rounded-md border-l-2 border-primary bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
                      {children}
                    </blockquote>
                  ),
                  code: ({ className, children, ...props }) => {
                    const isBlock = Boolean(className)
                    if (isBlock) {
                      return (
                        <code
                          className={cn(
                            'block overflow-x-auto rounded-lg border border-border bg-muted/80 p-2.5 font-mono text-xs text-foreground',
                            className,
                          )}
                          {...props}
                        >
                          {children}
                        </code>
                      )
                    }
                    return (
                      <code
                        className="rounded bg-muted px-1.5 py-0.5 font-mono text-[12px] text-foreground"
                        {...props}
                      >
                        {children}
                      </code>
                    )
                  },
                  a: ({ href, children }) => (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-brand-pine underline underline-offset-2 hover:opacity-80"
                    >
                      {children}
                    </a>
                  ),
                  table: ({ children }) => (
                    <div className="overflow-x-auto rounded-lg border border-border">
                      <table className="w-full border-collapse text-xs">{children}</table>
                    </div>
                  ),
                  th: ({ children }) => (
                    <th className="border-b border-border bg-muted/70 px-2.5 py-1.5 text-left font-medium">
                      {children}
                    </th>
                  ),
                  td: ({ children }) => <td className="border-b border-border/60 px-2.5 py-1.5">{children}</td>,
                }}
              >
                {formatReadableContent(message.content)}
              </ReactMarkdown>

              {message.status === 'streaming' && (
                <span className="inline-block h-3.5 w-1.5 animate-pulse rounded-xs bg-primary align-middle" />
              )}

              {message.status === 'stopped' && (
                <p className="pt-1 text-[11px] italic text-muted-foreground">Generation stopped.</p>
              )}
            </div>
          )}

          {/* Citations & Action Links */}
          {((message.citations && message.citations.length > 0) ||
            (message.actions && message.actions.length > 0)) && (
            <div className="mt-3 space-y-2 border-t border-border/70 pt-2.5">
              {message.citations && message.citations.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {message.citations.map((cite) => (
                    <Link
                      key={`${cite.href}-${cite.label}`}
                      href={cite.href}
                      target={cite.external ? '_blank' : undefined}
                      rel={cite.external ? 'noopener noreferrer' : undefined}
                      onClick={!cite.external ? onNavigate : undefined}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                      <BookOpen className="size-3 text-brand-pine" />
                      <span>{cite.label}</span>
                      {cite.external && <ExternalLink className="size-2.5 opacity-70" />}
                    </Link>
                  ))}
                </div>
              )}

              {message.actions && message.actions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {message.actions.map((action) => (
                    <Link
                      key={`${action.href}-${action.label}`}
                      href={action.href}
                      onClick={onNavigate}
                      className="inline-flex items-center gap-1 rounded-md border border-brand-peach-border bg-brand-peach px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/60 dark:border-primary/30 dark:bg-primary/10"
                    >
                      <span>{action.label}</span>
                      <ArrowRight className="size-3 text-primary" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Message footer actions */}
        {showFooterActions && (
          <div className="flex items-center gap-1 pl-1 text-muted-foreground opacity-80 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={handleCopy}
              title="Copy response"
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground"
            >
              {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
            </button>
            <button
              type="button"
              disabled={isStreaming}
              onClick={() => onRegenerate(message.id)}
              title="Regenerate response"
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
            >
              <RotateCcw className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onFeedback(message.id, 'up')}
              title="Helpful"
              className={cn(
                'inline-flex size-6 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground',
                message.feedback === 'up' && 'bg-success/15 text-success hover:text-success',
              )}
            >
              <ThumbsUp className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onFeedback(message.id, 'down')}
              title="Not helpful"
              className={cn(
                'inline-flex size-6 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground',
                message.feedback === 'down' && 'bg-destructive/15 text-destructive hover:text-destructive',
              )}
            >
              <ThumbsDown className="size-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
