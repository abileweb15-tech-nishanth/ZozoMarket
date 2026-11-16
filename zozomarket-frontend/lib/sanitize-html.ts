/**
 * Strict browser allowlist HTML sanitizer matching the backend `_RichTextSanitizer`.
 * Permits safe inline formatting tags (a, strong, b, em, i, u, s, span, br, p, ul, ol, li)
 * and safe href schemes while stripping scripts, event handlers, and javascript: URLs.
 */

const ALLOWED_TAGS = new Set([
  'a',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'span',
  'br',
  'p',
  'ul',
  'ol',
  'li',
])

const DROP_TAGS = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript'])
const ALLOWED_CSS_PROPS = new Set(['color', 'background-color', 'font-weight', 'font-style', 'text-decoration'])
const SAFE_URL_RE = /^(https?:\/\/|mailto:|tel:|\/|#|\{\{[^}]+\}\})/i
const SAFE_CSS_RE = /^[#a-zA-Z0-9 ,.%()-]{1,80}$/

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function sanitizeStyle(raw: string): string {
  const kept: string[] = []
  for (const decl of raw.split(';')) {
    const idx = decl.indexOf(':')
    if (idx < 0) continue
    const prop = decl.slice(0, idx).trim().toLowerCase()
    const val = decl.slice(idx + 1).trim()
    const lower = val.toLowerCase()
    if (
      ALLOWED_CSS_PROPS.has(prop) &&
      SAFE_CSS_RE.test(val) &&
      !lower.includes('url(') &&
      !lower.includes('expression')
    ) {
      kept.push(`${prop}:${val}`)
    }
  }
  return kept.join(';')
}

function serializeNode(node: Node, linkColor: string): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeHtml(node.textContent ?? '').replace(/\r?\n/g, '<br>')
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as Element
  const tag = el.tagName.toLowerCase()
  if (DROP_TAGS.has(tag)) return ''

  const inner = Array.from(el.childNodes)
    .map((child) => serializeNode(child, linkColor))
    .join('')

  if (!ALLOWED_TAGS.has(tag)) return inner
  if (tag === 'br') return '<br>'

  const attrs: string[] = []
  if (tag === 'a') {
    const rawHref = (el.getAttribute('href') ?? '').trim()
    const safeHref = rawHref && SAFE_URL_RE.test(rawHref) ? rawHref : '#'
    attrs.push(`href="${escapeHtml(safeHref)}"`)
    const target = el.getAttribute('target')
    if (target === '_blank' || target === '_self') {
      attrs.push(`target="${target}"`)
      if (target === '_blank') attrs.push('rel="noopener noreferrer"')
    }
    const title = (el.getAttribute('title') ?? '').trim()
    if (title) attrs.push(`title="${escapeHtml(title.slice(0, 200))}"`)

    let style = sanitizeStyle(el.getAttribute('style') ?? '')
    if (!style.toLowerCase().includes('color:')) {
      style = (`color:${linkColor};` + style).replace(/^;|;$/g, '')
    }
    if (!style.toLowerCase().includes('text-decoration:')) {
      style = (`${style};text-decoration:underline`).replace(/^;|;$/g, '')
    }
    attrs.push(`style="${escapeHtml(style)}"`)
  } else {
    const style = sanitizeStyle(el.getAttribute('style') ?? '')
    if (style) attrs.push(`style="${escapeHtml(style)}"`)
  }

  const attrStr = attrs.length ? ` ${attrs.join(' ')}` : ''
  return `<${tag}${attrStr}>${inner}</${tag}>`
}

export function sanitizeRichHtml(raw: string, linkColor = '#4f46e5'): string {
  if (!raw) return ''
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return escapeHtml(raw).replace(/\r?\n/g, '<br>')
  }
  const parser = new DOMParser()
  const doc = parser.parseFromString(`<div>${raw}</div>`, 'text/html')
  const root = doc.body.firstElementChild
  if (!root) return escapeHtml(raw).replace(/\r?\n/g, '<br>')
  return Array.from(root.childNodes)
    .map((child) => serializeNode(child, linkColor))
    .join('')
}
