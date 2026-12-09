'use client'

import { useState } from 'react'
import { AlertTriangle, Check, ChevronDown, Code2, Copy, ExternalLink, Globe, Link2, Terminal } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { API_BASE, DEFAULT_FORM_DESIGN, type FormDesign, type FormField, type LeadForm } from '@/lib/api'
import { copyToClipboard } from '@/lib/clipboard'

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildPlainHtmlSnippet(
  title: string,
  fields: FormField[],
  design: FormDesign,
  submitUrl: string,
) {
  const esc = escapeHtml
  const radiusMap: Record<FormDesign['radius'], string> = { none: '0px', sm: '4px', md: '8px', lg: '14px' }
  const r = radiusMap[design.radius] ?? '8px'
  const lines: string[] = [
    `<form method="post" action="${esc(submitUrl)}" style="max-width:460px;padding:24px;background:${esc(design.backgroundColor)};color:${esc(design.textColor)};border:1px solid #e5e7eb;border-radius:${r};font-family:system-ui,sans-serif;">`,
  ]
  if (title) {
    lines.push(`  <h3 style="margin:0 0 12px;font-size:18px;">${esc(title)}</h3>`)
  }
  if (design.showName) {
    lines.push(
      `  <label style="display:block;margin:0 0 12px;font-size:13px;">Name${design.nameRequired ? ' *' : ''}`,
      `    <input name="name" type="text"${design.nameRequired ? ' required' : ''} placeholder="Your name" style="display:block;width:100%;margin-top:4px;padding:8px 10px;border:1px solid #d1d5db;border-radius:${r};box-sizing:border-box;">`,
      `  </label>`,
    )
  }
  lines.push(
    `  <label style="display:block;margin:0 0 12px;font-size:13px;">Email *`,
    `    <input name="email" type="email" required placeholder="you@example.com" style="display:block;width:100%;margin-top:4px;padding:8px 10px;border:1px solid #d1d5db;border-radius:${r};box-sizing:border-box;">`,
    `  </label>`,
  )
  for (const field of fields) {
    const req = field.required ? ' required' : ''
    const ph = field.placeholder ? ` placeholder="${esc(field.placeholder)}"` : ''
    if (field.type === 'checkbox') {
      lines.push(
        `  <label style="display:flex;align-items:center;gap:8px;margin:0 0 12px;font-size:13px;">`,
        `    <input name="${esc(field.name)}" type="checkbox"${req}> ${esc(field.label)}`,
        `  </label>`,
      )
    } else if (field.type === 'textarea') {
      lines.push(
        `  <label style="display:block;margin:0 0 12px;font-size:13px;">${esc(field.label)}`,
        `    <textarea name="${esc(field.name)}" rows="3"${ph}${req} style="display:block;width:100%;margin-top:4px;padding:8px 10px;border:1px solid #d1d5db;border-radius:${r};box-sizing:border-box;"></textarea>`,
        `  </label>`,
      )
    } else if (field.type === 'select') {
      const opts = (field.options ?? []).map((o) => `      <option value="${esc(o)}">${esc(o)}</option>`).join('\n')
      lines.push(
        `  <label style="display:block;margin:0 0 12px;font-size:13px;">${esc(field.label)}`,
        `    <select name="${esc(field.name)}"${req} style="display:block;width:100%;margin-top:4px;padding:8px 10px;border:1px solid #d1d5db;border-radius:${r};box-sizing:border-box;">`,
        `      <option value="">Select an option...</option>`,
        opts,
        `    </select>`,
        `  </label>`,
      )
    } else if (field.type === 'radio') {
      lines.push(`  <div style="margin:0 0 12px;font-size:13px;">${esc(field.label)}`)
      ;(field.options ?? []).forEach((o, i) => {
        lines.push(
          `    <label style="display:flex;align-items:center;gap:6px;margin-top:4px;"><input type="radio" name="${esc(field.name)}" value="${esc(o)}"${field.required && i === 0 ? ' required' : ''}> ${esc(o)}</label>`,
        )
      })
      lines.push(`  </div>`)
    } else {
      const t = ['email', 'tel', 'number', 'date'].includes(field.type) ? field.type : 'text'
      lines.push(
        `  <label style="display:block;margin:0 0 12px;font-size:13px;">${esc(field.label)}`,
        `    <input name="${esc(field.name)}" type="${t}"${ph}${req} style="display:block;width:100%;margin-top:4px;padding:8px 10px;border:1px solid #d1d5db;border-radius:${r};box-sizing:border-box;">`,
        `  </label>`,
      )
    }
  }
  lines.push(`  <input type="text" name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;" aria-hidden="true">`)
  if (design.showConsent) {
    lines.push(
      `  <label style="display:flex;align-items:flex-start;gap:8px;margin:0 0 14px;font-size:12px;">`,
      `    <input name="consent" type="checkbox" required> <span>${esc(design.consentText)}</span>`,
      `  </label>`,
    )
  }
  lines.push(
    `  <button type="submit" style="width:100%;padding:10px 16px;border:0;border-radius:${r};background:${esc(design.buttonColor)};color:#fff;font-weight:600;cursor:pointer;">${esc(design.buttonText)}</button>`,
    `</form>`,
  )
  return lines.join('\n')
}

