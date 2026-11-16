'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { clearSession, getAccessToken, isSessionExpired, touchSessionActivity } from '@/lib/session'

export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace('/login')
      return
    }
    let idleMinutes = 0
    let active = true

    api.auth
      .config()
      .then((cfg) => {
        if (!active) return
        idleMinutes = cfg.sessionIdleMinutes ?? 0
        if (idleMinutes > 0 && isSessionExpired(idleMinutes)) {
          clearSession()
          router.replace('/login')
          return
        }
        touchSessionActivity()
      })
      .catch(() => {
        touchSessionActivity()
      })

    setReady(true)

    const onActivity = () => touchSessionActivity()
    window.addEventListener('pointerdown', onActivity, { passive: true })
    window.addEventListener('keydown', onActivity, { passive: true })
    const timer = window.setInterval(() => {
      if (idleMinutes > 0 && isSessionExpired(idleMinutes)) {
        clearSession()
        router.replace('/login')
      }
    }, 30_000)

    return () => {
      active = false
      window.removeEventListener('pointerdown', onActivity)
      window.removeEventListener('keydown', onActivity)
      window.clearInterval(timer)
    }
  }, [router])

  if (!ready) return null
  return children
}
