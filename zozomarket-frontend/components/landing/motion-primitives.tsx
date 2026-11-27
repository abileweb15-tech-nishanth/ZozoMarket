'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { ArrowUpRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'

const EASE_EDITORIAL = 'cubic-bezier(0.22, 1, 0.36, 1)'

export function ClipReveal({
  children,
  delay = 0,
  immediate = false,
  className,
}: {
  children: React.ReactNode
  delay?: number
  immediate?: boolean
  className?: string
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(true)
      return
    }
    if (immediate) {
      const id = window.requestAnimationFrame(() => setShown(true))
      return () => window.cancelAnimationFrame(id)
    }
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShown(true)
          observer.disconnect()
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -24px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [immediate])

  return (
    <div ref={ref} className={cn('overflow-hidden', className)}>
      <div
        style={{
          transitionProperty: 'transform, opacity',
          transitionDuration: '820ms',
          transitionTimingFunction: EASE_EDITORIAL,
          transitionDelay: `${delay}ms`,
        }}
        className={cn(
          'will-change-transform',
          shown ? 'translate-y-0 opacity-100' : 'translate-y-[105%] opacity-0',
        )}
      >
        {children}
      </div>
    </div>
  )
}

export function Reveal({
  children,
  className,
  delay = 0,
  direction = 'up',
}: {
  children: React.ReactNode
  className?: string
  delay?: number
  direction?: 'up' | 'left' | 'right' | 'scale'
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -30px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const hidden =
    direction === 'up'
      ? 'translate-y-7 opacity-0'
      : direction === 'left'
        ? '-translate-x-7 opacity-0'
        : direction === 'right'
          ? 'translate-x-7 opacity-0'
          : 'scale-[0.97] opacity-0'

  return (
    <div
      ref={ref}
      style={{
        transitionProperty: 'transform, opacity',
        transitionDuration: '760ms',
        transitionTimingFunction: EASE_EDITORIAL,
        transitionDelay: `${delay}ms`,
      }}
      className={cn(
        'will-change-transform',
        visible ? 'translate-x-0 translate-y-0 scale-100 opacity-100' : hidden,
        className,
      )}
    >
      {children}
    </div>
  )
}

export function ScrollParallax({
  children,
  speed = 26,
  className,
}: {
  children: React.ReactNode
  speed?: number
  className?: string
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [offset, setOffset] = useState(0)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (window.innerWidth < 1024) return

    let raf = 0
    const update = () => {
      const el = ref.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const viewportH = window.innerHeight || 900
      const progress = (rect.top + rect.height / 2 - viewportH / 2) / viewportH
      const clamped = Math.max(-1, Math.min(1, progress))
      setOffset(clamped * speed)
    }

    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
    }
  }, [speed])

  return (
    <div
      ref={ref}
      style={{ transform: `translate3d(0, ${offset.toFixed(1)}px, 0)` }}
      className={cn('will-change-transform', className)}
    >
      {children}
    </div>
  )
}

export function PointerTilt({
  children,
  maxDeg = 1.4,
  className,
}: {
  children: React.ReactNode
  maxDeg?: number
  className?: string
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 })

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width - 0.5
    const py = (e.clientY - rect.top) / rect.height - 0.5
    setTilt({ rx: -py * maxDeg * 2, ry: px * maxDeg * 2 })
  }

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
      style={{
        transform: `perspective(1400px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
        transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className={cn('will-change-transform', className)}
    >
      {children}
    </div>
  )
}

export function AnimatedNumber({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  duration = 1150,
}: {
  value: number
  prefix?: string
  suffix?: string
  decimals?: number
  duration?: number
}) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const [display, setDisplay] = useState(value)
  const [started, setStarted] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setStarted(true)
          observer.disconnect()
        }
      },
      { threshold: 0.25 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!started) return
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(value)
      return
    }
    let raf = 0
    const startTime = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      setDisplay(value * eased)
      if (p < 1) {
        raf = requestAnimationFrame(tick)
      } else {
        setDisplay(value)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [started, value, duration])

  const formatted =
    decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString('en-US')

  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  )
}

export function EditorialFrame({
  src,
  alt,
  label,
  darkFrame = false,
  priority = false,
  className,
}: {
  src: string
  alt: string
  label?: string
  darkFrame?: boolean
  priority?: boolean
  className?: string
}) {
  const [zoomed, setZoomed] = useState(false)

  useEffect(() => {
    if (!zoomed) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoomed])

  return (
    <>
      <figure
        className={cn(
          'group relative overflow-hidden border transition-shadow duration-300',
          darkFrame
            ? 'border-white/14 bg-[#1A1D1B] shadow-2xl'
            : 'border-[#141615]/12 bg-white shadow-[0_24px_60px_-24px_rgba(20,22,21,0.22)] dark:border-white/12 dark:bg-[#161918]',
          className,
        )}
      >
        <div className="relative aspect-[16/10] w-full overflow-hidden">
          <Image
            src={src}
            alt={alt}
            fill
            priority={priority}
            sizes="(max-width: 768px) 100vw, (max-width: 1280px) 85vw, 1080px"
            className="object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.015]"
          />
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label={`Inspect ${alt}`}
            className="absolute right-3 bottom-3 inline-flex items-center gap-1 border border-[#141615]/15 bg-[#FAF8F5]/95 px-2.5 py-1 font-mono text-[10px] font-medium tracking-wider text-[#141615] uppercase opacity-0 shadow-sm backdrop-blur-xs transition-all duration-200 hover:bg-[#0D5C4D] hover:text-white group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            Inspect <ArrowUpRight className="size-3" aria-hidden />
          </button>
        </div>
        {label && (
          <figcaption
            className={cn(
              'flex items-center justify-between border-t px-4 py-2 font-mono text-[10px] tracking-wider uppercase',
              darkFrame
                ? 'border-white/10 text-white/55'
                : 'border-[#141615]/10 text-[#141615]/60 dark:border-white/10 dark:text-white/55',
            )}
          >
            <span>{label}</span>
            <button
              type="button"
              onClick={() => setZoomed(true)}
              className="underline decoration-current/40 underline-offset-4 transition-colors hover:text-[#EA580C] cursor-pointer"
            >
              Full view
            </button>
          </figcaption>
        )}
      </figure>

      {zoomed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D100F]/85 p-4 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[92dvh] w-full max-w-6xl overflow-hidden border border-white/15 bg-[#141615] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
              <span className="font-mono text-[11px] tracking-wider text-white/75 uppercase">{alt}</span>
              <button
                type="button"
                onClick={() => setZoomed(false)}
                aria-label="Close full-screen preview"
                className="inline-flex size-7 items-center justify-center border border-white/15 text-white/80 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="relative aspect-[16/10] w-full bg-[#0E1110]">
              <Image src={src} alt={alt} fill sizes="95vw" className="object-contain object-top" />
            </div>
          </div>
        </div>
      )}
    </>
  )
}
