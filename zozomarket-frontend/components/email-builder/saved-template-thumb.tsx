'use client'

import { useEffect, useRef, useState } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'

type SavedTemplateThumbProps = {
  templateId: string
  name: string
  cachedHtml?: string
  onLoaded: (id: string, html: string) => void
}

export function SavedTemplateThumb({
  templateId,
  name,
  cachedHtml,
  onLoaded,
}: SavedTemplateThumbProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(Boolean(cachedHtml))

  useEffect(() => {
    if (cachedHtml || visible) return
    const el = containerRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [cachedHtml, visible])

  useEffect(() => {
    if (!visible || cachedHtml) return
    let active = true
    api.templates
      .previewHtml(templateId)
      .then((html) => {
        if (active) onLoaded(templateId, html)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [visible, cachedHtml, templateId, onLoaded])

  return (
    <div ref={containerRef} className="relative h-full w-full bg-white">
      {cachedHtml ? (
        <iframe
          key={cachedHtml}
          title={`${name} thumbnail`}
          sandbox=""
          srcDoc={cachedHtml}
          tabIndex={-1}
          className="pointer-events-none absolute top-0 left-0 h-[200%] w-[200%] origin-top-left scale-50 border-0 bg-white"
        />
      ) : (
        <Skeleton className="h-full w-full rounded-none" />
      )}
    </div>
  )
}
