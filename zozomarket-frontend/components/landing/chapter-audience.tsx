'use client'

import { useEffect, useRef, useState } from 'react'
import {
  AnimatedNumber,
  ClipReveal,
  EditorialFrame,
  Reveal,
  ScrollParallax,
} from '@/components/landing/motion-primitives'
import { cn } from '@/lib/utils'

type TelemetrySource = 'workspace' | 'cloudwatch'

const TELEMETRY_DATA: Record<
  TelemetrySource,
  {
    subtitle: string
    points: Array<{ label: string; delivered: number; opens: number; clicks: number; openPct: string; clickPct: string }>
    kpis: Array<{ label: string; value: number; suffix: string; decimals: number; note: string }>
  }
> = {
  workspace: {
    subtitle: 'Workspace DB telemetry across broadcasts and automated journeys',
    points: [
      { label: 'Nov 15', delivered: 1420, opens: 655, clicks: 175, openPct: '46.1%', clickPct: '12.3%' },
      { label: 'Nov 17', delivered: 1890, opens: 890, clicks: 242, openPct: '47.1%', clickPct: '12.8%' },
      { label: 'Nov 19', delivered: 1640, opens: 795, clicks: 214, openPct: '48.5%', clickPct: '13.0%' },
      { label: 'Nov 21', delivered: 2380, opens: 1170, clicks: 318, openPct: '49.2%', clickPct: '13.4%' },
      { label: 'Nov 23', delivered: 2150, opens: 1080, clicks: 295, openPct: '50.2%', clickPct: '13.7%' },
      { label: 'Nov 25', delivered: 2790, opens: 1425, clicks: 398, openPct: '51.1%', clickPct: '14.3%' },
      { label: 'Nov 27', delivered: 2540, opens: 1295, clicks: 356, openPct: '51.0%', clickPct: '14.0%' },
    ],
    kpis: [
      { label: 'Delivery Rate', value: 99.4, suffix: '%', decimals: 1, note: '15,733 of 15,830 sent' },
      { label: 'Avg. Open Rate', value: 49.2, suffix: '%', decimals: 1, note: 'Verified unique opens' },
      { label: 'Avg. Click Rate', value: 13.1, suffix: '%', decimals: 1, note: 'Tracked CTA clicks' },
      { label: 'Bounce Rate', value: 0.6, suffix: '%', decimals: 1, note: 'Auto-suppressed via SQS' },
    ],
  },
  cloudwatch: {
    subtitle: 'Direct AWS/SES CloudWatch metric buckets (24h hourly · 7d / 30d / 90d daily)',
    points: [
      { label: 'Nov 15', delivered: 1680, opens: 810, clicks: 215, openPct: '48.2%', clickPct: '12.8%' },
      { label: 'Nov 17', delivered: 2110, opens: 1025, clicks: 274, openPct: '48.6%', clickPct: '13.0%' },
      { label: 'Nov 19', delivered: 1840, opens: 910, clicks: 248, openPct: '49.5%', clickPct: '13.5%' },
      { label: 'Nov 21', delivered: 2490, opens: 1245, clicks: 342, openPct: '50.0%', clickPct: '13.7%' },
      { label: 'Nov 23', delivered: 2325, opens: 1140, clicks: 312, openPct: '49.0%', clickPct: '13.4%' },
      { label: 'Nov 25', delivered: 2664, opens: 1345, clicks: 378, openPct: '50.5%', clickPct: '14.2%' },
      { label: 'Nov 27', delivered: 2810, opens: 1440, clicks: 410, openPct: '51.2%', clickPct: '14.6%' },
    ],
    kpis: [
      { label: 'SES Delivered', value: 17919, suffix: '', decimals: 0, note: '99.4% CloudWatch delivery' },
      { label: 'CloudWatch Opens', value: 49.3, suffix: '%', decimals: 1, note: '8,840 open events' },
      { label: 'CloudWatch CTR', value: 13.5, suffix: '%', decimals: 1, note: '2,426 click events' },
      { label: 'Complaint Rate', value: 0.02, suffix: '%', decimals: 2, note: 'Reputation protected' },
    ],
  },
}

const SUBSCRIBER_PRESETS = [
  { name: 'Elena', email: 'elena.rostova@verve.design', segment: 'VIP Customers' },
  { name: 'Marcus', email: 'm.sterling@kinetix.io', segment: 'Product Launch' },
  { name: 'Aria', email: 'aria.chen@lumina.co', segment: 'Newsletter Weekly' },
] as const

