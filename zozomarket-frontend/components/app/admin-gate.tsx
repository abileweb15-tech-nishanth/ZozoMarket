'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { api, refreshAccessToken } from '@/lib/api'
import { clearSession, getAccessToken, getRefreshToken, loadUser } from '@/lib/session'

export function AdminGate({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [allowed, setAllowed] = useState(false)

  useEffect(() => {
    let active = true

    const verify = async () => {
      if (!getAccessToken()) {
        if (getRefreshToken()) {
          const ok = await refreshAccessToken().catch(() => false)
          if (!active) return
          if (!ok) {
            clearSession()
            router.replace('/admin/login')
            return
          }
        } else {
          router.replace('/admin/login')
          return
        }
      }

      const cached = loadUser()
      if (cached?.role === 'super_admin') {
        if (active) setAllowed(true)
        return
      }

      try {
        const me = await api.auth.me()
        if (!active) return
        if (me.role === 'super_admin') {
          setAllowed(true)
        } else {
          router.replace('/admin/login')
        }
      } catch {
        if (active) router.replace('/admin/login')
      }
    }

    void verify()

    const onSessionChange = () => {
      const u = loadUser()
      if (!getAccessToken() || u?.role !== 'super_admin') {
        setAllowed(false)
        router.replace('/admin/login')
      }
    }
    window.addEventListener('zozo-session', onSessionChange)
    return () => {
      active = false
      window.removeEventListener('zozo-session', onSessionChange)
    }
  }, [router])

  if (!allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Verifying Super Admin access…
      </div>
    )
  }

  return <>{children}</>
}
