'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { LogoWithText } from '@/components/app/logo'
import { ClipReveal, EditorialFrame, Reveal } from '@/components/landing/motion-primitives'
import { getAccessToken } from '@/lib/session'
import { cn } from '@/lib/utils'

const WORKFLOW_STATIONS = [
  {
    num: '01',
    name: 'Capture',
    headline: 'Embed signup forms anywhere without CSS conflicts.',
    detail:
      'Publish hosted landing pages or drop Shadow DOM widgets and WordPress snippets that route leads directly into tagged lists.',
    image: '/landing/forms-embed-live.png',
    caption: '01 Capture · Forms & WordPress Embed Builder',
    progress: 0.14,
  },
  {
    num: '02',
    name: 'Compose',
    headline: 'Assemble responsive campaigns visually in minutes.',
    detail:
      'Start from 15+ brand-aware starter layouts or drag multi-column blocks with 4-sided padding and live HTML previews.',
    image: '/landing/email-builder-live.png',
    caption: '02 Compose · 3-Pane Visual Email Builder',
    progress: 0.44,
  },
  {
    num: '03',
    name: 'Automate',
    headline: 'Trigger journeys that react to opens and clicks.',
    detail:
      'Connect signup triggers, time delays, IF/ELSE engagement branches, and optional admin trigger approvals on one canvas.',
    image: '/landing/automation-flow-live.png',
    caption: '03 Automate · Node-and-Edge Customer Journeys',
    progress: 0.73,
  },
  {
    num: '04',
    name: 'Measure',
    headline: 'Verify workspace engagement and raw AWS CloudWatch data.',
    detail:
      'Inspect delivery, open, click, and bounce curves across every campaign tag, then export executive PDF or CSV reports.',
    image: '/landing/analytics-cloudwatch-live.png',
    caption: '04 Measure · Dual Workspace & AWS SES CloudWatch Telemetry',
    progress: 1.0,
  },
] as const