function buildSmoothPath(values: number[], maxVal: number, width: number, height: number): string {
  const padX = 24
  const padY = 20
  const usableW = width - padX * 2
  const usableH = height - padY * 2
  const coords = values.map((v, i) => ({
    x: padX + (i / (values.length - 1)) * usableW,
    y: padY + usableH - (v / maxVal) * usableH,
  }))
  if (coords.length < 2) return ''
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`
  for (let i = 0; i < coords.length - 1; i++) {
    const curr = coords[i]
    const next = coords[i + 1]
    const cx = ((curr.x + next.x) / 2).toFixed(1)
    d += ` C ${cx} ${curr.y.toFixed(1)}, ${cx} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`
  }
  return d
}

export function ChapterAudience() {
  const [source, setSource] = useState<TelemetrySource>('workspace')
  const [hoveredIdx, setHoveredIdx] = useState<number>(5)
  const [graphDrawn, setGraphDrawn] = useState(false)
  const graphRef = useRef<HTMLDivElement | null>(null)

  const [creationTab, setCreationTab] = useState<'personalization' | 'roadmap'>('personalization')
  const [presetIdx, setPresetIdx] = useState(0)
  const [typedName, setTypedName] = useState('Elena')

  useEffect(() => {
    const el = graphRef.current
    if (!el) return
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setGraphDrawn(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setGraphDrawn(true)
          observer.disconnect()
        }
      },
      { threshold: 0.25 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const activeTelemetry = TELEMETRY_DATA[source]
  const activePoint = activeTelemetry.points[hoveredIdx] ?? activeTelemetry.points[0]
  const activePreset = SUBSCRIBER_PRESETS[presetIdx] ?? SUBSCRIBER_PRESETS[0]
  const resolvedName = typedName.trim() || activePreset.name

  const svgW = 860
  const svgH = 240
  const maxVal = 3000
  const deliveredPath = buildSmoothPath(
    activeTelemetry.points.map((p) => p.delivered),
    maxVal,
    svgW,
    svgH,
  )
  const opensPath = buildSmoothPath(
    activeTelemetry.points.map((p) => p.opens),
    maxVal,
    svgW,
    svgH,
  )
  const clicksPath = buildSmoothPath(
    activeTelemetry.points.map((p) => p.clicks),
    maxVal,
    svgW,
    svgH,
  )

  return (
    <>
      {/* ===================================================================== */}
      {/* CHAPTER 4: UNDERSTAND YOUR AUDIENCE (DARK CHARCOAL PRECISION BAND)    */}
      {/* ===================================================================== */}
      <section
        id="understand-audience"
        aria-labelledby="ch4-heading"
        className="scroll-mt-16 bg-[#141615] text-[#F4F3EF]"
      >
        <div className="mx-auto max-w-[1380px] px-5 py-20 sm:px-8 sm:py-28 lg:px-10 lg:py-32">
          {/* Top Asymmetrical Header + Source Switch */}
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] tracking-[0.18em] text-[#2DD4BF] uppercase">
                04 / Understand Your Audience
              </p>
              <h2
                id="ch4-heading"
                className="mt-4 font-display text-4xl leading-[0.98] tracking-[-0.02em] text-white sm:text-5xl lg:text-6xl"
              >
                <ClipReveal>
                  <span>Know who is listening,</span>
                </ClipReveal>
                <ClipReveal delay={110}>
                  <span className="italic text-[#F59E0B]">and why they clicked.</span>
                </ClipReveal>
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-white/65 sm:text-[15px]">
                {activeTelemetry.subtitle}
              </p>
            </div>

            <div className="flex flex-col items-start gap-2 lg:items-end">
              <div className="inline-flex border border-white/15 bg-white/[0.03] p-0.5">
                <button
                  type="button"
                  onClick={() => setSource('workspace')}
                  className={cn(
                    'px-3.5 py-2 font-mono text-[11px] tracking-wider uppercase transition-colors cursor-pointer',
                    source === 'workspace'
                      ? 'bg-[#0D5C4D] text-white'
                      : 'text-white/55 hover:text-white',
                  )}
                >
                  Workspace Analytics
                </button>
                <button
                  type="button"
                  onClick={() => setSource('cloudwatch')}
                  className={cn(
                    'px-3.5 py-2 font-mono text-[11px] tracking-wider uppercase transition-colors cursor-pointer',
                    source === 'cloudwatch'
                      ? 'bg-[#0D5C4D] text-white'
                      : 'text-white/55 hover:text-white',
                  )}
                >
                  AWS SES CloudWatch
                </button>
              </div>
              <span className="font-mono text-[10px] tracking-wider text-white/40 uppercase">
                Illustrative sample telemetry · Hover points to inspect
              </span>
            </div>
          </div>

          {/* Hairline Counting KPI Strip (Zero Cards) */}
          <dl className="mt-12 grid grid-cols-2 divide-y divide-white/12 border-y border-white/12 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {activeTelemetry.kpis.map((kpi) => (
              <div key={kpi.label} className="py-6 pr-6 lg:px-6 lg:first:pl-0">
                <dt className="font-mono text-[10px] tracking-[0.16em] text-white/50 uppercase">
                  {kpi.label}
                </dt>
                <dd className="mt-2 font-display text-4xl tracking-tight text-white sm:text-5xl">
                  <AnimatedNumber value={kpi.value} suffix={kpi.suffix} decimals={kpi.decimals} />
                </dd>
                <p className="mt-1 text-xs text-white/50">{kpi.note}</p>
              </div>
            ))}
          </dl>

          {/* Scroll-Drawn Interactive SVG Line Graph */}
          <div ref={graphRef} className="mt-10 border border-white/12 bg-[#1A1D1B] p-5 sm:p-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex flex-wrap items-center gap-6 font-mono text-xs">
                <span className="text-white/50 uppercase">{activePoint.label}</span>
                <span className="text-[#2DD4BF]">
                  Delivered: <strong>{activePoint.delivered.toLocaleString()}</strong>
                </span>
                <span className="text-[#F59E0B]">
                  Opens: <strong>{activePoint.opens.toLocaleString()}</strong> ({activePoint.openPct})
                </span>
                <span className="text-white">
                  Clicks: <strong>{activePoint.clicks.toLocaleString()}</strong> ({activePoint.clickPct})
                </span>
              </div>
              <span className="font-mono text-[10px] tracking-wider text-white/40 uppercase">
                PDF &amp; CSV Export Ready
              </span>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="h-56 w-full min-w-[540px]"
                role="img"
                aria-label="Animated email delivery, open, and click trend graph"
              >
                {/* Horizontal Hairlines */}
                {[40, 100, 160, 220].map((y) => (
                  <line
                    key={y}
                    x1={24}
                    x2={svgW - 24}
                    y1={y}
                    y2={y}
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth={1}
                  />
                ))}

                {/* Delivered Line */}
                <path
                  d={deliveredPath}
                  fill="none"
                  stroke="#2DD4BF"
                  strokeWidth={2.2}
                  pathLength={1}
                  strokeDasharray={1}
                  strokeDashoffset={graphDrawn ? 0 : 1}
                  style={{ transition: 'stroke-dashoffset 1350ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                />

                {/* Opens Line */}
                <path
                  d={opensPath}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth={2.2}
                  pathLength={1}
                  strokeDasharray={1}
                  strokeDashoffset={graphDrawn ? 0 : 1}
                  style={{
                    transition: 'stroke-dashoffset 1350ms cubic-bezier(0.22, 1, 0.36, 1) 180ms',
                  }}
                />

                {/* Clicks Line */}
                <path
                  d={clicksPath}
                  fill="none"
                  stroke="rgba(255,255,255,0.65)"
                  strokeWidth={1.8}
                  pathLength={1}
                  strokeDasharray={1}
                  strokeDashoffset={graphDrawn ? 0 : 1}
                  style={{
                    transition: 'stroke-dashoffset 1350ms cubic-bezier(0.22, 1, 0.36, 1) 340ms',
                  }}
                />

                {/* Interactive Scrub Columns */}
                {activeTelemetry.points.map((pt, idx) => {
                  const x = 24 + (idx / (activeTelemetry.points.length - 1)) * (svgW - 48)
                  const yDeliv = 20 + (svgH - 40) - (pt.delivered / maxVal) * (svgH - 40)
                  const yOpen = 20 + (svgH - 40) - (pt.opens / maxVal) * (svgH - 40)
                  const isHovered = idx === hoveredIdx
                  return (
                    <g
                      key={pt.label}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onClick={() => setHoveredIdx(idx)}
                      className="cursor-pointer"
                    >
                      <rect x={x - 36} y={0} width={72} height={svgH} fill="transparent" />
                      {isHovered && (
                        <line
                          x1={x}
                          x2={x}
                          y1={16}
                          y2={svgH - 18}
                          stroke="rgba(255,255,255,0.2)"
                          strokeDasharray="3 3"
                        />
                      )}
                      <circle
                        cx={x}
                        cy={yDeliv}
                        r={isHovered ? 5 : 3}
                        fill="#2DD4BF"
                        className="transition-all duration-150"
                      />
                      <circle
                        cx={x}
                        cy={yOpen}
                        r={isHovered ? 5 : 3}
                        fill="#F59E0B"
                        className="transition-all duration-150"
                      />
                      <text
                        x={x}
                        y={svgH - 2}
                        textAnchor="middle"
                        fill={isHovered ? '#FFFFFF' : 'rgba(255,255,255,0.45)'}
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                      >
                        {pt.label}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          </div>

          {/* Asymmetrical Parallax Real Platform Screens */}
          <div className="mt-14 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7">
              <ScrollParallax speed={-16}>
                <EditorialFrame
                  src="/landing/analytics-cloudwatch-live.png"
                  alt="ZozoMarket AWS SES CloudWatch Analytics Screen"
                  label="Live Screen · AWS SES CloudWatch Telemetry & Campaign Comparison"
                  darkFrame
                />
              </ScrollParallax>
            </div>
            <div className="lg:col-span-5 lg:mt-16">
              <ScrollParallax speed={18}>
                <EditorialFrame
                  src="/landing/contacts-segments-live.png"
                  alt="ZozoMarket Contacts and Dynamic Segments Screen"
                  label="Live Screen · Contacts, Color Tags & Dynamic Segments"
                  darkFrame
                />
              </ScrollParallax>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CHAPTER 5: SMARTER EMAIL CREATION (PERSONALIZATION & ROADMAP STUDIO)  */}
      {/* ===================================================================== */}
      <section
        id="smart-creation"
        aria-labelledby="ch5-heading"
        className="scroll-mt-16 border-b border-[#141615]/10 bg-[#FAF8F5] text-[#141615] dark:border-white/10 dark:bg-[#0E1110] dark:text-[#F4F3EF]"
      >
        <div className="mx-auto max-w-[1380px] px-5 py-20 sm:px-8 sm:py-28 lg:px-10 lg:py-32">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
            {/* Left Editorial Narrative */}
            <Reveal className="lg:col-span-5">
              <p className="font-mono text-[11px] tracking-[0.18em] text-[#0D5C4D] uppercase dark:text-[#2DD4BF]">
                05 / Smarter Email Creation
              </p>
              <h2
                id="ch5-heading"
                className="mt-4 font-display text-4xl leading-[0.98] tracking-[-0.02em] sm:text-5xl"
              >
                Every subscriber reads a message{' '}
                <span className="italic text-[#0D5C4D] dark:text-[#2DD4BF]">written for them.</span>
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#141615]/70 sm:text-[15px] dark:text-white/70">
                Use live dynamic merge tags and workspace brand inheritance today—while previewing our upcoming generative AI subject-line and copy assistant on the roadmap.
              </p>

              <div className="mt-8 flex border-b border-[#141615]/12 dark:border-white/12">
                <button
                  type="button"
                  onClick={() => setCreationTab('personalization')}
                  className={cn(
                    'border-b-2 px-1 pb-3 mr-6 font-mono text-[11px] tracking-wider uppercase transition-colors cursor-pointer',
                    creationTab === 'personalization'
                      ? 'border-[#0D5C4D] font-semibold text-[#0D5C4D] dark:border-[#2DD4BF] dark:text-[#2DD4BF]'
                      : 'border-transparent text-[#141615]/50 hover:text-[#141615] dark:text-white/50 dark:hover:text-white',
                  )}
                >
                  Live Merge Engine
                </button>
                <button
                  type="button"
                  onClick={() => setCreationTab('roadmap')}
                  className={cn(
                    'border-b-2 px-1 pb-3 font-mono text-[11px] tracking-wider uppercase transition-colors cursor-pointer',
                    creationTab === 'roadmap'
                      ? 'border-[#EA580C] font-semibold text-[#EA580C]'
                      : 'border-transparent text-[#141615]/50 hover:text-[#141615] dark:text-white/50 dark:hover:text-white',
                  )}
                >
                  AI Assistant (Roadmap)
                </button>
              </div>
            </Reveal>

            {/* Right Interactive Editorial Sheet */}
            <Reveal delay={120} className="lg:col-span-7">
              {creationTab === 'personalization' ? (
                <div className="border border-[#141615]/14 bg-white dark:border-white/12 dark:bg-[#151817]">
                  {/* Contact Selector Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141615]/10 bg-[#FFF7EE] px-5 py-3.5 dark:border-white/10 dark:bg-[#1B1815]">
                    <div className="flex flex-wrap items-center gap-2">
                      {SUBSCRIBER_PRESETS.map((sub, idx) => (
                        <button
                          key={sub.email}
                          type="button"
                          onClick={() => {
                            setPresetIdx(idx)
                            setTypedName(sub.name)
                          }}
                          className={cn(
                            'px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer',
                            presetIdx === idx && typedName === sub.name
                              ? 'bg-[#0D5C4D] text-white'
                              : 'border border-[#141615]/15 bg-white text-[#141615]/75 hover:text-[#141615] dark:border-white/15 dark:bg-[#141615] dark:text-white/75',
                          )}
                        >
                          {sub.name}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={typedName}
                      onChange={(e) => setTypedName(e.target.value)}
                      placeholder="Type any first name…"
                      aria-label="Test subscriber first name"
                      className="h-8 w-44 border border-[#141615]/20 bg-white px-2.5 font-mono text-xs text-[#141615] focus:border-[#0D5C4D] focus:outline-none dark:border-white/20 dark:bg-[#0E1110] dark:text-white"
                    />
                  </div>

                  {/* Live Source -> Output Comparison */}
                  <div className="grid grid-cols-1 divide-y divide-[#141615]/10 sm:grid-cols-2 sm:divide-x sm:divide-y-0 dark:divide-white/10">
                    <div className="p-6">
                      <p className="font-mono text-[10px] tracking-wider text-[#141615]/50 uppercase dark:text-white/50">
                        Builder Template Tokens
                      </p>
                      <p className="mt-3 font-mono text-xs leading-relaxed text-[#141615] dark:text-white/90">
                        Subject: Welcome to Solstice,{' '}
                        <span className="bg-[#FFF3E6] px-1 text-[#0D5C4D] dark:bg-[#0D5C4D]/40 dark:text-[#2DD4BF]">
                          {'{{first_name}}'}
                        </span>
                        <br />
                        <br />
                        Hi{' '}
                        <span className="bg-[#FFF3E6] px-1 text-[#0D5C4D] dark:bg-[#0D5C4D]/40 dark:text-[#2DD4BF]">
                          {'{{first_name}}'}
                        </span>
                        , your early access for{' '}
                        <span className="bg-[#FFF3E6] px-1 text-[#0D5C4D] dark:bg-[#0D5C4D]/40 dark:text-[#2DD4BF]">
                          {'{{email}}'}
                        </span>{' '}
                        is now active.
                      </p>
                    </div>
                    <div className="bg-[#FAF8F5] p-6 dark:bg-[#111413]">
                      <p className="font-mono text-[10px] tracking-wider text-[#0D5C4D] uppercase dark:text-[#2DD4BF]">
                        Rendered Subscriber Inbox · {activePreset.segment}
                      </p>
                      <p className="mt-3 text-sm leading-relaxed text-[#141615] dark:text-white">
                        <strong>Welcome to Solstice, {resolvedName}</strong>
                        <br />
                        <br />
                        Hi <span className="underline decoration-[#EA580C] underline-offset-4">{resolvedName}</span>, your early access for{' '}
                        <span className="font-medium">{activePreset.email}</span> is now active.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="border border-[#141615]/14 bg-white p-6 dark:border-white/12 dark:bg-[#151817]">
                  <div className="flex items-center justify-between border-b border-[#141615]/10 pb-3 dark:border-white/10">
                    <span className="font-mono text-[11px] font-medium tracking-wider text-[#EA580C] uppercase">
                      Upcoming · Generative AI Copy &amp; Subject Assistant
                    </span>
                    <span className="font-mono text-[10px] text-[#141615]/50 uppercase dark:text-white/50">
                      Roadmap Concept
                    </span>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-[#141615]/70 dark:text-white/70">
                    Planned directly inside the Email Builder inspector: generate subject line variants, tighten body copy, and refine tone from a one-sentence campaign brief.
                  </p>
                  <div className="mt-5 divide-y divide-[#141615]/10 border-y border-[#141615]/10 dark:divide-white/10 dark:border-white/10">
                    {[
                      'Early VIP Access: Meet the Autumn Studio Collection',
                      '{{first_name}}, your 48-hour member preview is live',
                      'Crafted for focus: 3 tactile workspace upgrades inside',
                    ].map((line, i) => (
                      <div key={line} className="flex items-center justify-between py-3 text-xs">
                        <span className="font-medium text-[#141615] dark:text-white">{line}</span>
                        <span className="font-mono text-[10px] text-[#0D5C4D] uppercase dark:text-[#2DD4BF]">
                          Variant 0{i + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Reveal>
          </div>
        </div>
      </section>
    </>
  )
}
