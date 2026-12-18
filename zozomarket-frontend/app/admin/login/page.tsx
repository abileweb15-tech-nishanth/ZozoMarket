'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Lock, ShieldCheck } from 'lucide-react'
import { LogoWithText } from '@/components/app/logo'
import { executeRecaptchaV3, RecaptchaBox, type RecaptchaVersion } from '@/components/auth/recaptcha-box'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api } from '@/lib/api'
import { getAccessToken, loadUser, saveSession } from '@/lib/session'

const envRecaptchaKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || ''

export default function AdminLoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [configLoaded, setConfigLoaded] = useState(false)
  const [recaptchaSiteKey, setRecaptchaSiteKey] = useState(envRecaptchaKey)
  const [recaptchaVersion, setRecaptchaVersion] = useState<RecaptchaVersion>('v2')
  const [recaptchaRequired, setRecaptchaRequired] = useState(Boolean(envRecaptchaKey))
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaError, setCaptchaError] = useState<string | null>(null)
  const [captchaResetNonce, setCaptchaResetNonce] = useState(0)

  const applyConfig = (cfg: {
    recaptchaEnabled: boolean
    recaptchaVersion?: RecaptchaVersion
    recaptchaSiteKey: string | null
  }) => {
    const key = cfg.recaptchaSiteKey || envRecaptchaKey
    const version: RecaptchaVersion = cfg.recaptchaVersion === 'v3' ? 'v3' : 'v2'
    const required = cfg.recaptchaEnabled && Boolean(key)
    setRecaptchaSiteKey(key)
    setRecaptchaVersion(version)
    setRecaptchaRequired(required)
    setConfigLoaded(true)
    return { key, version, required }
  }

  useEffect(() => {
    if (getAccessToken() && loadUser()?.role === 'super_admin') {
      router.replace('/admin')
      return
    }
    api.auth
      .config()
      .then((cfg) => applyConfig(cfg))
      .catch(() => setConfigLoaded(true))
  }, [router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    setCaptchaError(null)

    let activeRequired = recaptchaRequired
    let activeVersion = recaptchaVersion
    let activeKey = recaptchaSiteKey

    try {
      if (!configLoaded) {
        const cfg = await api.auth.config()
        const applied = applyConfig(cfg)
        activeRequired = applied.required
        activeVersion = applied.version
        activeKey = applied.key
      }

      let tokenToSend = captchaToken
      if (activeRequired && activeVersion === 'v3') {
        tokenToSend = await executeRecaptchaV3(activeKey, 'login')
      } else if (activeRequired && !tokenToSend) {
        setCaptchaError('Complete the reCAPTCHA verification.')
        setSubmitting(false)
        return
      }

      const session = await api.auth.login({
        email: email.trim(),
        password,
        portal: 'admin',
        ...(tokenToSend ? { captchaToken: tokenToSend } : {}),
      })
      saveSession(session)
      router.replace('/admin')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid Super Admin credentials')
      if (activeRequired && activeVersion === 'v2') {
        setCaptchaToken(null)
        setCaptchaResetNonce((n) => n + 1)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <LogoWithText priority />

          <div>
            <h1 className="text-xl font-semibold tracking-tight">Admin Sign In</h1>

          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="admin-email">Username</Label>
            <Input
              id="admin-email"
              type="text"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="zozomarket@root"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-password">Password</Label>
            <Input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter Super Admin password"
            />
          </div>

          {recaptchaRequired && recaptchaSiteKey && (
            <div className="flex flex-col gap-1.5">
              <RecaptchaBox
                siteKey={recaptchaSiteKey}
                version={recaptchaVersion}
                resetNonce={captchaResetNonce}
                invalid={!!captchaError}
                onVerify={(token) => {
                  setCaptchaToken(token)
                  setCaptchaError(null)
                }}
              />
              {captchaError ? (
                <p className="text-xs text-destructive">{captchaError}</p>
              ) : (
                recaptchaVersion === 'v2' &&
                !captchaToken && (
                  <p className="text-xs text-muted-foreground">
                    Check &ldquo;I&apos;m not a robot&rdquo; above to enable Sign in.
                  </p>
                )
              )}
            </div>
          )}

          <Button
            type="submit"
            className="w-full gap-2"
            disabled={
              submitting ||
              !configLoaded ||
              (recaptchaRequired && recaptchaVersion === 'v2' && !captchaToken)
            }
          >
            <Lock className="size-4" />
            {submitting
              ? 'Signing in…'
              : !configLoaded
                ? 'Checking security…'
                : 'Sign in to Admin Console'}
          </Button>
        </form>
      </div>
    </div>
  )
}
