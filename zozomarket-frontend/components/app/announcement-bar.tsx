'use client'

import { useCallback, useEffect, useState } from 'react'
import { Megaphone, X } from 'lucide-react'
import { api } from '@/lib/api'

const DISMISS_KEY = 'zozo.dismissedAnnouncement'

export function AnnouncementBar() {
  const [text, setText] = useState('')
  const [dismissed, setDismissed] = useState(false)

  const sync = useCallback(() => {
    api.auth
      .config()
      .then((cfg) => {
        const next = (cfg.announcement || '').trim()
        setText(next)
        if (!next) {
          setDismissed(false)
          return
        }
        try {
          const saved = window.sessionStorage.getItem(DISMISS_KEY)
          setDismissed(saved === next)
        } catch {
          setDismissed(false)
        }
      })
      .catch(() => {
        // Keep current state if transient network error
      })
  }, [])

  useEffect(() => {
    sync()
    const onFocus = () => sync()
    window.addEventListener('focus', onFocus)
    const timer = window.setInterval(sync, 60_000)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.clearInterval(timer)
    }
  }, [sync])

  if (!text || dismissed) return null

  const handleDismiss = () => {
    setDismissed(true)
    try {
      window.sessionStorage.setItem(DISMISS_KEY, text)
    } catch {
      // Ignore storage errors
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-9 items-center justify-between gap-3 border-b border-amber-500/25 bg-amber-500/10 px-4 py-1.5 text-xs text-foreground md:px-6"
    >
      <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
        <Megaphone className="size-3.5 shrink-0 text-amber-500" aria-hidden />
        <p className="truncate font-medium" title={text}>
          {text}
        </p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss announcement"
        className="shrink-0 rounded p-0.5 text-muted-foreground transition-colors hover:bg-amber-500/15 hover:text-foreground"
      >
        <X className="size-3.5" />
      </button>
    </div>
  )
}
