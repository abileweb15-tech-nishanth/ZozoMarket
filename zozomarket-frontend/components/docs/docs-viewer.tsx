'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useEffect, useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Hash,
  Info,
  Lightbulb,
  Maximize2,
  Menu,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { LogoWithText } from '@/components/app/logo'
import { ThemeToggle } from '@/components/app/theme-toggle'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import type { DocPage } from '@/lib/docs-loader'
import { cn } from '@/lib/utils'
import { MermaidDiagram } from './mermaid-diagram'

function flattenText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(flattenText).join('')
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return flattenText(node.props.children)
  }
  return ''
}

function resolveDocImageSrc(src?: string): string {
  if (!src) return ''
  if (src.startsWith('../zozomarket-frontend/public/')) {
    return `/${src.slice('../zozomarket-frontend/public/'.length)}`
  }
  if (src.startsWith('zozomarket-frontend/public/')) {
    return `/${src.slice('zozomarket-frontend/public/'.length)}`
  }
  return src
}

function resolveDocHref(href?: string): { href: string; external: boolean } {
  if (!href) return { href: '#', external: false }
  if (href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:')) {
    return { href, external: true }
  }
  if (href.startsWith('#') || href.startsWith('/')) {
    return { href, external: false }
  }
  const [rawTarget, hash] = href.split('#')
  const slug = rawTarget.replace(/^\.\//, '').replace(/\.md$/i, '')
  return {
    href: `/documentation/${slug}${hash ? `#${hash}` : ''}`,
    external: false,
  }
}

function CodeBlock({ className, children }: { className?: string; children: React.ReactNode }) {
  const [copied, setCopied] = useState(false)
  const raw = flattenText(children).replace(/\n$/, '')
  const match = /language-([a-z0-9_-]+)/i.exec(className || '')
  const lang = match?.[1]?.toLowerCase() || ''

  if (lang === 'mermaid') {
    return <MermaidDiagram chart={raw} />
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(raw)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <div className="my-5 overflow-hidden rounded-xl border border-border bg-muted/40">
      <div className="flex items-center justify-between border-b border-border bg-muted/70 px-4 py-2 text-xs text-muted-foreground">
        <span className="font-mono uppercase tracking-wider">{lang || 'code'}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
          onClick={handleCopy}
        >
          {copied ? (
            <>
              <Check className="size-3.5 text-emerald-500" /> Copied
            </>
          ) : (
            <>
              <Copy className="size-3.5" /> Copy
            </>
          )}
        </Button>
      </div>
      <pre className="overflow-x-auto p-4 text-[13px] leading-relaxed text-foreground">
        <code className={className}>{raw}</code>
      </pre>
    </div>
  )
}

const ALERT_STYLES = {
  NOTE: {
    icon: Info,
    label: 'Note',
    box: 'border-sky-500/30 bg-sky-500/10 text-sky-950 dark:text-sky-100',
    title: 'text-sky-700 dark:text-sky-300',
  },
  TIP: {
    icon: Lightbulb,
    label: 'Tip',
    box: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100',
    title: 'text-emerald-700 dark:text-emerald-300',
  },
  IMPORTANT: {
    icon: ShieldAlert,
    label: 'Important',
    box: 'border-violet-500/30 bg-violet-500/10 text-violet-950 dark:text-violet-100',
    title: 'text-violet-700 dark:text-violet-300',
  },
  WARNING: {
    icon: AlertTriangle,
    label: 'Warning',
    box: 'border-amber-500/35 bg-amber-500/10 text-amber-950 dark:text-amber-100',
    title: 'text-amber-700 dark:text-amber-300',
  },
  CAUTION: {
    icon: AlertTriangle,
    label: 'Caution',
    box: 'border-destructive/40 bg-destructive/10 text-destructive',
    title: 'text-destructive',
  },
} as const

type AlertKey = keyof typeof ALERT_STYLES

export function DocsViewer({
  docs,
  activeSlug,
}: {
  docs: DocPage[]
  activeSlug: string
}) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [copiedPage, setCopiedPage] = useState(false)
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null)
  const [zoomScale, setZoomScale] = useState(1)

  useEffect(() => {
    if (!lightbox) return
    setZoomScale(1)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightbox(null)
      if (event.key === '+' || event.key === '=') {
        setZoomScale((z) => Math.min(3, Number((z + 0.35).toFixed(2))))
      }
      if (event.key === '-') {
        setZoomScale((z) => Math.max(0.5, Number((z - 0.35).toFixed(2))))
      }
      if (event.key === '0') setZoomScale(1)
    }
    document.addEventListener('keydown', onKeyDown)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [lightbox])

  const activeIndex = Math.max(
    0,
    docs.findIndex((d) => d.slug === activeSlug),
  )
  const currentDoc = docs[activeIndex] ?? docs[0]
  const prevDoc = activeIndex > 0 ? docs[activeIndex - 1] : null
  const nextDoc = activeIndex >= 0 && activeIndex < docs.length - 1 ? docs[activeIndex + 1] : null

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return docs
    return docs.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.label.toLowerCase().includes(q) ||
        d.headings.some((h) => h.text.toLowerCase().includes(q)) ||
        d.content.toLowerCase().includes(q),
    )
  }, [docs, query])

  const groupedDocs = useMemo(() => {
    const map = new Map<string, DocPage[]>()
    for (const doc of filteredDocs) {
      const list = map.get(doc.group) ?? []
      list.push(doc)
      map.set(doc.group, list)
    }
    return Array.from(map.entries())
  }, [filteredDocs])

  const headingIdLookup = useMemo(() => {
    const queueMap = new Map<string, string[]>()
    for (const h of currentDoc?.headings ?? []) {
      const key = h.text.toLowerCase()
      const q = queueMap.get(key) ?? []
      q.push(h.id)
      queueMap.set(key, q)
    }
    return queueMap
  }, [currentDoc])

  const getSnippet = (doc: DocPage): string | null => {
    const q = query.trim().toLowerCase()
    if (!q) return null
    const idx = doc.content.toLowerCase().indexOf(q)
    if (idx < 0) return null
    const start = Math.max(0, idx - 28)
    const end = Math.min(doc.content.length, idx + 72)
    return doc.content.slice(start, end).replace(/[#*`\n\r]+/g, ' ').trim()
  }

  const handleRefresh = () => {
    setRefreshing(true)
    router.refresh()
    window.setTimeout(() => setRefreshing(false), 450)
  }

  const handleCopyPage = async () => {
    if (!currentDoc) return
    try {
      await navigator.clipboard.writeText(currentDoc.content)
      setCopiedPage(true)
      window.setTimeout(() => setCopiedPage(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  const sidebarContent = (onSelect?: () => void) => (
    <div className="flex h-full flex-col py-4">
      <div className="px-4 pb-4 lg:hidden">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search docs…"
            aria-label="Search documentation"
            className="h-9 pl-8 pr-8 text-xs"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {groupedDocs.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-muted-foreground">
          No matching guides found.
        </p>
      ) : (
        <nav aria-label="Documentation navigation" className="flex-1 space-y-5 overflow-y-auto px-3">
          {groupedDocs.map(([group, items], groupIdx) => (
            <div
              key={group}
              className={cn(groupIdx > 0 && 'border-t border-border/60 pt-4')}
            >
              <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {group}
              </p>
              <ul className="space-y-1">
                {items.map((doc) => {
                  const isActive = doc.slug === currentDoc?.slug
                  const snippet = getSnippet(doc)
                  const topHeadings = doc.headings.filter((h) => h.level === 2)
                  return (
                    <li key={doc.slug}>
                      <Link
                        href={`/documentation/${doc.slug}`}
                        onClick={onSelect}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition-colors',
                          isActive
                            ? 'bg-primary/12 font-semibold text-primary'
                            : 'font-medium text-foreground/85 hover:bg-muted/70 hover:text-foreground',
                        )}
                      >
                        <span className="truncate">{doc.label}</span>
                        {isActive ? (
                          <ChevronDown className="size-4 shrink-0 text-primary" />
                        ) : (
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" />
                        )}
                      </Link>
                      {snippet && (
                        <p className="mt-1 line-clamp-2 px-3 text-[11px] text-muted-foreground">
                          …{snippet}…
                        </p>
                      )}
                      {isActive && topHeadings.length > 0 && !query.trim() && (
                        <ul className="mt-1 space-y-0.5 pl-3">
                          {topHeadings.map((h) => (
                            <li key={h.id}>
                              <a
                                href={`#${h.id}`}
                                onClick={onSelect}
                                className="block truncate rounded-lg px-3 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
                              >
                                {h.text}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>
      )}
    </div>
  )

  if (!currentDoc) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-8 text-center">
        <BookOpen className="mb-3 size-9 text-muted-foreground" />
        <h1 className="text-lg font-semibold">No documentation files found</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Add Markdown files under the root <code className="font-mono">documentation/</code> folder.
        </p>
      </div>
    )
  }

  const seenHeadingCounter = new Map<string, number>()
  const nextHeadingId = (text: string) => {
    const key = text.trim().toLowerCase()
    const ids = headingIdLookup.get(key)
    const idx = seenHeadingCounter.get(key) ?? 0
    seenHeadingCounter.set(key, idx + 1)
    if (ids && ids[idx]) return ids[idx]
    return key.replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-') || 'section'
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Standalone Documentation Top Header */}
      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur lg:px-6">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Open documentation menu"
          onClick={() => setMobileNavOpen(true)}
        >
          <Menu />
        </Button>

        <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetTitle className="sr-only">Documentation Navigation</SheetTitle>
            {sidebarContent(() => setMobileNavOpen(false))}
          </SheetContent>
        </Sheet>

        <Link href="/documentation" className="flex items-center gap-2.5">
          <LogoWithText priority />
          <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
            Docs
          </span>
        </Link>

        <div className="mx-auto hidden w-full max-w-md lg:block">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documentation…"
              aria-label="Search documentation"
              className="h-9 rounded-full bg-muted/50 pl-9 pr-8 text-xs"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleRefresh}
            className="hidden h-8 gap-1.5 text-xs text-muted-foreground sm:inline-flex"
            title="Reload markdown files from disk"
          >
            <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
            Reload
          </Button>
          <ThemeToggle />
          <Link href="/dashboard">
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
              Open App
            </Button>
          </Link>
        </div>
      </header>

      {/* Main 3-Column Documentation Layout */}
      <div className="mx-auto flex max-w-[1440px]">
        {/* Left Fixed-Style Sidebar */}
        <aside className="hidden w-72 shrink-0 border-r border-border lg:block">
          <div className="sticky top-16 h-[calc(100vh-4rem)]">{sidebarContent()}</div>
        </aside>

        {/* Center Reading Canvas */}
        <main className="min-w-0 flex-1 px-5 py-8 sm:px-10 lg:px-14">
          <div className="mx-auto max-w-3xl">
            {/* Top Breadcrumb + Copy Page Pill */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-primary uppercase">
                <span>{currentDoc.group}</span>
                <ChevronRight className="size-3.5" />
                <span className="inline-flex items-center gap-1 font-normal normal-case tracking-normal text-muted-foreground">
                  <Clock className="size-3" />
                  {currentDoc.readingMinutes} min read
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyPage}
                className="h-8 gap-1.5 rounded-full px-3 text-xs"
              >
                {copiedPage ? (
                  <>
                    <Check className="size-3.5 text-emerald-500" /> Copied page
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" /> Copy page
                  </>
                )}
              </Button>
            </div>

            <div className="docs-prose max-w-none space-y-5 text-[15px] leading-7 text-foreground">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  h1: ({ children }) => (
                    <h1 className="mb-4 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                      {children}
                    </h1>
                  ),
                  h2: ({ children }) => {
                    const text = flattenText(children)
                    const id = nextHeadingId(text)
                    return (
                      <h2
                        id={id}
                        className="group mt-10 mb-3 flex scroll-mt-24 items-center gap-2 border-b border-border/60 pb-2 text-2xl font-semibold tracking-tight text-foreground"
                      >
                        <span>{children}</span>
                        <a
                          href={`#${id}`}
                          aria-label={`Link to ${text}`}
                          className="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-primary"
                        >
                          <Hash className="size-4" />
                        </a>
                      </h2>
                    )
                  },
                  h3: ({ children }) => {
                    const text = flattenText(children)
                    const id = nextHeadingId(text)
                    return (
                      <h3
                        id={id}
                        className="group mt-7 mb-2 flex scroll-mt-24 items-center gap-1.5 text-lg font-semibold text-foreground"
                      >
                        <span>{children}</span>
                        <a
                          href={`#${id}`}
                          aria-label={`Link to ${text}`}
                          className="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-primary"
                        >
                          <Hash className="size-3.5" />
                        </a>
                      </h3>
                    )
                  },
                  p: ({ node, children }) => {
                    const hasImg = node?.children?.some(
                      (child) => child.type === 'element' && child.tagName === 'img',
                    )
                    if (hasImg) {
                      return <div className="my-6">{children}</div>
                    }
                    return <p className="leading-7 text-foreground/90">{children}</p>
                  },
                  ul: ({ children }) => (
                    <ul className="my-3 list-disc space-y-2 pl-6 text-foreground/90">{children}</ul>
                  ),
                  ol: ({ children }) => (
                    <ol className="my-3 list-decimal space-y-2 pl-6 text-foreground/90">{children}</ol>
                  ),
                  li: ({ children }) => <li className="leading-7">{children}</li>,
                  hr: () => <hr className="my-8 border-border" />,
                  a: ({ href, children }) => {
                    const resolved = resolveDocHref(href)
                    if (resolved.external) {
                      return (
                        <a
                          href={resolved.href}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-primary underline underline-offset-4 hover:opacity-85"
                        >
                          {children}
                        </a>
                      )
                    }
                    return (
                      <Link
                        href={resolved.href}
                        className="font-medium text-primary underline underline-offset-4 hover:opacity-85"
                      >
                        {children}
                      </Link>
                    )
                  },
                  blockquote: ({ children }) => {
                    const raw = flattenText(children).trim()
                    const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i.exec(raw)
                    if (match) {
                      const key = match[1].toUpperCase() as AlertKey
                      const style = ALERT_STYLES[key]
                      const Icon = style.icon
                      const body = raw.slice(match[0].length)
                      return (
                        <div className={cn('my-5 rounded-2xl border px-5 py-4 text-sm', style.box)}>
                          <p className={cn('mb-1.5 flex items-center gap-2 text-base font-semibold', style.title)}>
                            <Icon className="size-4 shrink-0" />
                            {style.label}
                          </p>
                          <p className="leading-6">{body}</p>
                        </div>
                      )
                    }
                    return (
                      <blockquote className="my-5 rounded-r-xl border-l-4 border-primary/50 bg-muted/30 py-3 pl-4 italic text-muted-foreground">
                        {children}
                      </blockquote>
                    )
                  },
                  table: ({ children }) => (
                    <div className="my-6 overflow-x-auto rounded-xl border border-border">
                      <table className="w-full border-collapse text-left text-xs sm:text-sm">
                        {children}
                      </table>
                    </div>
                  ),
                  thead: ({ children }) => (
                    <thead className="border-b border-border bg-muted/60 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {children}
                    </thead>
                  ),
                  tbody: ({ children }) => (
                    <tbody className="divide-y divide-border">{children}</tbody>
                  ),
                  tr: ({ children }) => <tr className="hover:bg-muted/20">{children}</tr>,
                  th: ({ children }) => <th className="px-4 py-3 font-semibold">{children}</th>,
                  td: ({ children }) => <td className="px-4 py-3 align-top">{children}</td>,
                  pre: ({ children }) => <>{children}</>,
                  code: ({ className, children, ...props }) => {
                    const isBlock = Boolean(className?.includes('language-')) || flattenText(children).includes('\n')
                    if (isBlock) {
                      return <CodeBlock className={className}>{children}</CodeBlock>
                    }
                    return (
                      <code
                        className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[13px] text-foreground"
                        {...props}
                      >
                        {children}
                      </code>
                    )
                  },
                  img: ({ src, alt }) => {
                    const resolvedSrc = resolveDocImageSrc(typeof src === 'string' ? src : undefined)
                    if (!resolvedSrc) return null
                    const label = alt || 'ZozoMarket screenshot'
                    return (
                      <span className="block overflow-hidden rounded-xl border border-border bg-muted/20 shadow-xs">
                        <button
                          type="button"
                          onClick={() => setLightbox({ src: resolvedSrc, alt: label })}
                          className="group relative flex w-full cursor-zoom-in items-center justify-center bg-muted/15 p-2 text-left"
                        >
                          <img
                            src={resolvedSrc}
                            alt={label}
                            className="mx-auto max-h-[540px] w-auto max-w-full rounded-lg object-contain transition-transform duration-200 group-hover:scale-[1.01]"
                          />
                          <span className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-md border border-border bg-background/90 px-2 py-1 text-[11px] font-medium text-foreground shadow-xs backdrop-blur opacity-90 group-hover:opacity-100">
                            <Maximize2 className="size-3" /> Zoom
                          </span>
                        </button>
                        {alt && (
                          <span className="block border-t border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
                            {alt}
                          </span>
                        )}
                      </span>
                    )
                  },
                }}
              >
                {currentDoc.content}
              </ReactMarkdown>
            </div>

            {/* Previous / Next Pagination */}
            <div className="mt-12 grid gap-4 border-t border-border pt-6 sm:grid-cols-2">
              {prevDoc ? (
                <Link
                  href={`/documentation/${prevDoc.slug}`}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/30"
                >
                  <ArrowLeft className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Previous
                    </p>
                    <p className="truncate text-sm font-medium">{prevDoc.label}</p>
                  </div>
                </Link>
              ) : (
                <div />
              )}

              {nextDoc && (
                <Link
                  href={`/documentation/${nextDoc.slug}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-right transition-colors hover:border-primary/50 hover:bg-muted/30"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Next
                    </p>
                    <p className="truncate text-sm font-medium">{nextDoc.label}</p>
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              )}
            </div>
          </div>
        </main>

        {/* Right Sticky Table of Contents */}
        <aside className="hidden w-60 shrink-0 pr-6 pt-8 xl:block">
          <div className="sticky top-24">
            <p className="mb-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              On this page
            </p>
            {currentDoc.headings.length === 0 ? (
              <p className="text-xs text-muted-foreground">No subsections</p>
            ) : (
              <ul className="space-y-2 border-l border-border pl-3 text-xs">
                {currentDoc.headings.map((h) => (
                  <li key={h.id} className={h.level === 3 ? 'pl-2.5' : ''}>
                    <a
                      href={`#${h.id}`}
                      className="block truncate text-muted-foreground transition-colors hover:text-primary"
                    >
                      {h.text}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {/* Full-Screen Image Zoom & Un-Zoom Lightbox */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.alt || 'Screenshot preview'}
          className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white backdrop-blur-sm"
          onClick={() => setLightbox(null)}
        >
          <div
            className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/70 px-4 py-3 sm:px-6"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="truncate text-sm font-medium text-white/90">
              {lightbox.alt || 'Screenshot preview'}
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1 text-xs text-white/85 hover:bg-white/10 hover:text-white"
                onClick={() => setZoomScale((z) => Math.max(0.5, Number((z - 0.35).toFixed(2))))}
                aria-label="Zoom out"
                title="Un-zoom (-)"
              >
                <ZoomOut className="size-4" />
                <span className="hidden sm:inline">Un-zoom</span>
              </Button>
              <span className="min-w-12 text-center font-mono text-xs text-white/80">
                {Math.round(zoomScale * 100)}%
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1 text-xs text-white/85 hover:bg-white/10 hover:text-white"
                onClick={() => setZoomScale((z) => Math.min(3, Number((z + 0.35).toFixed(2))))}
                aria-label="Zoom in"
                title="Zoom in (+)"
              >
                <ZoomIn className="size-4" />
                <span className="hidden sm:inline">Zoom</span>
              </Button>
              {zoomScale !== 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1 text-xs text-white/85 hover:bg-white/10 hover:text-white"
                  onClick={() => setZoomScale(1)}
                  title="Reset zoom (0)"
                >
                  <RotateCcw className="size-3.5" />
                  Fit
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="ml-1 h-8 w-8 text-white/85 hover:bg-white/10 hover:text-white"
                onClick={() => setLightbox(null)}
                aria-label="Close full-screen preview"
                title="Close (Esc)"
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-4 sm:p-8">
            <div className="flex min-h-full min-w-full items-center justify-center">
              <img
                src={lightbox.src}
                alt={lightbox.alt}
                onClick={(e) => {
                  e.stopPropagation()
                  setZoomScale((z) => (z === 1 ? 1.75 : 1))
                }}
                style={{
                  width: zoomScale === 1 ? undefined : `${Math.round(zoomScale * 92)}vw`,
                  maxWidth: zoomScale === 1 ? '94vw' : 'none',
                  maxHeight: zoomScale === 1 ? 'calc(100vh - 7rem)' : 'none',
                }}
                className={cn(
                  'rounded-lg border border-white/15 bg-background object-contain shadow-2xl transition-all duration-150 select-none',
                  zoomScale === 1 ? 'cursor-zoom-in' : 'cursor-zoom-out',
                )}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
