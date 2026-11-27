'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Monitor, Smartphone } from 'lucide-react'
import { ClipReveal, EditorialFrame, Reveal } from '@/components/landing/motion-primitives'
import { cn } from '@/lib/utils'

const EXPERIENCE_STEPS = [
  {
    num: '01',
    title: 'Create an email',
    route: '/email/builder',
    summary:
      'Start from a blank responsive canvas or drop pre-built 1-, 2-, and 3-column sections directly into your campaign.',
    annotation: 'Left toolkit exposes Blocks, Section Layouts, Global Brand Styles, and Workspace Media.',
    mode: 'screen' as const,
    image: '/landing/email-builder-live.png',
    caption: 'ZozoMarket Email Builder · Visual Drag-and-Drop Canvas',
  },
  {
    num: '02',
    title: 'Select a template',
    route: '/email/templates',
    summary:
      'Choose from 15+ editorial, welcome, ecommerce, and SaaS starter layouts that inherit your workspace brand color automatically.',
    annotation: 'Every starter template is editable block-by-block and can be saved as a reusable workspace template.',
    mode: 'templates' as const,
    image: '/template-thumbs/modern-welcome.jpg',
    caption: 'ZozoMarket Starter Templates · Brand-Aware Library',
  },
  {
    num: '03',
    title: 'Edit every detail',
    route: '/email/builder',
    summary:
      'Dial in 4-sided padding, typography scale, CTA button radius, and {{first_name}} merge tags with live inbox test sending.',
    annotation: 'Right inspector splits Content and Style cleanly so marketers never touch raw HTML tables.',
    mode: 'screen' as const,
    image: '/landing/email-builder-live.png',
    caption: 'ZozoMarket Style Inspector · Padding, Typography & Merge Tags',
  },
  {
    num: '04',
    title: 'Manage recipients',
    route: '/contacts',
    summary:
      'Import CSV lists, organize contacts with color-coded tags, and target dynamic segments matching any or all rules.',
    annotation: 'Live recipient estimation shows exactly who receives each broadcast before you hit send.',
    mode: 'screen' as const,
    image: '/landing/contacts-segments-live.png',
    caption: 'ZozoMarket Contacts & Dynamic Segments',
  },
  {
    num: '05',
    title: 'Schedule the campaign',
    route: '/calendar',
    summary:
      'Dispatch immediately via Amazon SES or queue timezone-aware sends across your monthly and annual Campaign Calendar.',
    annotation: 'Click any scheduled campaign on the calendar to inspect, reschedule, or return to draft.',
    mode: 'screen' as const,
    image: '/landing/calendar-live.png',
    caption: 'ZozoMarket Campaign Calendar · Monthly & Annual Send Cadence',
  },
] as const

const MORPH_TEMPLATES = [
  {
    id: 'welcome',
    name: 'Modern Studio Welcome',
    category: 'Onboarding',
    subject: 'Good things start here, {{first_name}}.',
    image: '/template-thumbs/modern-welcome.jpg',
    specs: ['2-column hero + 3-step onboarding strip', 'Auto-inherits workspace brand color', 'Mobile-first stacked cards'],
  },
  {
    id: 'editorial',
    name: 'The Sunday Folio',
    category: 'Editorial Newsletter',
    subject: 'The Quiet Architecture of Slow Work — Vol. IV',
    image: '/template-thumbs/editorial-newsletter.jpg',
    specs: ['Long-form serif masthead & pull-quote', 'High-contrast readable body scale', 'Zero-clutter minimalist footer'],
  },
  {
    id: 'launch',
    name: 'Sora Pro Hardware Launch',
    category: 'Product Release',
    subject: 'Silence, Perfected. Ships globally Dec 4.',
    image: '/template-thumbs/new-product-launch.jpg',
    specs: ['Dark showcase header with feature specs', '3-metric highlight row', 'High-contrast pre-order CTA'],
  },
  {
    id: 'cart',
    name: 'Abandoned Cart Recovery',
    category: 'Ecommerce Automation',
    subject: 'Still thinking it over? Your items are waiting.',
    image: '/template-thumbs/abandoned-shopping-cart.jpg',
    specs: ['Product card block with price & CTA', 'Pairs directly with automation delays', '1-click unsubscribe compliance'],
  },
] as const