function CopyBlock({
  label,
  hint,
  code,
}: {
  label: string
  hint: string
  code: string
}) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    const ok = await copyToClipboard(code)
    if (ok) {
      setCopied(true)
      toast.success(`${label} copied`)
      window.setTimeout(() => setCopied(false), 1800)
    } else {
      toast.error('Could not copy to clipboard')
    }
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/30 p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-foreground">{label}</p>
          <p className="text-[11px] text-muted-foreground">{hint}</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 shrink-0 px-2.5 text-xs"
          onClick={() => void handleCopy()}
        >
          {copied ? (
            <>
              <Check className="mr-1 size-3 text-success" /> Copied
            </>
          ) : (
            <>
              <Copy className="mr-1 size-3" /> Copy
            </>
          )}
        </Button>
      </div>
      <pre className="max-h-44 overflow-auto rounded-md border border-border bg-background p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
        <code>{code}</code>
      </pre>
    </div>
  )
}

export function EmbedOptions({
  form,
  slug: slugOverride,
  fields,
  design,
  title,
  kind,
  publishing = false,
  onPublish,
}: {
  form: LeadForm
  slug?: string
  fields: FormField[]
  design: FormDesign
  title: string
  kind: LeadForm['kind']
  publishing?: boolean
  onPublish?: () => void
}) {
  const [wpOpen, setWpOpen] = useState(true)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const resolvedDesign = { ...DEFAULT_FORM_DESIGN, ...design }
  const appOrigin = typeof window !== 'undefined' ? window.location.origin : ''
  const rawApiBase = API_BASE.replace(/\/$/, '')
  const apiBase =
    rawApiBase.startsWith('http://') || rawApiBase.startsWith('https://')
      ? rawApiBase
      : `${appOrigin}${rawApiBase.startsWith('/') ? '' : '/'}${rawApiBase}`
  const slug = (slugOverride?.replace(/^-+|-+$/g, '') || form.slug).trim() || form.slug

  const appPageUrl = `${appOrigin}/f/${slug}`
  const apiLandingUrl = `${apiBase}/public/pages/${slug}`
  const embedJsUrl = `${apiBase}/public/forms/${slug}/embed.js`
  const submitUrl = `${apiBase}/public/forms/${slug}/submit`

  const jsSnippet =
    kind === 'Popup Forms'
      ? `<script src="${embedJsUrl}" async></script>`
      : `<div data-zozo-form="${slug}"></div>\n<script src="${embedJsUrl}" async></script>`

  const iframeSnippet = `<iframe id="zozo-form-${slug}" src="${appPageUrl}?embed=1" title="${escapeHtml(title || form.name)}" style="width:100%;max-width:520px;min-height:420px;border:0" loading="lazy"></iframe>\n<script>\nwindow.addEventListener('message', function(e) {\n  if (e.data && e.data.type === 'zozo-form-height' && e.data.slug === '${slug}') {\n    var f = document.getElementById('zozo-form-${slug}');\n    if (f) f.style.height = (e.data.height + 8) + 'px';\n  }\n});\n</script>`

  const plainHtmlSnippet = buildPlainHtmlSnippet(title || form.name, fields, resolvedDesign, submitUrl)

  const curlSnippet = `curl -X POST "${submitUrl}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Jane Doe","email":"jane@example.com","consent":true,"fields":{}}'`

  const copyLink = async (key: string, url: string, successLabel: string) => {
    const ok = await copyToClipboard(url)
    if (ok) {
      setCopiedKey(key)
      toast.success(successLabel)
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800)
    } else {
      toast.error('Could not copy to clipboard')
    }
  }

  const openExternal = (url: string) => {
    if (form.status !== 'Live') {
      toast.info('Publish this form first so public links are active.')
      return
    }
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="flex flex-col gap-4">
      {form.status !== 'Live' && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Form is currently {form.status}</p>
              <p className="mt-0.5 opacity-90">
                Embeds and public links return 404 until you publish this form.
              </p>
            </div>
          </div>
          {onPublish && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={publishing}
              className="shrink-0 h-7 text-xs"
              onClick={onPublish}
            >
              {publishing ? 'Publishing…' : 'Publish'}
            </Button>
          )}
        </div>
      )}

      <CopyBlock
        label="JavaScript snippet (Recommended)"
        hint="Isolated Shadow DOM styling. Works on WordPress, Webflow, Wix, Squarespace, Shopify & HTML."
        code={jsSnippet}
      />

      <CopyBlock
        label="Auto-resizing iframe"
        hint="Use if your CMS strips custom scripts cleanly or you prefer iframe isolation."
        code={iframeSnippet}
      />

      <CopyBlock
        label="Plain HTML form (No JavaScript)"
        hint="Native HTML POST with 303 redirect fallback. Works even when scripts are blocked."
        code={plainHtmlSnippet}
      />

      <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Link2 className="size-3.5" /> Hosted links
        </div>
        <div className="flex flex-col gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-[11px] text-muted-foreground">Web app</span>
            <code className="flex-1 truncate rounded border border-border bg-background px-2 py-1 font-mono text-[11px]">
              {appPageUrl}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              title="Copy web app link"
              aria-label="Copy web app link"
              className="h-7 px-2 text-xs"
              onClick={() => void copyLink('app', appPageUrl, 'Link copied')}
            >
              {copiedKey === 'app' ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              title="Open web app link"
              aria-label="Open web app link"
              className="h-7 px-2 text-xs"
              onClick={() => openExternal(appPageUrl)}
            >
              <ExternalLink className="size-3" />
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-[11px] text-muted-foreground">Hosted HTML</span>
            <code className="flex-1 truncate rounded border border-border bg-background px-2 py-1 font-mono text-[11px]">
              {apiLandingUrl}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              title="Copy hosted HTML URL"
              aria-label="Copy hosted HTML URL"
              className="h-7 px-2 text-xs"
              onClick={() => void copyLink('api', apiLandingUrl, 'Hosted URL copied')}
            >
              {copiedKey === 'api' ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              title="Open hosted HTML URL"
              aria-label="Open hosted HTML URL"
              className="h-7 px-2 text-xs"
              onClick={() => openExternal(apiLandingUrl)}
            >
              <ExternalLink className="size-3" />
            </Button>
          </div>
        </div>
      </div>

      <CopyBlock
        label="Developer API (POST JSON)"
        hint="Send leads programmatically from webhooks, Zapier, Make, or custom backends."
        code={curlSnippet}
      />

      <div className="rounded-lg border border-border bg-card">
        <button
          type="button"
          onClick={() => setWpOpen((prev) => !prev)}
          className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-semibold text-foreground hover:bg-muted/40"
        >
          <span className="flex items-center gap-1.5">
            <Globe className="size-3.5 text-primary" /> WordPress & Website Install Guide
          </span>
          <ChevronDown className={`size-4 transition-transform ${wpOpen ? 'rotate-180' : ''}`} />
        </button>
        {wpOpen && (
          <div className="space-y-2 border-t border-border px-3 py-3 text-xs text-muted-foreground leading-relaxed">
            <p>
              <strong className="text-foreground">Gutenberg (Block Editor):</strong> Add a{' '}
              <span className="font-mono text-foreground">Custom HTML</span> block anywhere on your page or post, paste
              the <strong>JavaScript snippet</strong> above, and click Update.
            </p>
            <p>
              <strong className="text-foreground">Elementor:</strong> Drag an{' '}
              <span className="font-mono text-foreground">HTML</span> widget onto your section and paste the{' '}
              <strong>JavaScript snippet</strong>.
            </p>
            <p>
              <strong className="text-foreground">Classic Editor / No-JS host:</strong> Switch to the{' '}
              <span className="font-mono text-foreground">Text</span> tab and paste the{' '}
              <strong>Plain HTML form</strong> snippet.
            </p>
            <p>
              <strong className="text-foreground">Site-wide Popup:</strong> Install the free{' '}
              <em>WPCode</em> plugin (or edit <code className="font-mono text-foreground">footer.php</code>) and paste
              the script snippet into the Footer area.
            </p>
            <p className="flex items-center gap-1 pt-1 text-[11px]">
              <Code2 className="size-3 shrink-0" /> Or send submissions directly via the{' '}
              <Terminal className="size-3 shrink-0" /> REST endpoint above.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
