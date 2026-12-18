'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api, refreshAccessToken } from '@/lib/api'
import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  isSessionExpired,
  loadUser,
  touchSessionActivity,
} from '@/lib/session'

export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [maintenance, setMaintenance] = useState<{ active: boolean; message: string }>({
    active: false,
    message: '',
  })
  const [retrying, setRetrying] = useState(false)

  const checkConfig = useCallback(async () => {
    try {
      const cfg = await api.auth.config()
      const user = loadUser()
      const isSuperAdmin = user?.role === 'super_admin'
      if (cfg.maintenanceMode && !isSuperAdmin) {
        setMaintenance({
          active: true,
          message:
            (cfg.announcement || '').trim() ||
            'ZozoMarket is currently undergoing scheduled maintenance. Please check back shortly.',
        })
      } else {
        setMaintenance({ active: false, message: '' })
      }
      return cfg
    } catch {
      return null
    }
  }, [])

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

      const cfg = await checkConfig()
      if (!active) return
      if (cfg) {
        idleMinutes = cfg.sessionIdleMinutes ?? 0
        if (idleMinutes > 0 && isSessionExpired(idleMinutes)) {
          clearSession()
          router.replace('/login')
          return
        }
      }
      touchSessionActivity()
      setReady(true)
    }

    void bootstrap()

    const onActivity = () => touchSessionActivity()
    const onFocus = () => {
      void checkConfig()
    }
    const onSessionSync = () => {
      if (!getAccessToken() && !getRefreshToken()) {
        router.replace('/login')
      }
    }

    window.addEventListener('pointerdown', onActivity, { passive: true })
    window.addEventListener('keydown', onActivity, { passive: true })
    window.addEventListener('focus', onFocus)
    window.addEventListener('storage', onSessionSync)
    window.addEventListener('zozo-session', onSessionSync)
    const timer = window.setInterval(() => {
      if (idleMinutes > 0 && isSessionExpired(idleMinutes)) {
        clearSession()
        router.replace('/login')
        return
      }
      void checkConfig()
    }, 30_000)

    return () => {
      active = false
      window.removeEventListener('pointerdown', onActivity)
      window.removeEventListener('keydown', onActivity)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('storage', onSessionSync)
      window.removeEventListener('zozo-session', onSessionSync)
      window.clearInterval(timer)
    }
  }, [router, checkConfig])

  if (!ready) return null

  if (maintenance.active) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
            <Wrench className="size-6" />
          </div>
          <h1 className="text-xl font-semibold text-foreground">Scheduled Maintenance</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{maintenance.message}</p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Button
              variant="default"
              size="sm"
              disabled={retrying}
              onClick={async () => {
                setRetrying(true)
                await checkConfig()
                setRetrying(false)
              }}
              className="gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${retrying ? 'animate-spin' : ''}`} />
              Check Again
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                clearSession()
                router.replace('/login')
              }}
            >
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return children
}
