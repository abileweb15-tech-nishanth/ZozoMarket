import type { ColumnStyle, EmailBlock, SocialItem } from '@/lib/api'
import { defaultColumnStyle, makeBlock, type Brand } from '@/lib/email-design'
import { TEMPLATE_ASSETS, templateAssetUrl, type TemplateAssetKey } from './assets'

export function brandNameOf(brand: Partial<Brand> | undefined, fallback: string): string {
  const candidate = (brand?.fromName || brand?.name || '').trim()
  return candidate || fallback
}

export function footerPlaceOf(brand: Partial<Brand> | undefined, fallback: string): string {
  const address = (brand?.mailingAddress || '').trim()
  const name = (brand?.name || '').trim()
  return address || name || fallback
}

export function block(
  type: EmailBlock['type'],
  brand: Partial<Brand> | undefined,
  extra: Partial<EmailBlock>,
): EmailBlock {
  return makeBlock(type, brand, { borderRadius: 0, ...extra })
}

export function assetImage(
  asset: TemplateAssetKey,
  brand: Partial<Brand> | undefined,
  extra: Partial<EmailBlock> = {},
): EmailBlock {
  const meta = TEMPLATE_ASSETS[asset]
  return makeBlock('image', brand, {
    image: templateAssetUrl(asset),
    text: meta.alt,
    width: meta.width,
    imageRadius: 0,
    borderRadius: 0,
    padding: 0,
    ...extra,
  })
}

export function colStyle(overrides: Partial<ColumnStyle> = {}): ColumnStyle {
  return {
    ...defaultColumnStyle(),
    ...overrides,
  }
}

export function eyebrowBlock(
  text: string,
  brand: Partial<Brand> | undefined,
  opts: {
    color: string
    bg?: string
    bgTransparent?: boolean
    align?: EmailBlock['align']
    font?: string
    paddingTop?: number
    paddingBottom?: number
    paddingX?: number
  },
): EmailBlock {
  const px = opts.paddingX ?? 32
  return makeBlock('paragraph', brand, {
    text: `<strong>${text.toUpperCase()}</strong>`,
    align: opts.align ?? 'center',
    size: 11,
    color: opts.color,
    bg: opts.bg ?? '#ffffff',
    bgTransparent: opts.bgTransparent ?? false,
    font: opts.font,
    fontWeight: '700',
    letterSpacing: 1.6,
    lineHeight: 1.3,
    paddingTop: opts.paddingTop ?? 24,
    paddingBottom: opts.paddingBottom ?? 6,
    paddingLeft: px,
    paddingRight: px,
    borderRadius: 0,
  })
}

export function socialRow(
  brand: Partial<Brand> | undefined,
  opts: {
    bg: string
    theme: NonNullable<EmailBlock['socialTheme']>
    shape?: NonNullable<EmailBlock['socialShape']>
    size?: number
    platforms?: SocialItem['platform'][]
    align?: EmailBlock['align']
    paddingTop?: number
    paddingBottom?: number
  },
): EmailBlock {
  const platforms = opts.platforms ?? ['instagram', 'x', 'linkedin', 'youtube']
  const urlMap: Record<string, string> = {
    instagram: 'https://instagram.com',
    facebook: 'https://facebook.com',
    x: 'https://x.com',
    linkedin: 'https://linkedin.com',
    youtube: 'https://youtube.com',
    pinterest: 'https://pinterest.com',
    tiktok: 'https://tiktok.com',
    github: 'https://github.com',
    website: 'https://example.com',
    medium: 'https://medium.com',
  }
  return makeBlock('social', brand, {
    bg: opts.bg,
    align: opts.align ?? 'center',
    padding: 16,
    paddingTop: opts.paddingTop ?? 18,
    paddingBottom: opts.paddingBottom ?? 10,
    socialTheme: opts.theme,
    socialShape: opts.shape ?? 'circle',
    socialSize: opts.size ?? 30,
    socialGap: 10,
    borderRadius: 0,
    socialItems: platforms.map((platform) => ({
      platform,
      url: urlMap[platform] ?? 'https://example.com',
      label: platform.charAt(0).toUpperCase() + platform.slice(1),
    })),
  })
}

export function styledFooter(
  brand: Partial<Brand> | undefined,
  opts: {
    fallbackPlace: string
    note?: string
    bg: string
    color: string
    font: string
    align?: EmailBlock['align']
    unsubscribeText?: string
  },
): EmailBlock {
  const place = footerPlaceOf(brand, opts.fallbackPlace)
  const line = opts.note
    ? `${opts.note}<br>${place} · <a href="{{preferences_url}}">Manage preferences</a> · {{unsubscribe_url}}`
    : `${place} · <a href="{{preferences_url}}">Manage preferences</a> · {{unsubscribe_url}}`
  return makeBlock('footer', brand, {
    text: line,
    align: opts.align ?? 'center',
    size: 12,
    color: opts.color,
    bg: opts.bg,
    font: opts.font,
    lineHeight: 1.6,
    paddingTop: 14,
    paddingBottom: 28,
    paddingLeft: 32,
    paddingRight: 32,
    borderRadius: 0,
    showUnsubscribe: true,
    unsubscribeText: opts.unsubscribeText ?? 'Unsubscribe',
  })
}
