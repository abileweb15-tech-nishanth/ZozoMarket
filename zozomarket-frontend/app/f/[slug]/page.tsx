'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { FormRenderer } from '@/components/forms/form-renderer'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type PublicForm } from '@/lib/api'

function PublicFormContent() {
  const params = useParams<{ slug: string }>()
  const searchParams = useSearchParams()
  const slug = params.slug
  const isEmbed = searchParams.get('embed') === '1'
  const [form, setForm] = useState<PublicForm | null>(null)
  const [closed, setClosed] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!slug) return
    api.forms
      .public(slug)
      .then((loaded) => {
        setForm(loaded)
        void api.forms.view(slug).catch(() => undefined)
      })
      .catch(() => setClosed(true))
  }, [slug])

  useEffect(() => {
    if (!isEmbed || !slug) return
    const node = containerRef.current
    if (!node || typeof ResizeObserver === 'undefined') return

    const sendHeight = () => {
      const height = Math.ceil(node.getBoundingClientRect().height)
      if (height > 0 && window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'zozo-form-height', slug, height }, '*')
      }
    }

    sendHeight()
    const observer = new ResizeObserver(sendHeight)
    observer.observe(node)
    return () => observer.disconnect()
  }, [isEmbed, slug, form])

  if (closed) {
    return (
      <main className={isEmbed ? 'p-2' : 'flex min-h-screen items-center justify-center bg-muted/40 px-4'}>
        <div className="mx-auto w-full max-w-sm rounded-xl border border-border bg-card p-6 text-center shadow-xs">
          <p className="text-sm font-medium text-foreground">Form unavailable</p>
          <p className="mt-1 text-xs text-muted-foreground">This form is not collecting signups right now.</p>
        </div>
      </main>
    )
  }

  if (!form) {
    return (
      <main className={isEmbed ? 'p-2' : 'flex min-h-screen items-center justify-center bg-muted/40 px-4'}>
        <div className="mx-auto w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      </main>
    )
  }

  const rendered = (
    <div ref={containerRef} className={isEmbed ? 'w-full' : 'flex w-full justify-center'}>
      <FormRenderer
        form={form}
        mode="live"
        className={isEmbed ? 'mx-auto shadow-none' : ''}
        onSubmit={(payload) => api.forms.submit(slug, payload)}
      />
    </div>
  )

  if (isEmbed) {
    return <main className="bg-transparent p-1">{rendered}</main>
  }

  if (form.kind === 'Landing Pages') {
    return <main className="min-h-screen bg-muted/40 px-4 py-16">{rendered}</main>
  }
  if (form.kind === 'Popup Forms') {
    return <main className="flex min-h-screen items-center justify-center bg-foreground/50 px-4">{rendered}</main>
  }
  return <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">{rendered}</main>
}

export default function PublicFormPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-muted/40 p-6" />}>
      <PublicFormContent />
    </Suspense>
  )
}
