'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { api, refreshAccessToken } from '@/lib/api'
import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  isSessionExpired,
  touchSessionActivity,
} from '@/lib/session'

export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let idleMinutes = 0
    let active = true

    const bootstrap = async () => {
      if (!getAccessToken()) {
        if (getRefreshToken()) {
          const ok = await refreshAccessToken().catch(() => false)
          if (!active) return
          if (!ok) {
            clearSession()
            router.replace('/login')
            return
          }
        } else {
          router.replace('/login')
          return
        }
      }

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

      if (active) setReady(true)
    }

    void bootstrap()

    const onActivity = () => touchSessionActivity()
    const onSessionSync = () => {
      if (!getAccessToken() && !getRefreshToken()) {
        router.replace('/login')
      }
    }

    window.addEventListener('pointerdown', onActivity, { passive: true })
    window.addEventListener('keydown', onActivity, { passive: true })
    window.addEventListener('storage', onSessionSync)
    window.addEventListener('zozo-session', onSessionSync)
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
      window.removeEventListener('storage', onSessionSync)
      window.removeEventListener('zozo-session', onSessionSync)
      window.clearInterval(timer)
    }
  }, [router])

  if (!ready) return null
  return children
}
