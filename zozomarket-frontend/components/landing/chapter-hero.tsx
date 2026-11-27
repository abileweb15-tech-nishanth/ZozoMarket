'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowDownRight, ArrowRight } from 'lucide-react'
import { ClipReveal, EditorialFrame, PointerTilt, Reveal } from '@/components/landing/motion-primitives'
import { getAccessToken } from '@/lib/session'
import { cn } from '@/lib/utils'

const CAMPAIGN_STAGES = [
  {
    id: 'draft',
    status: 'Draft',
    meta: 'Editing 2-column studio layout · Merge tags verified',
    image: '/landing/email-builder-live.png',
    caption: 'ZozoMarket Email Builder · Autumn Studio Collection',
    dotClass: 'bg-[#141615]/40 dark:bg-white/45',
  },
  {
    id: 'scheduled',
    status: 'Scheduled',
    meta: 'Queued for Thu 10:00 AM UTC · 4,820 VIP recipients',
    image: '/landing/calendar-live.png',
    caption: 'ZozoMarket Campaign Calendar · Timezone-Aware Dispatch',
    dotClass: 'bg-[#EA580C]',
  },
  {
    id: 'sent',
    status: 'Sent · 99.4% Delivered',
    meta: '49.2% Open Rate · 13.1% Click-Through · AWS SES Verified',
    image: '/landing/dashboard-live.png',
    caption: 'ZozoMarket Workspace Dashboard · Live Delivery & Engagement',
    dotClass: 'bg-[#0D5C4D] dark:bg-[#2DD4BF]',
  },
] as const

const SUBSCRIBER_EVENTS = [
  { who: 'Elena Rostova', action: 'opened Autumn Studio Collection', tag: 'VIP Customers', time: 'Just now' },
  { who: 'Marcus Sterling', action: 'clicked Early-Access Pricing CTA', tag: 'Product Launch', time: '14s ago' },
  { who: 'Aria Chen', action: 'subscribed via WordPress Embed Form', tag: 'Newsletter Weekly', time: '42s ago' },
  { who: 'Sophia Patel', action: 'entered Welcome Onboarding Journey', tag: 'Automated Flow', time: '1m ago' },
] as const

