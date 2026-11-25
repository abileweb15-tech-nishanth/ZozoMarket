'use client'

import { useState, type FormEvent } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DEFAULT_FORM_DESIGN, type FormDesign, type FormField, type LeadForm } from '@/lib/api'

export type RenderableForm = {
  slug: string
  kind: LeadForm['kind']
  title: string
  description: string
  fields: FormField[]
  design?: Partial<FormDesign> | null
  successMessage?: string
}

export type FormSubmitPayload = {
  name: string
  email: string
  consent: boolean
  website?: string
  fields: Record<string, string>
}

const RADIUS_PX: Record<FormDesign['radius'], string> = {
  none: '0px',
  sm: '4px',
  md: '8px',
  lg: '14px',
}

export function FormRenderer({
  form,
  mode,
  onSubmit,
  className = '',
}: {
  form: RenderableForm
  mode: 'preview' | 'live'
  onSubmit?: (payload: FormSubmitPayload) => Promise<{ message: string; redirectUrl?: string | null }>
  className?: string
}) {
  const design: FormDesign = { ...DEFAULT_FORM_DESIGN, ...(form.design ?? {}) }
  const radius = RADIUS_PX[design.radius] ?? '8px'
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')

  const inlineMode = design.layout === 'inline' && (form.fields ?? []).length === 0

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const fd = new FormData(event.currentTarget)
    const name = String(fd.get('name') || '').trim()
    const email = String(fd.get('email') || '').trim()
    const website = String(fd.get('website') || '')
    const consent = design.showConsent ? Boolean(fd.get('consent')) : true

    if (design.showName && design.nameRequired && !name) {
      setError('Please enter your name.')
      return
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Please enter a valid email address.')
      return
    }

    const extra: Record<string, string> = {}
    for (const field of form.fields ?? []) {
      const val =
        field.type === 'checkbox'
          ? fd.get(field.name)
            ? 'true'
            : 'false'
          : String(fd.get(field.name) || '').trim()

      if (field.required && (!val || (field.type === 'checkbox' && val !== 'true'))) {
        setError(`Please fill in "${field.label}".`)
        return
      }
      if (val) extra[field.name] = val
    }

    if (design.showConsent && !consent) {
      setError('Please agree to receive emails.')
      return
    }

    setError('')

    if (mode === 'preview') {
      setSuccessMsg(form.successMessage || 'Thanks for subscribing!')
      return
    }

    if (!onSubmit) return
    setSubmitting(true)
    try {
      const result = await onSubmit({ name, email, consent, website, fields: extra })
      if (result.redirectUrl) {
        if (typeof window !== 'undefined') {
          window.top ? (window.top.location.href = result.redirectUrl) : window.location.assign(result.redirectUrl)
        }
        return
      }
      setSuccessMsg(result.message || form.successMessage || 'Thanks for subscribing!')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit the form.')
    } finally {
      setSubmitting(false)
    }
  }

  const inputStyle = {
    borderRadius: radius,
  }

  return (
    <div
      className={`w-full border border-black/10 p-6 shadow-xs transition-all ${className}`}
      style={{
        backgroundColor: design.backgroundColor,
        color: design.textColor,
        borderRadius: radius,
        maxWidth: inlineMode ? '640px' : '460px',
      }}
    >
      {successMsg ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <CheckCircle2 className="size-8 text-emerald-600" aria-hidden />
          <p className="text-sm font-medium" style={{ color: design.textColor }}>
            {successMsg}
          </p>
          {mode === 'preview' && (
            <>
              <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                Preview mode — no contact was created
              </span>
              <Button type="button" variant="outline" size="sm" onClick={() => setSuccessMsg('')}>
                Reset preview
              </Button>
            </>
          )}
        </div>
      ) : (
        <form noValidate className="flex flex-col gap-4" onSubmit={handleSubmit}>
          {form.title ? (
            <h3 className="text-lg font-semibold leading-snug text-balance" style={{ color: design.textColor }}>
              {form.title}
            </h3>
          ) : null}
          {form.description ? (
            <p className="text-sm leading-relaxed opacity-80" style={{ color: design.textColor }}>
              {form.description}
            </p>
          ) : null}

          <div className={inlineMode ? 'flex flex-col gap-3 sm:flex-row sm:items-end' : 'flex flex-col gap-3.5'}>
            {design.showName && (
              <div className="flex flex-1 flex-col gap-1.5">
                <label htmlFor={`zf-name-${form.slug}`} className="text-xs font-medium" style={{ color: design.textColor }}>
                  Name{design.nameRequired && <span className="ml-0.5 text-red-600">*</span>}
                </label>
                <input
                  id={`zf-name-${form.slug}`}
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Your name"
                  required={design.nameRequired}
                  style={inputStyle}
                  className="h-9 w-full border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none"
                />
              </div>
            )}

            <div className="flex flex-1 flex-col gap-1.5">
              <label htmlFor={`zf-email-${form.slug}`} className="text-xs font-medium" style={{ color: design.textColor }}>
                Email<span className="ml-0.5 text-red-600">*</span>
              </label>
              <input
                id={`zf-email-${form.slug}`}
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
                style={inputStyle}
                className="h-9 w-full border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none"
              />
            </div>

            {inlineMode && (
              <button
                type="submit"
                disabled={submitting}
                style={{ backgroundColor: design.buttonColor, borderRadius: radius }}
                className="h-9 shrink-0 px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {submitting ? 'Sending…' : design.buttonText || 'Subscribe'}
              </button>
            )}
          </div>

          {(form.fields ?? []).map((field) => {
            const fid = `zf-${form.slug}-${field.name}`
            return (
              <div key={field.name} className="flex flex-col gap-1.5">
                {field.type === 'checkbox' ? (
                  <label htmlFor={fid} className="flex items-start gap-2 text-xs leading-relaxed cursor-pointer" style={{ color: design.textColor }}>
                    <input
                      type="checkbox"
                      id={fid}
                      name={field.name}
                      required={field.required}
                      style={{ accentColor: design.buttonColor }}
                      className="mt-0.5 size-4 shrink-0 rounded border-zinc-300"
                    />
                    <span>
                      {field.label}
                      {field.required && <span className="ml-0.5 text-red-600">*</span>}
                    </span>
                  </label>
                ) : (
                  <>
                    <label htmlFor={fid} className="text-xs font-medium" style={{ color: design.textColor }}>
                      {field.label}
                      {field.required && <span className="ml-0.5 text-red-600">*</span>}
                    </label>
                    {field.type === 'textarea' ? (
                      <textarea
                        id={fid}
                        name={field.name}
                        rows={3}
                        placeholder={field.placeholder || ''}
                        required={field.required}
                        style={inputStyle}
                        className="w-full border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none"
                      />
                    ) : field.type === 'select' ? (
                      <select
                        id={fid}
                        name={field.name}
                        required={field.required}
                        defaultValue=""
                        style={inputStyle}
                        className="h-9 w-full border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus:border-zinc-500 focus:outline-none"
                      >
                        <option value="">{field.placeholder || 'Select an option...'}</option>
                        {(field.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : field.type === 'radio' ? (
                      <div className="flex flex-col gap-1.5">
                        {(field.options ?? []).map((opt) => (
                          <label key={opt} className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: design.textColor }}>
                            <input
                              type="radio"
                              name={field.name}
                              value={opt}
                              required={field.required}
                              style={{ accentColor: design.buttonColor }}
                              className="size-3.5"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <input
                        id={fid}
                        name={field.name}
                        type={
                          field.type === 'email' ||
                          field.type === 'tel' ||
                          field.type === 'number' ||
                          field.type === 'date'
                            ? field.type
                            : 'text'
                        }
                        placeholder={field.placeholder || ''}
                        required={field.required}
                        style={inputStyle}
                        className="h-9 w-full border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none"
                      />
                    )}
                  </>
                )}
                {field.helpText ? (
                  <p className="text-[11px] opacity-70" style={{ color: design.textColor }}>
                    {field.helpText}
                  </p>
                ) : null}
              </div>
            )
          })}

          <div aria-hidden="true" className="sr-only">
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </div>

          {design.showConsent && (
            <label className="flex items-start gap-2 text-xs leading-relaxed cursor-pointer" style={{ color: design.textColor }}>
              <input
                type="checkbox"
                name="consent"
                style={{ accentColor: design.buttonColor }}
                className="mt-0.5 size-4 shrink-0"
              />
              <span>{design.consentText}</span>
            </label>
          )}

          {error ? (
            <p role="alert" className="text-xs font-medium text-red-600">
              {error}
            </p>
          ) : null}

          {!inlineMode && (
            <button
              type="submit"
              disabled={submitting}
              style={{ backgroundColor: design.buttonColor, borderRadius: radius }}
              className="h-10 w-full px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {submitting ? 'Sending…' : design.buttonText || 'Subscribe'}
            </button>
          )}
        </form>
      )}
    </div>
  )
}
