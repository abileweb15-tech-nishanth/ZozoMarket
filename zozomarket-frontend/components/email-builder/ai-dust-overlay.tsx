'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export type DustPhase = 'idle' | 'building' | 'dissolving'

interface AIEmailDustOverlayProps {
  phase: DustPhase
  stageLabel: string
  onCancel?: () => void
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  alpha: number
  twinkleSpeed: number
  twinkleOffset: number
  color: string
  burstVx: number
  burstVy: number
}

// Single cohesive warm amber dust tone matching ZozoMarket's primary brand color
const DUST_RGB = '245, 158, 11'

export function AIEmailDustOverlay({ phase, stageLabel, onCancel }: AIEmailDustOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const phaseRef = useRef<DustPhase>(phase)
  phaseRef.current = phase

  useEffect(() => {
    if (phase === 'idle') return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) return

    let width = 0
    let height = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(rect.width, 1)
      height = Math.max(rect.height, 1)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    const count = Math.min(1400, Math.max(850, Math.floor((width * height) / 260)))
    const cx = width / 2
    const cy = height / 2

    const particles: Particle[] = Array.from({ length: count }, () => {
      const x = Math.random() * width
      const y = Math.random() * height
      const dx = x - cx
      const dy = y - cy
      const dist = Math.max(Math.hypot(dx, dy), 20)
      const burstSpeed = 1.4 + Math.random() * 3.0
      return {
        x,
        y,
        vx: (Math.random() - 0.5) * 0.45,
        vy: -0.15 - Math.random() * 0.4,
        radius: 0.55 + Math.random() * 0.9,
        alpha: 0.3 + Math.random() * 0.65,
        twinkleSpeed: 0.03 + Math.random() * 0.065,
        twinkleOffset: Math.random() * Math.PI * 2,
        color: DUST_RGB,
        burstVx: (dx / dist) * burstSpeed + (Math.random() - 0.5) * 1.1,
        burstVy: (dy / dist) * burstSpeed - 0.7 - Math.random() * 1.0,
      }
    })

    let rafId = 0
    let tick = 0
    let dissolveProgress = 0

    const draw = () => {
      tick += 1
      ctx.clearRect(0, 0, width, height)

      const isDissolving = phaseRef.current === 'dissolving'
      if (isDissolving) {
        dissolveProgress = Math.min(1, dissolveProgress + 0.028)
      }

      const globalFade = isDissolving ? Math.max(0, 1 - dissolveProgress * 1.15) : 1

      for (const p of particles) {
        if (isDissolving) {
          p.x += p.burstVx
          p.y += p.burstVy
          p.burstVx *= 0.985
          p.burstVy *= 0.985
        } else {
          // Gentle organic swirl + upward stardust drift
          const swirl = Math.sin(tick * 0.015 + p.twinkleOffset) * 0.35
          p.x += p.vx + swirl
          p.y += p.vy
          if (p.y < -10) {
            p.y = height + 8
            p.x = Math.random() * width
          }
          if (p.x < -10) p.x = width + 8
          if (p.x > width + 10) p.x = -8
        }

        const twinkle = 0.4 + 0.6 * Math.sin(tick * p.twinkleSpeed + p.twinkleOffset)
        const opacity = p.alpha * twinkle * globalFade
        if (opacity <= 0.01) continue

        // Ultra-fast crisp micro-dust grain (10x faster than arc for 1,200+ particles at 60fps)
        const size = p.radius * 1.5
        ctx.fillStyle = `rgba(${p.color}, ${opacity.toFixed(3)})`
        ctx.fillRect(p.x, p.y, size, size)
      }

      if (!isDissolving || dissolveProgress < 1) {
        rafId = requestAnimationFrame(draw)
      }
    }

    rafId = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [phase === 'idle']) // Re-initialize only when transitioning out of/into idle

  if (phase === 'idle') return null

  return (
    <div
      aria-live="polite"
      className={cn(
        'absolute inset-0 z-20 flex flex-col items-center justify-center overflow-hidden rounded-[inherit] transition-all duration-500',
        phase === 'building'
          ? 'bg-card/96 backdrop-blur-md opacity-100'
          : 'pointer-events-none bg-transparent backdrop-blur-none opacity-0',
      )}
    >
      {/* Animated Stardust Particle Canvas */}
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 size-full" />

      {/* Centered Status Pill during Building */}
      {phase === 'building' && (
        <div className="relative z-10 mx-4 flex items-center gap-3 rounded-full border border-primary/40 bg-card/95 px-4 py-2 shadow-xl ring-4 ring-primary/10 backdrop-blur-md">
          <div className="relative flex size-7 shrink-0 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-primary/25" />
            <img
              src="/zozo-ai-icon.png"
              alt="Zozo AI"
              className="relative size-6 object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">Building your email…</p>
            <p className="truncate text-[11px] text-muted-foreground">{stageLabel}</p>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel generation"
              title="Cancel"
              className="ml-1 inline-flex size-6 cursor-pointer items-center justify-center rounded-full border border-border bg-muted/60 text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
