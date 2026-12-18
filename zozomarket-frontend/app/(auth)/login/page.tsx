'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthField, AuthLink, AuthScreen, describedBy, PasswordInput } from '@/components/app/auth-screen'
import { executeRecaptchaV3, RecaptchaBox, type RecaptchaVersion } from '@/components/auth/recaptcha-box'
import { api } from '@/lib/api'
import { getAccessToken, saveSession } from '@/lib/session'

const envSignupEnabled = process.env.NEXT_PUBLIC_SIGNUP_ENABLED === 'true'
const envRecaptchaKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || ''

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string; captcha?: string }>({})
  const [formError, setFormError] = useState('')
  const [pending, setPending] = useState(false)
  const [configLoaded, setConfigLoaded] = useState(false)
  const [signupEnabled, setSignupEnabled] = useState(false)
  const [maintenanceMode, setMaintenanceMode] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [recaptchaSiteKey, setRecaptchaSiteKey] = useState(envRecaptchaKey)
  const [recaptchaVersion, setRecaptchaVersion] = useState<RecaptchaVersion>('v2')
  const [recaptchaRequired, setRecaptchaRequired] = useState(Boolean(envRecaptchaKey))
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaResetNonce, setCaptchaResetNonce] = useState(0)

  const applyConfig = (cfg: {
    signupEnabled: boolean
    maintenanceMode?: boolean
    announcement?: string
    recaptchaEnabled: boolean
    recaptchaVersion?: RecaptchaVersion
    recaptchaSiteKey: string | null
  }) => {
    setSignupEnabled(Boolean(cfg.signupEnabled))
    setMaintenanceMode(Boolean(cfg.maintenanceMode))
    setAnnouncement((cfg.announcement || '').trim())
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
    if (getAccessToken()) {
      router.replace('/dashboard')
      return
    }
    api.auth
      .config()
      .then((cfg) => applyConfig(cfg))
      .catch(() => {
        setConfigLoaded(true)
      })
  }, [router])

  const accessDisabled = configLoaded && !signupEnabled && !maintenanceMode
  const blocked = maintenanceMode || accessDisabled

  return (
    <AuthScreen
      title="Sign in"
      description="Use your email and password to sign in to your workspace."
      error={formError}
      footer={
        signupEnabled && !maintenanceMode ? (
          <>New here? <AuthLink href="/signup">Create an account</AuthLink></>
        ) : undefined
      }
    >
      {maintenanceMode && (
        <div className="mb-4 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
          <p className="font-semibold">Scheduled Maintenance</p>
          <p className="mt-0.5">
            {announcement || 'Sign-in is temporarily paused while maintenance is in progress.'}
          </p>
        </div>
      )}
      {accessDisabled && (
        <div className="mb-4 rounded-lg border border-destructive/35 bg-destructive/10 px-3.5 py-3 text-xs leading-relaxed text-destructive">
          <p className="font-semibold">Sign-in &amp; Account Creation Disabled</p>
          <p className="mt-0.5">
            You cannot sign in or create a new account right now. Please try again later or contact your administrator.
          </p>
        </div>
      )}
      <form
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault()
          const next: { email?: string; password?: string; captcha?: string } = {
            email: !email.trim() || !email.includes('@') ? 'Enter the email from your account.' : undefined,
            password: password ? undefined : 'Enter your password.',
          }
          setErrors(next)
          setFormError('')
          if (next.email || next.password) return

          setPending(true)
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
              setErrors((c) => ({ ...c, captcha: 'Complete the reCAPTCHA verification.' }))
              setPending(false)
              return
            }

            const session = await api.auth.login({
              email: email.trim(),
              password,
              portal: 'user',
              ...(tokenToSend ? { captchaToken: tokenToSend } : {}),
            })
            saveSession(session)
            router.replace('/dashboard')
          } catch (err) {
            setFormError(err instanceof Error ? err.message : 'Could not sign in')
            if (activeRequired && activeVersion === 'v2') {
              setCaptchaToken(null)
              setCaptchaResetNonce((n) => n + 1)
            }
          } finally {
            setPending(false)
          }
        }}
      >
        <AuthField id="email" label="Email" error={errors.email}>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            autoFocus
            placeholder="you@studio.com"
            value={email}
            aria-invalid={!!errors.email || undefined}
            aria-describedby={describedBy('email', errors.email)}
            onChange={(event) => {
              setEmail(event.target.value)
              setErrors((current) => (current.email ? { ...current, email: undefined } : current))
            }}
          />
        </AuthField>
        <AuthField id="password" label="Password" error={errors.password}>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            value={password}
            invalid={!!errors.password}
            describedById={describedBy('password', errors.password)}
            onChange={(value) => {
              setPassword(value)
              setErrors((current) => (current.password ? { ...current, password: undefined } : current))
            }}
          />
        </AuthField>
        {recaptchaRequired && recaptchaSiteKey && (
          <div className="flex flex-col gap-1.5">
            <RecaptchaBox
              siteKey={recaptchaSiteKey}
              version={recaptchaVersion}
              resetNonce={captchaResetNonce}
              invalid={!!errors.captcha}
              onVerify={(token) => {
                setCaptchaToken(token)
                setErrors((c) => (c.captcha ? { ...c, captcha: undefined } : c))
              }}
            />
            {errors.captcha ? (
              <p className="text-xs text-destructive">{errors.captcha}</p>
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
          className="w-full"
          disabled={
            pending ||
            !configLoaded ||
            blocked ||
            (recaptchaRequired && recaptchaVersion === 'v2' && !captchaToken)
          }
        >
          {maintenanceMode
            ? 'Maintenance in progress'
            : accessDisabled
              ? 'Sign-in is currently disabled'
              : pending
                ? 'Signing in…'
                : !configLoaded
                  ? 'Checking security…'
                  : 'Sign in'}
        </Button>
      </form>
    </AuthScreen>
  )
}
