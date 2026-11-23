/**
 * Regenerate backend @2x PNG social icons and frontend SVG icon component
 * from `scripts/social-icons-manifest.json`.
 *
 * Usage (requires `@resvg/resvg-js`):
 *   node scripts/generate-social-icons.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')
const MANIFEST_PATH = path.join(__dirname, 'social-icons-manifest.json')
const PNG_ROOT = path.join(REPO_ROOT, 'zozomarket-backend/app/static/social-icons')
const FRONTEND_ICONS_PATH = path.join(
  REPO_ROOT,
  'zozomarket-frontend/components/email-builder/social-icons.tsx',
)

const THEMES = ['brand', 'dark', 'light', 'white', 'outline']
const SHAPES = ['circle', 'rounded', 'square', 'plain']
const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))

function buildTileSvg(item, theme, shape) {
  const size = 96
  let bg = 'none'
  let fg = item.brandFg || '#FFFFFF'
  let stroke = 'none'
  let strokeWidth = 0

  if (shape === 'plain') {
    if (theme === 'dark') fg = '#111827'
    else if (theme === 'light') fg = '#6B7280'
    else if (theme === 'white') fg = '#FFFFFF'
    else fg = item.outlineColor || item.brandColor
  } else if (theme === 'brand') {
    bg = item.brandColor
    fg = item.brandFg || '#FFFFFF'
  } else if (theme === 'dark') {
    bg = '#111827'
    fg = '#FFFFFF'
  } else if (theme === 'light') {
    bg = '#F3F4F6'
    fg = '#1F2937'
    stroke = '#D1D5DB'
    strokeWidth = 3
  } else if (theme === 'white') {
    bg = '#FFFFFF'
    fg = '#111827'
  } else if (theme === 'outline') {
    bg = 'none'
    fg = item.outlineColor || item.brandColor
    stroke = item.outlineColor || item.brandColor
    strokeWidth = 4
  }

  let bgEl = ''
  if (shape !== 'plain') {
    const inset = strokeWidth / 2
    const box = size - strokeWidth
    const strokeAttr = stroke !== 'none' ? ` stroke="${stroke}" stroke-width="${strokeWidth}"` : ''
    if (shape === 'circle') {
      bgEl = `<circle cx="48" cy="48" r="${48 - inset}" fill="${bg}"${strokeAttr}/>`
    } else if (shape === 'rounded') {
      bgEl = `<rect x="${inset}" y="${inset}" width="${box}" height="${box}" rx="18" ry="18" fill="${bg}"${strokeAttr}/>`
    } else {
      bgEl = `<rect x="${inset}" y="${inset}" width="${box}" height="${box}" rx="0" ry="0" fill="${bg}"${strokeAttr}/>`
    }
  }

  const scale = shape === 'plain' ? 3 : 2.1
  const offset = (size - 24 * scale) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${bgEl}<g transform="translate(${offset.toFixed(2)}, ${offset.toFixed(2)}) scale(${scale})"><path d="${item.path}" fill="${fg}"/></g></svg>`
}

let count = 0
for (const theme of THEMES) {
  for (const shape of SHAPES) {
    const dir = path.join(PNG_ROOT, `${theme}-${shape}`)
    fs.mkdirSync(dir, { recursive: true })
    for (const item of manifest) {
      const svg = buildTileSvg(item, theme, shape)
      const png = new Resvg(svg, {
        fitTo: { mode: 'width', value: 96 },
        font: { loadSystemFonts: false },
      })
        .render()
        .asPng()
      fs.writeFileSync(path.join(dir, `${item.platform}.png`), png)
      count++
    }
  }
}

const tsEntries = manifest
  .map(
    (m) => `  {
    platform: '${m.platform}',
    label: '${m.label.replace(/'/g, "\\'")}',
    brandColor: '${m.brandColor}',
    brandFg: '${m.brandFg || '#FFFFFF'}',
    outlineColor: '${m.outlineColor || m.brandColor}',
    placeholder: '${m.placeholder}',
    path: '${m.path}',
  },`,
  )
  .join('\n')

const tsx = `import type { CSSProperties } from 'react'
import type { SocialPlatform } from '@/lib/api'

export type SocialPlatformMeta = {
  platform: SocialPlatform
  label: string
  brandColor: string
  brandFg: string
  outlineColor: string
  placeholder: string
  path: string
}

export const SOCIAL_PLATFORMS: SocialPlatformMeta[] = [
${tsEntries}
]

export const SOCIAL_PLATFORM_MAP: Record<SocialPlatform, SocialPlatformMeta> =
  Object.fromEntries(SOCIAL_PLATFORMS.map((p) => [p.platform, p])) as Record<
    SocialPlatform,
    SocialPlatformMeta
  >

export function SocialBrandIcon({
  platform,
  size = 16,
  className,
  style,
}: {
  platform: SocialPlatform | string
  size?: number
  className?: string
  style?: CSSProperties
}) {
  const meta = SOCIAL_PLATFORM_MAP[platform as SocialPlatform] ?? SOCIAL_PLATFORM_MAP.website
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      className={className}
      style={{ width: size, height: size, display: 'block', flexShrink: 0, ...style }}
    >
      <path d={meta.path} />
    </svg>
  )
}
`

fs.writeFileSync(FRONTEND_ICONS_PATH, tsx, 'utf8')
console.log(`Regenerated ${count} PNG icons and ${FRONTEND_ICONS_PATH}`)
