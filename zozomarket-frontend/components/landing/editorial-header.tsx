'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTheme } from 'next-themes'
import { ArrowRight, Menu, Moon, Sun, X } from 'lucide-react'
import { LogoWithText } from '@/components/app/logo'
import { getAccessToken } from '@/lib/session'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { label: 'Product', href: '#product-experience', id: 'product-experience' },
  { label: 'Editor', href: '#create-campaigns', id: 'create-campaigns' },
  { label: 'Audience', href: '#understand-audience', id: 'understand-audience' },
  { label: 'Workflow', href: '#marketing-workflow', id: 'marketing-workflow' },
] as const

export function EditorialHeader() {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [hasSession, setHasSession] = useState(false)
  const [activeId, setActiveId] = useState<string>('')
  const { resolvedTheme, setTheme } = useTheme()

  useEffect(() => {
    setMounted(true)
    const syncSession = () => setHasSession(Boolean(getAccessToken()))
    syncSession()

    const onScroll = () => {
      setScrolled(window.scrollY > 16)
      if (window.scrollY < 260) setActiveId('')
    }
    onScroll()

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveId(entry.target.id)
        }
      },
      { rootMargin: '-25% 0px -60% 0px', threshold: 0.05 },
    )

    for (const item of NAV_ITEMS) {
      const el = document.getElementById(item.id)
      if (el) observer.observe(el)
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('zozo-session', syncSession)
    window.addEventListener('keydown', onKey)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('zozo-session', syncSession)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const scrollTo = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!href.startsWith('#')) return
    const id = href.slice(1)
    const target = id === 'top' ? document.body : document.getElementById(id)
    if (!target) return
    e.preventDefault()
    setMobileOpen(false)
    if (id === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    window.history.replaceState(null, '', href)
  }

  return (
    <header
      className={cn(
        'sticky top-0 z-50 w-full transition-all duration-300',
        scrolled
          ? 'border-b border-[#141615]/12 bg-[#FAF8F5]/94 backdrop-blur-md dark:border-white/10 dark:bg-[#0E1110]/94'
          : 'border-b border-[#141615]/8 bg-[#FAF8F5]/80 backdrop-blur-xs dark:border-white/8 dark:bg-[#0E1110]/80',
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-6 px-5 sm:px-8 lg:px-10">
        <a
          href="#top"
          onClick={(e) => scrollTo(e, '#top')}
          aria-label="ZozoMarket Home"
          className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EA580C]"
        >
          <LogoWithText priority />
        </a>

        {/* Minimal Editorial Nav with Animated Left-to-Right Underlines */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-8 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = activeId === item.id
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => scrollTo(e, item.href)}
                className={cn(
                  'relative py-1 text-[13px] font-medium tracking-tight transition-colors',
                  'after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-left after:bg-[#0D5C4D] after:transition-transform after:duration-300 dark:after:bg-[#2DD4BF]',
                  active
                    ? 'text-[#0D5C4D] after:scale-x-100 dark:text-[#2DD4BF]'
                    : 'text-[#141615]/75 after:scale-x-0 hover:text-[#141615] hover:after:scale-x-100 dark:text-white/75 dark:hover:text-white',
                )}
              >
                {item.label}
              </a>
            )
          })}
          <Link
            href="/documentation"
            className="relative py-1 text-[13px] font-medium tracking-tight text-[#141615]/60 transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-300 hover:text-[#141615] hover:after:scale-x-100 dark:text-white/60 dark:hover:text-white"
          >
            Docs
          </Link>
        </nav>

        {/* Right Controls */}
        <div className="hidden items-center gap-4 md:flex">
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle color theme"
            className="inline-flex size-8 items-center justify-center text-[#141615]/65 transition-colors hover:text-[#141615] dark:text-white/65 dark:hover:text-white cursor-pointer"
          >
            {mounted && resolvedTheme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>

          {hasSession ? (
            <Link
              href="/dashboard"
              className="group inline-flex h-9 items-center gap-2 rounded-sm bg-[#0D5C4D] px-4 text-[13px] font-medium text-white transition-all hover:bg-[#09473B] active:scale-[0.98]"
            >
              Open Workspace
              <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="text-[13px] font-medium text-[#141615]/75 transition-colors hover:text-[#141615] dark:text-white/75 dark:hover:text-white"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className="group inline-flex h-9 items-center gap-2 rounded-sm bg-[#EA580C] px-4 text-[13px] font-medium text-white transition-all hover:bg-[#C2410C] active:scale-[0.98]"
              >
                Start Creating
                <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </>
          )}
        </div>

        {/* Mobile Triggers */}
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle color theme"
            className="inline-flex size-9 items-center justify-center text-[#141615]/70 dark:text-white/70 cursor-pointer"
          >
            {mounted && resolvedTheme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="editorial-mobile-nav"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((p) => !p)}
            className="inline-flex size-9 items-center justify-center border border-[#141615]/15 text-[#141615] dark:border-white/15 dark:text-white cursor-pointer"
          >
            {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          id="editorial-mobile-nav"
          className="border-t border-[#141615]/10 bg-[#FAF8F5] px-5 pt-4 pb-6 dark:border-white/10 dark:bg-[#0E1110] md:hidden animate-in slide-in-from-top-2 duration-200"
        >
          <nav className="flex flex-col divide-y divide-[#141615]/8 dark:divide-white/8">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => scrollTo(e, item.href)}
                className="py-3 text-base font-medium text-[#141615] dark:text-white"
              >
                {item.label}
              </a>
            ))}
            <Link
              href="/documentation"
              onClick={() => setMobileOpen(false)}
              className="py-3 text-base font-medium text-[#141615]/70 dark:text-white/70"
            >
              Documentation
            </Link>
          </nav>
          <div className="mt-5 flex flex-col gap-2.5">
            {hasSession ? (
              <Link
                href="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-sm bg-[#0D5C4D] text-sm font-medium text-white"
              >
                Open Workspace <ArrowRight className="size-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-sm bg-[#EA580C] text-sm font-medium text-white"
                >
                  Start Creating <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-11 items-center justify-center rounded-sm border border-[#141615]/20 text-sm font-medium text-[#141615] dark:border-white/20 dark:text-white"
                >
                  Log in
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