export function ChapterProductExperience() {
  const [stepIdx, setStepIdx] = useState(0)
  const [tplIdx, setTplIdx] = useState(0)
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')

  const activeStep = EXPERIENCE_STEPS[stepIdx] ?? EXPERIENCE_STEPS[0]
  const activeTpl = MORPH_TEMPLATES[tplIdx] ?? MORPH_TEMPLATES[0]

  return (
    <>
      {/* ===================================================================== */}
      {/* CHAPTER 2: PRODUCT EXPERIENCE (DEEP PINE GREEN BAND)                  */}
      {/* ===================================================================== */}
      <section
        id="product-experience"
        aria-labelledby="ch2-heading"
        className="scroll-mt-16 bg-[#0D5C4D] text-[#FAF8F5]"
      >
        <div className="mx-auto max-w-[1380px] px-5 py-20 sm:px-8 sm:py-28 lg:px-10 lg:py-32">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-14">
            {/* Left Sticky Editorial Narrative Rail */}
            <div className="lg:col-span-4 lg:sticky lg:top-24 lg:self-start">
              <p className="font-mono text-[11px] tracking-[0.18em] text-[#FFF3E6]/75 uppercase">
                02 / Product Experience
              </p>

              <h2
                id="ch2-heading"
                className="mt-4 font-display text-4xl leading-[1.02] tracking-[-0.02em] text-white sm:text-5xl"
              >
                <ClipReveal>
                  <span>From first draft to inbox,</span>
                </ClipReveal>
                <ClipReveal delay={100}>
                  <span className="italic text-[#FED7AA]">without the friction.</span>
                </ClipReveal>
              </h2>

              <p className="mt-4 text-sm leading-relaxed text-white/75">
                Walk through the actual ZozoMarket workspace—five connected stages designed so your team ships campaigns in minutes, not days.
              </p>

              {/* Hairline 5-Step Interactive Index (Zero Cards) */}
              <ol className="mt-9 divide-y divide-white/15 border-y border-white/15">
                {EXPERIENCE_STEPS.map((step, idx) => {
                  const active = idx === stepIdx
                  return (
                    <li key={step.num}>
                      <button
                        type="button"
                        onClick={() => setStepIdx(idx)}
                        className={cn(
                          'group flex w-full items-start gap-4 py-4 text-left transition-colors cursor-pointer',
                          active ? 'text-white' : 'text-white/60 hover:text-white/90',
                        )}
                      >
                        <span
                          className={cn(
                            'mt-0.5 font-mono text-xs transition-colors',
                            active ? 'font-semibold text-[#F59E0B]' : 'text-white/40 group-hover:text-white/70',
                          )}
                        >
                          {step.num}
                        </span>
                        <div className="flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium tracking-tight">{step.title}</span>
                            <span className="font-mono text-[10px] text-white/45">{step.route}</span>
                          </div>
                          <div
                            className={cn(
                              'grid transition-all duration-300 ease-out',
                              active ? 'mt-2 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                            )}
                          >
                            <p className="overflow-hidden text-xs leading-relaxed text-white/75">
                              {step.summary}
                            </p>
                          </div>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ol>
            </div>

            {/* Right Large Architectural Interface Composition */}
            <div className="lg:col-span-8">
              <Reveal delay={120}>
                {activeStep.mode === 'templates' ? (
                  <div className="border border-white/15 bg-[#0A4A3E] p-5 sm:p-8">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-white/12 pb-3 font-mono text-[11px] tracking-wider text-white/70 uppercase">
                      <span>02 / Real ZozoMarket Starter Templates</span>
                      <span>15+ Layouts · Brand Inherited</span>
                    </div>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                      {[
                        { src: '/template-thumbs/modern-welcome.jpg', name: 'Modern Welcome' },
                        { src: '/template-thumbs/editorial-newsletter.jpg', name: 'The Sunday Folio' },
                        { src: '/template-thumbs/new-product-launch.jpg', name: 'Sora Pro Launch' },
                      ].map((item) => (
                        <div key={item.name} className="group overflow-hidden border border-white/15 bg-white">
                          <div className="relative aspect-[3/4] w-full overflow-hidden">
                            <Image
                              src={item.src}
                              alt={item.name}
                              fill
                              sizes="(max-width: 640px) 100vw, 280px"
                              className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                            />
                          </div>
                          <div className="border-t border-[#141615]/10 bg-[#FAF8F5] px-3 py-2 font-mono text-[10px] tracking-wider text-[#141615] uppercase">
                            {item.name}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <EditorialFrame
                    key={activeStep.num}
                    src={activeStep.image}
                    alt={activeStep.caption}
                    label={`${activeStep.num} · ${activeStep.caption}`}
                    darkFrame
                  />
                )}

                {/* Editorial Annotation Hairline Footer */}
                <div className="mt-5 flex flex-col justify-between gap-3 border-t border-white/15 pt-4 sm:flex-row sm:items-center">
                  <p className="max-w-xl text-xs leading-relaxed text-white/80">
                    <span className="mr-2 font-mono text-[10px] tracking-wider text-[#F59E0B] uppercase">
                      Note {activeStep.num}
                    </span>
                    {activeStep.annotation}
                  </p>
                  <Link
                    href="/signup"
                    className="group inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] tracking-wider text-[#FED7AA] uppercase transition-colors hover:text-white"
                  >
                    Open in workspace
                    <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CHAPTER 3: CREATE BETTER CAMPAIGNS (SPLIT DESKTOP <-> MOBILE MORPH)   */}
      {/* ===================================================================== */}
      <section
        id="create-campaigns"
        aria-labelledby="ch3-heading"
        className="scroll-mt-16 border-b border-[#141615]/10 bg-[#FAF8F5] text-[#141615] dark:border-white/10 dark:bg-[#0E1110] dark:text-[#F4F3EF]"
      >
        <div className="mx-auto max-w-[1380px] px-5 py-20 sm:px-8 sm:py-28 lg:px-10 lg:py-32">
          {/* Asymmetrical Editorial Header */}
          <div className="grid grid-cols-1 gap-6 border-b border-[#141615]/12 pb-12 lg:grid-cols-12 lg:items-end dark:border-white/12">
            <div className="lg:col-span-7">
              <p className="font-mono text-[11px] tracking-[0.18em] text-[#0D5C4D] uppercase dark:text-[#2DD4BF]">
                03 / Create Better Campaigns
              </p>
              <h2
                id="ch3-heading"
                className="mt-4 font-display text-4xl leading-[0.98] tracking-[-0.02em] sm:text-5xl lg:text-6xl"
              >
                <ClipReveal>
                  <span>Craft emails people</span>
                </ClipReveal>
                <ClipReveal delay={110}>
                  <span className="italic text-[#0D5C4D] dark:text-[#2DD4BF]">
                    actually want to open.
                  </span>
                </ClipReveal>
              </h2>
            </div>
            <div className="lg:col-span-5 lg:pl-8">
              <p className="text-sm leading-relaxed text-[#141615]/70 sm:text-[15px] dark:text-white/70">
                Inspect real ZozoMarket email templates below and toggle between desktop and mobile viewports to see how every column, button, and spacing token adapts cleanly.
              </p>
            </div>
          </div>

          {/* Split-Screen Interactive Template & Device Morph */}
          <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            {/* Left Selector Column */}
            <div className="lg:col-span-5">
              {/* Viewport Switcher */}
              <div className="flex items-center justify-between border-b border-[#141615]/12 pb-5 dark:border-white/12">
                <span className="font-mono text-[11px] tracking-wider text-[#141615]/60 uppercase dark:text-white/60">
                  Preview Viewport
                </span>
                <div className="inline-flex border border-[#141615]/15 bg-white p-0.5 dark:border-white/15 dark:bg-[#161918]">
                  <button
                    type="button"
                    onClick={() => setDevice('desktop')}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase transition-colors cursor-pointer',
                      device === 'desktop'
                        ? 'bg-[#141615] text-white dark:bg-white dark:text-[#141615]'
                        : 'text-[#141615]/65 hover:text-[#141615] dark:text-white/65 dark:hover:text-white',
                    )}
                  >
                    <Monitor className="size-3.5" /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setDevice('mobile')}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase transition-colors cursor-pointer',
                      device === 'mobile'
                        ? 'bg-[#141615] text-white dark:bg-white dark:text-[#141615]'
                        : 'text-[#141615]/65 hover:text-[#141615] dark:text-white/65 dark:hover:text-white',
                    )}
                  >
                    <Smartphone className="size-3.5" /> Mobile
                  </button>
                </div>
              </div>

              {/* Template Hairline Selector List */}
              <div className="divide-y divide-[#141615]/10 border-b border-[#141615]/10 dark:divide-white/10 dark:border-white/10">
                {MORPH_TEMPLATES.map((tpl, idx) => {
                  const active = idx === tplIdx
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setTplIdx(idx)}
                      className={cn(
                        'flex w-full items-start justify-between gap-4 py-4 text-left transition-colors cursor-pointer',
                        active ? 'text-[#141615] dark:text-white' : 'text-[#141615]/55 hover:text-[#141615] dark:text-white/55 dark:hover:text-white',
                      )}
                    >
                      <div>
                        <span className="font-mono text-[10px] tracking-wider text-[#0D5C4D] uppercase dark:text-[#2DD4BF]">
                          {tpl.category}
                        </span>
                        <p className="mt-0.5 text-base font-medium tracking-tight">{tpl.name}</p>
                        {active && (
                          <p className="mt-1 font-mono text-[11px] text-[#141615]/60 dark:text-white/60">
                            Subject: &ldquo;{tpl.subject}&rdquo;
                          </p>
                        )}
                      </div>
                      <span
                        className={cn(
                          'mt-2 size-2 shrink-0 rounded-full transition-colors',
                          active ? 'bg-[#EA580C]' : 'bg-transparent',
                        )}
                        aria-hidden
                      />
                    </button>
                  )
                })}
              </div>

              {/* Active Template Architectural Specs */}
              <ul className="mt-6 space-y-2.5 text-xs text-[#141615]/75 dark:text-white/75">
                {activeTpl.specs.map((spec) => (
                  <li key={spec} className="flex items-center gap-2.5">
                    <span className="h-px w-4 bg-[#0D5C4D] dark:bg-[#2DD4BF]" aria-hidden />
                    <span>{spec}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right Light Peach Architectural Stage with Live Width Morph */}
            <div className="bg-[#FFF3E6] p-6 sm:p-10 lg:col-span-7 dark:bg-[#1A1613]">
              <div className="mb-5 flex items-center justify-between font-mono text-[10px] tracking-wider text-[#141615]/60 uppercase dark:text-white/60">
                <span>{activeTpl.name}</span>
                <span>{device === 'desktop' ? '600px · Desktop Inbox' : '320px · Mobile Viewport'}</span>
              </div>

              <div className="flex justify-center">
                <div
                  style={{
                    transition: 'max-width 520ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                  className={cn(
                    'w-full overflow-hidden border border-[#141615]/15 bg-white shadow-[0_28px_70px_-28px_rgba(20,22,21,0.3)]',
                    device === 'desktop' ? 'max-w-[540px]' : 'max-w-[300px] rounded-[24px] border-[6px] border-[#141615]',
                  )}
                >
                  <div className="relative aspect-[3/4] w-full bg-white">
                    <Image
                      key={activeTpl.id}
                      src={activeTpl.image}
                      alt={`${activeTpl.name} rendered email template`}
                      fill
                      sizes="(max-width: 768px) 90vw, 540px"
                      className="object-cover object-top animate-in fade-in duration-300"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