export function ChapterClosing() {
  const [stationIdx, setStationIdx] = useState(0)
  const [hasSession, setHasSession] = useState(false)

  useEffect(() => {
    setHasSession(Boolean(getAccessToken()))
  }, [])

  const activeStation = WORKFLOW_STATIONS[stationIdx] ?? WORKFLOW_STATIONS[0]

  return (
    <>
      {/* ===================================================================== */}
      {/* CHAPTER 6: A BETTER MARKETING WORKFLOW (LIGHT PEACH + ANIMATED SVG)   */}
      {/* ===================================================================== */}
      <section
        id="marketing-workflow"
        aria-labelledby="ch6-heading"
        className="scroll-mt-16 bg-[#FFF5EB] text-[#141615] dark:bg-[#171412] dark:text-[#F4F3EF]"
      >
        <div className="mx-auto max-w-[1380px] px-5 py-20 sm:px-8 sm:py-28 lg:px-10 lg:py-32">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <p className="font-mono text-[11px] tracking-[0.18em] text-[#0D5C4D] uppercase dark:text-[#2DD4BF]">
                06 / A Better Marketing Workflow
              </p>
              <h2
                id="ch6-heading"
                className="mt-4 font-display text-4xl leading-[0.98] tracking-[-0.02em] sm:text-5xl lg:text-6xl"
              >
                <ClipReveal>
                  <span>One continuous line</span>
                </ClipReveal>
                <ClipReveal delay={110}>
                  <span className="italic text-[#0D5C4D] dark:text-[#2DD4BF]">
                    from signup to insight.
                  </span>
                </ClipReveal>
              </h2>
            </div>
            <div className="lg:col-span-5 lg:pl-8">
              <p className="text-sm leading-relaxed text-[#141615]/70 sm:text-[15px] dark:text-white/70">
                Select any stage along the connected pipeline below to see how ZozoMarket replaces disconnected tools with one coherent operating loop.
              </p>
            </div>
          </div>

          {/* Animated Horizontal SVG Signal Conduit (Desktop) */}
          <div className="mt-12 hidden lg:block" aria-hidden>
            <svg viewBox="0 0 1200 28" className="h-7 w-full overflow-visible">
              <line
                x1={40}
                x2={1160}
                y1={14}
                y2={14}
                stroke="currentColor"
                strokeOpacity={0.14}
                strokeWidth={1.5}
              />
              <line
                x1={40}
                x2={1160}
                y1={14}
                y2={14}
                stroke="#0D5C4D"
                strokeWidth={2.5}
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - activeStation.progress}
                style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
              />
              {WORKFLOW_STATIONS.map((st, idx) => {
                const cx = 40 + (idx / (WORKFLOW_STATIONS.length - 1)) * 1120
                const reached = idx <= stationIdx
                return (
                  <g key={st.num}>
                    <circle
                      cx={cx}
                      cy={14}
                      r={idx === stationIdx ? 7 : 4.5}
                      fill={idx === stationIdx ? '#EA580C' : reached ? '#0D5C4D' : '#D6CFC7'}
                      style={{ transition: 'all 320ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                    />
                  </g>
                )
              })}
            </svg>
          </div>

          {/* 4 Typographic Stations (Zero Boxy Cards) */}
          <div
            role="tablist"
            aria-label="Marketing workflow stages"
            className="mt-6 grid grid-cols-2 gap-6 border-b border-[#141615]/12 pb-8 lg:grid-cols-4 dark:border-white/12"
          >
            {WORKFLOW_STATIONS.map((st, idx) => {
              const active = idx === stationIdx
              return (
                <button
                  key={st.num}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStationIdx(idx)}
                  className={cn(
                    'group text-left transition-opacity cursor-pointer',
                    active ? 'opacity-100' : 'opacity-50 hover:opacity-85',
                  )}
                >
                  <span
                    className={cn(
                      'font-mono text-xs',
                      active ? 'font-semibold text-[#EA580C]' : 'text-[#141615]/60 dark:text-white/60',
                    )}
                  >
                    {st.num} /
                  </span>
                  <p className="mt-1 font-display text-2xl tracking-tight sm:text-3xl">{st.name}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#141615]/75 dark:text-white/75">
                    {st.headline}
                  </p>
                </button>
              )
            })}
          </div>

          {/* Live Stage Visual Showcase */}
          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-4">
              <span className="font-mono text-[11px] tracking-[0.16em] text-[#0D5C4D] uppercase dark:text-[#2DD4BF]">
                Stage {activeStation.num} · {activeStation.name}
              </span>
              <h3 className="mt-3 font-display text-3xl leading-[1.06] tracking-[-0.015em]">
                {activeStation.headline}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#141615]/72 dark:text-white/70">
                {activeStation.detail}
              </p>
            </div>
            <div className="lg:col-span-8">
              <EditorialFrame
                key={activeStation.num}
                src={activeStation.image}
                alt={activeStation.caption}
                label={activeStation.caption}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CHAPTER 7: FINAL CONVERSION (DEEP PINE GREEN EDITORIAL STATEMENT)     */}
      {/* ===================================================================== */}
      <section
        aria-labelledby="ch7-heading"
        className="bg-[#0D5C4D] text-[#FAF8F5]"
      >
        <div className="mx-auto max-w-[1380px] px-5 py-24 sm:px-8 sm:py-32 lg:px-10 lg:py-36">
          <Reveal>
            <div className="grid grid-cols-1 gap-10 border-t border-white/20 pt-12 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-8">
                <p className="font-mono text-[11px] tracking-[0.18em] text-[#FED7AA] uppercase">
                  07 / Begin
                </p>
                <h2
                  id="ch7-heading"
                  className="mt-5 font-display text-5xl leading-[0.95] tracking-[-0.025em] text-white sm:text-6xl lg:text-[5.2rem]"
                >
                  Your Next Great Campaign{' '}
                  <span className="italic text-[#FED7AA]">Starts Here.</span>
                </h2>
              </div>

              <div className="flex flex-col items-start gap-5 lg:col-span-4 lg:items-end lg:text-right">
                <p className="max-w-sm text-sm leading-relaxed text-white/80">
                  Launch your isolated workspace in three guided steps—connect Amazon SES when you are ready to send.
                </p>
                <div className="flex flex-wrap items-center gap-5">
                  <Link
                    href={hasSession ? '/dashboard' : '/signup'}
                    className="group inline-flex h-12 items-center gap-2.5 rounded-sm bg-[#EA580C] px-7 text-sm font-medium text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#F97316]"
                  >
                    {hasSession ? 'Open Your Workspace' : 'Get Started with ZozoMarket'}
                    <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </Link>
                  <Link
                    href="/documentation"
                    className="border-b border-white/35 pb-0.5 text-sm font-medium text-white/85 transition-colors hover:border-white hover:text-white"
                  >
                    Read Documentation
                  </Link>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CHAPTER 8: MINIMAL ARCHITECTURAL FOOTER                               */}
      {/* ===================================================================== */}
      <footer className="border-t border-[#141615]/10 bg-[#FAF8F5] text-[#141615] dark:border-white/10 dark:bg-[#0E1110] dark:text-[#F4F3EF]">
        <div className="mx-auto max-w-[1380px] px-5 py-16 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <LogoWithText />
              <p className="mt-4 max-w-xs text-xs leading-relaxed text-[#141615]/65 dark:text-white/60">
                Email marketing, visual automation, embeddable lead forms, and Amazon SES CloudWatch analytics in one isolated workspace.
              </p>
            </div>

            <div className="md:col-span-2">
              <h3 className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#141615]/50 uppercase dark:text-white/50">
                Platform
              </h3>
              <ul className="mt-4 space-y-2.5 text-xs text-[#141615]/75 dark:text-white/70">
                <li>
                  <a href="#product-experience" className="hover:text-[#0D5C4D] dark:hover:text-[#2DD4BF]">
                    Product Experience
                  </a>
                </li>
                <li>
                  <a href="#create-campaigns" className="hover:text-[#0D5C4D] dark:hover:text-[#2DD4BF]">
                    Campaign Editor
                  </a>
                </li>
                <li>
                  <a href="#understand-audience" className="hover:text-[#0D5C4D] dark:hover:text-[#2DD4BF]">
                    Audience &amp; Analytics
                  </a>
                </li>
                <li>
                  <a href="#marketing-workflow" className="hover:text-[#0D5C4D] dark:hover:text-[#2DD4BF]">
                    Workflow
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2">
              <h3 className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#141615]/50 uppercase dark:text-white/50">
                Workspace
              </h3>
              <ul className="mt-4 space-y-2.5 text-xs text-[#141615]/75 dark:text-white/70">
                <li>
                  <Link href="/signup" className="hover:text-[#0D5C4D] dark:hover:text-[#2DD4BF]">
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="hover:text-[#0D5C4D] dark:hover:text-[#2DD4BF]">
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link href="/documentation" className="hover:text-[#0D5C4D] dark:hover:text-[#2DD4BF]">
                    Documentation
                  </Link>
                </li>
              </ul>
            </div>

            {/* <div className="md:col-span-3">
              <h3 className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#141615]/50 uppercase dark:text-white/50">
                Legal &amp; Contact
              </h3>
              <ul className="mt-4 space-y-2.5 text-xs text-[#141615]/60 dark:text-white/55">
                <li>Privacy Policy (Placeholder)</li>
                <li>Terms &amp; Conditions (Placeholder)</li>
                <li>support@zozomarket.example (Placeholder)</li>
              </ul>
            </div> */}
          </div>

          <div className="mt-14 flex flex-col items-start justify-between gap-3 border-t border-[#141615]/10 pt-6 font-mono text-[11px] text-[#141615]/50 sm:flex-row sm:items-center dark:border-white/10 dark:text-white/45">
            <span>© {new Date().getFullYear()} ZozoMarket</span>
            <span>Built for clear, measurable email marketing</span>
          </div>
        </div>
      </footer>
    </>
  )
}