export function ChapterHero() {
  const [stageIdx, setStageIdx] = useState(0)
  const [eventIdx, setEventIdx] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hasSession, setHasSession] = useState(false)

  useEffect(() => {
    setHasSession(Boolean(getAccessToken()))
  }, [])

  useEffect(() => {
    if (paused) return
    const timer = window.setInterval(() => {
      setStageIdx((prev) => (prev + 1) % CAMPAIGN_STAGES.length)
    }, 5200)
    return () => window.clearInterval(timer)
  }, [paused])

  useEffect(() => {
    const ticker = window.setInterval(() => {
      setEventIdx((prev) => (prev + 1) % SUBSCRIBER_EVENTS.length)
    }, 3600)
    return () => window.clearInterval(ticker)
  }, [])

  const activeStage = CAMPAIGN_STAGES[stageIdx] ?? CAMPAIGN_STAGES[0]
  const activeEvent = SUBSCRIBER_EVENTS[eventIdx] ?? SUBSCRIBER_EVENTS[0]

  const scrollToProduct = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const el = document.getElementById('product-experience')
    if (!el) return
    e.preventDefault()
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section
      id="top"
      aria-labelledby="editorial-hero-heading"
      className="relative overflow-hidden bg-[#FAF8F5] text-[#141615] dark:bg-[#0E1110] dark:text-[#F4F3EF]"
    >
      {/* Subtle architectural hairline vertical grid (Stripe-style precision) */}
      <div
        aria-hidden
        className="pointer-events-none mx-auto hidden max-w-[1380px] lg:block"
      >
        <div className="fixed-grid absolute inset-y-0 left-1/2 -z-0 w-full max-w-[1380px] -translate-x-1/2 border-x border-[#141615]/[0.06] dark:border-white/[0.06]" />
      </div>

      <div className="relative mx-auto max-w-[1380px] px-5 pt-14 pb-20 sm:px-8 sm:pt-20 sm:pb-24 lg:px-10 lg:pt-24 lg:pb-28">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left Editorial Typography Column */}
          <div className="lg:col-span-5 lg:pt-4">
            <ClipReveal immediate delay={40}>
              <p className="font-mono text-[11px] font-medium tracking-[0.18em] text-[#0D5C4D] uppercase dark:text-[#2DD4BF]">
                01 / Email Marketing Platform
              </p>
            </ClipReveal>

            <h1
              id="editorial-hero-heading"
              className="mt-6 font-display text-[3.4rem] leading-[0.96] tracking-[-0.025em] text-[#141615] sm:text-[4.5rem] lg:text-[5.25rem] dark:text-[#F4F3EF]"
            >
              <ClipReveal immediate delay={110}>
                <span className="block">Make Every Send</span>
              </ClipReveal>
              <ClipReveal immediate delay={220}>
                <span className="block italic text-[#0D5C4D] dark:text-[#2DD4BF]">
                  Mean Something.
                </span>
              </ClipReveal>
            </h1>

            <Reveal delay={320}>
              <p className="mt-7 max-w-md text-[15px] leading-[1.68] text-[#141615]/72 sm:text-base dark:text-white/70">
                Create meaningful campaigns, connect with your audience, and understand every interaction with ZozoMarket.
              </p>
            </Reveal>

            {/* Primary & Secondary Editorial Actions */}
            <Reveal delay={400}>
              <div className="mt-9 flex flex-wrap items-center gap-6">
                <Link
                  href={hasSession ? '/dashboard' : '/signup'}
                  className="group inline-flex h-12 items-center gap-2.5 rounded-sm bg-[#EA580C] px-7 text-sm font-medium text-white shadow-[0_12px_28px_-12px_rgba(234,88,12,0.65)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#C2410C] active:translate-y-0"
                >
                  {hasSession ? 'Open Your Workspace' : 'Start Creating'}
                  <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>

                <a
                  href="#product-experience"
                  onClick={scrollToProduct}
                  className="group inline-flex items-center gap-1.5 border-b border-[#141615]/30 pb-1 text-sm font-medium text-[#141615] transition-colors hover:border-[#0D5C4D] hover:text-[#0D5C4D] dark:border-white/30 dark:text-white dark:hover:border-[#2DD4BF] dark:hover:text-[#2DD4BF]"
                >
                  Explore the Platform
                  <ArrowDownRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:translate-y-0.5" />
                </a>
              </div>
            </Reveal>

            {/* Architectural Hairline Specification Strip (No Cards) */}
            <Reveal delay={500}>
              <dl className="mt-14 grid grid-cols-3 border-t border-[#141615]/12 pt-6 dark:border-white/12">
                <div className="pr-4">
                  <dt className="font-mono text-[10px] tracking-[0.14em] text-[#141615]/50 uppercase dark:text-white/50">
                    Delivery
                  </dt>
                  <dd className="mt-1.5 text-xs font-medium text-[#141615] sm:text-[13px] dark:text-white">
                    Direct Amazon SES
                  </dd>
                </div>
                <div className="border-l border-[#141615]/12 px-4 dark:border-white/12">
                  <dt className="font-mono text-[10px] tracking-[0.14em] text-[#141615]/50 uppercase dark:text-white/50">
                    Journeys
                  </dt>
                  <dd className="mt-1.5 text-xs font-medium text-[#141615] sm:text-[13px] dark:text-white">
                    Visual Automations
                  </dd>
                </div>
                <div className="border-l border-[#141615]/12 pl-4 dark:border-white/12">
                  <dt className="font-mono text-[10px] tracking-[0.14em] text-[#141615]/50 uppercase dark:text-white/50">
                    Tenancy
                  </dt>
                  <dd className="mt-1.5 text-xs font-medium text-[#141615] sm:text-[13px] dark:text-white">
                    Isolated Workspaces
                  </dd>
                </div>
              </dl>
            </Reveal>
          </div>

          {/* Right Immersive Live Campaign Stage */}
          <div className="lg:col-span-7">
            <Reveal direction="scale" delay={180}>
              <PointerTilt maxDeg={1.2}>
                <div
                  onMouseEnter={() => setPaused(true)}
                  onMouseLeave={() => setPaused(false)}
                  className="border border-[#141615]/14 bg-white shadow-[0_32px_80px_-30px_rgba(13,92,77,0.22)] dark:border-white/12 dark:bg-[#151817]"
                >
                  {/* Animated Campaign Lifecycle Status Bar */}
                  <div className="flex flex-col justify-between gap-3 border-b border-[#141615]/10 bg-[#FFF7EE] px-4 py-3 sm:flex-row sm:items-center dark:border-white/10 dark:bg-[#1B1815]">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn('size-2 rounded-full transition-colors duration-300', activeStage.dotClass)}
                        aria-hidden
                      />
                      <span className="font-mono text-[11px] font-semibold tracking-wider text-[#141615] uppercase dark:text-white">
                        {activeStage.status}
                      </span>
                      <span className="hidden text-xs text-[#141615]/60 xl:inline dark:text-white/55">
                        — {activeStage.meta}
                      </span>
                    </div>

                    <div className="flex items-center gap-1" role="tablist" aria-label="Campaign lifecycle stages">
                      {CAMPAIGN_STAGES.map((stage, idx) => (
                        <button
                          key={stage.id}
                          type="button"
                          role="tab"
                          aria-selected={idx === stageIdx}
                          onClick={() => setStageIdx(idx)}
                          className={cn(
                            'px-2.5 py-1 font-mono text-[10px] tracking-wider uppercase transition-colors cursor-pointer',
                            idx === stageIdx
                              ? 'bg-[#0D5C4D] text-white'
                              : 'text-[#141615]/55 hover:text-[#141615] dark:text-white/55 dark:hover:text-white',
                          )}
                        >
                          0{idx + 1} · {stage.id}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Real ZozoMarket Platform Screen */}
                  <EditorialFrame
                    key={activeStage.id}
                    src={activeStage.image}
                    alt={activeStage.caption}
                    label={activeStage.caption}
                    priority={stageIdx === 0}
                    className="border-0 shadow-none"
                  />

                  {/* Quiet Live Subscriber Activity Ticker */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#141615]/10 bg-[#FAF8F5] px-4 py-2.5 text-xs dark:border-white/10 dark:bg-[#111413]">
                    <div
                      key={activeEvent.who}
                      className="flex flex-wrap items-center gap-2 animate-in fade-in slide-in-from-bottom-1 duration-300"
                    >
                      <span className="size-1.5 rounded-full bg-[#EA580C]" aria-hidden />
                      <span className="font-medium text-[#141615] dark:text-white">{activeEvent.who}</span>
                      <span className="text-[#141615]/65 dark:text-white/65">{activeEvent.action}</span>
                      <span className="font-mono text-[10px] text-[#0D5C4D] dark:text-[#2DD4BF]">
                        [{activeEvent.tag}]
                      </span>
                    </div>
                    <span className="font-mono text-[10px] tracking-wider text-[#141615]/45 uppercase dark:text-white/45">
                      Illustrative feed · {activeEvent.time}
                    </span>
                  </div>
                </div>
              </PointerTilt>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  )
}
