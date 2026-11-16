'use client'

import { ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

declare global {
  interface Window {
    __zozoRecaptchaOnLoad?: () => void
    grecaptcha?: {
      ready: (cb: () => void) => void
      render: (
        container: HTMLElement,
        params: {
          sitekey: string
          callback: (token: string) => void
          'expired-callback'?: () => void
          'error-callback'?: () => void
        },
      ) => number
      reset: (widgetId?: number) => void
      execute: (siteKey: string, options: { action: string }) => Promise<string>
    }
  }
}

export type RecaptchaVersion = 'v2' | 'v3'

type RecaptchaBoxProps = {
  siteKey: string
  version?: RecaptchaVersion
  resetNonce?: number
  invalid?: boolean
  onVerify: (token: string | null) => void
}

const SCRIPT_ID = 'google-recaptcha-api-script'
const loadListeners = new Set<() => void>()

function ensureRecaptchaScript(renderParam: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No browser window'))

  const desiredSrc = `https://www.google.com/recaptcha/api.js?onload=__zozoRecaptchaOnLoad&render=${encodeURIComponent(renderParam)}`
  const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null

  // Already loaded in the requested render mode
  if (window.grecaptcha && existing?.dataset.renderMode === renderParam) {
    return new Promise((resolve) => window.grecaptcha!.ready(() => resolve()))
  }

  return new Promise((resolve, reject) => {
    let settled = false
    let pollTimer: number | undefined
    let timeoutTimer: number | undefined

    const cleanup = () => {
      loadListeners.delete(onReady)
      if (pollTimer) window.clearInterval(pollTimer)
      if (timeoutTimer) window.clearTimeout(timeoutTimer)
    }

    const onReady = () => {
      if (settled) return
      if (!window.grecaptcha?.ready) return
      window.grecaptcha.ready(() => {
        if (settled) return
        settled = true
        cleanup()
        resolve()
      })
    }

    window.__zozoRecaptchaOnLoad = () => {
      loadListeners.forEach((cb) => cb())
    }
    loadListeners.add(onReady)

    let script = existing
    if (script && script.dataset.renderMode !== renderParam) {
      script.remove()
      script = null
      delete window.grecaptcha
    }

    if (!script) {
      script = document.createElement('script')
      script.id = SCRIPT_ID
      script.src = desiredSrc
      script.dataset.renderMode = renderParam
      script.async = true
      script.defer = true
      script.addEventListener('error', () => {
        if (settled) return
        settled = true
        cleanup()
        reject(new Error('Could not load Google reCAPTCHA. Check network or ad-blocker settings.'))
      })
      document.head.appendChild(script)
    }

    // Fallback poll covers React StrictMode double-mount and cached script completion
    pollTimer = window.setInterval(() => {
      if (window.grecaptcha?.ready) onReady()
    }, 150)

    timeoutTimer = window.setTimeout(() => {
      if (settled) return
      settled = true
      cleanup()
      reject(new Error('reCAPTCHA verification timed out while loading.'))
    }, 10000)
  })
}

export async function executeRecaptchaV3(siteKey: string, action: string): Promise<string> {
  await ensureRecaptchaScript(siteKey)
  if (!window.grecaptcha?.execute) {
    throw new Error('Google reCAPTCHA v3 is unavailable. Ensure a v3 site key is configured.')
  }
  const tokenPromise = new Promise<string>((resolve, reject) => {
    window.grecaptcha!.ready(() => {
      window.grecaptcha!
        .execute(siteKey, { action })
        .then((token) => {
          if (!token) {
            reject(new Error('reCAPTCHA did not return a verification token.'))
            return
          }
          resolve(token)
        })
        .catch(() => {
          reject(
            new Error(
              'reCAPTCHA check failed in browser. Ensure this domain (e.g. localhost) is allowed in Google reCAPTCHA Admin.',
            ),
          )
        })
    })
  })
  const timeoutPromise = new Promise<never>((_, reject) => {
    window.setTimeout(
      () =>
        reject(
          new Error(
            'reCAPTCHA verification timed out. Ensure this domain is allowed in Google reCAPTCHA Admin.',
          ),
        ),
      10000,
    )
  })
  return Promise.race([tokenPromise, timeoutPromise])
}

export function RecaptchaBox({
  siteKey,
  version = 'v2',
  resetNonce = 0,
  invalid = false,
  onVerify,
}: RecaptchaBoxProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const widgetIdRef = useRef<number | null>(null)
  const onVerifyRef = useRef(onVerify)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMsg, setErrorMsg] = useState('')

  onVerifyRef.current = onVerify

  useEffect(() => {
    if (!siteKey) return
    let active = true
    setStatus('loading')
    setErrorMsg('')

    if (version === 'v2') {
      document.querySelectorAll('.grecaptcha-badge').forEach((el) => el.remove())
    }

    const renderMode = version === 'v3' ? siteKey : 'explicit'

    ensureRecaptchaScript(renderMode)
      .then(() => {
        if (!active) return
        if (version === 'v3') {
          setStatus('ready')
          return
        }
        const host = hostRef.current
        if (!host || !window.grecaptcha?.render) return
        host.innerHTML = ''
        try {
          widgetIdRef.current = window.grecaptcha.render(host, {
            sitekey: siteKey,
            callback: (token) => onVerifyRef.current(token),
            'expired-callback': () => onVerifyRef.current(null),
            'error-callback': () => {
              onVerifyRef.current(null)
              if (active) {
                setStatus('error')
                setErrorMsg(
                  "Google reCAPTCHA v2 Checkbox could not render. Verify RECAPTCHA_SITE_KEY is a v2 ('I'm not a robot' Checkbox) key and localhost is in Google reCAPTCHA Domains.",
                )
              }
            },
          })
          setStatus('ready')
        } catch {
          setStatus('error')
          setErrorMsg(
            "Could not render Google reCAPTCHA v2 Checkbox. Verify your site key is v2 ('I'm not a robot' Checkbox) and not v3.",
          )
        }
      })
      .catch((err) => {
        if (!active) return
        setStatus('error')
        setErrorMsg(err instanceof Error ? err.message : 'Could not load reCAPTCHA.')
      })

    return () => {
      active = false
      widgetIdRef.current = null
      if (hostRef.current) hostRef.current.innerHTML = ''
    }
  }, [siteKey, version])

  useEffect(() => {
    if (resetNonce === 0 || version !== 'v2') return
    if (widgetIdRef.current !== null && window.grecaptcha?.reset) {
      try {
        window.grecaptcha.reset(widgetIdRef.current)
      } catch {
        // ignore if widget already torn down
      }
      onVerifyRef.current(null)
    }
  }, [resetNonce, version])

  if (!siteKey) return null

  if (version === 'v3') {
    return (
      <div className="flex flex-col gap-1 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <ShieldCheck className="size-4 text-primary" aria-hidden />
            Protected by Google reCAPTCHA
          </span>
          <span className={status === 'error' ? 'text-destructive' : 'text-muted-foreground'}>
            {status === 'loading' ? 'Loading…' : status === 'ready' ? 'Active' : 'Unavailable'}
          </span>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Verification runs automatically on submit.{' '}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-foreground"
          >
            Privacy
          </a>
          {' · '}
          <a
            href="https://policies.google.com/terms"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-foreground"
          >
            Terms
          </a>
        </p>
        {status === 'error' && errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div
        className={`relative min-h-[78px] overflow-x-auto rounded-md ${
          invalid ? 'ring-2 ring-destructive/50' : ''
        }`}
      >
        {status === 'loading' && (
          <div className="flex h-[78px] items-center justify-center rounded-md border border-dashed border-border bg-muted/30 px-3 text-xs text-muted-foreground">
            Loading reCAPTCHA verification…
          </div>
        )}
        <div ref={hostRef} className={status === 'loading' ? 'hidden' : 'flex justify-start'} />
      </div>
      {status === 'error' && errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}
    </div>
  )
}
