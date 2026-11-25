import type { EmailBlock, TemplateGlobalStyle } from '@/lib/api'
import type { Brand } from '@/lib/email-design'

export const TEMPLATE_CATEGORIES = [
  'Welcome Emails',
  'E-commerce',
  'Promotional',
  'Newsletter',
  'SaaS & Tech',
  'Education & Events',
] as const

export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number]

/** Email-client-safe font stacks validated by backend `_FONT` regex */
export const EMAIL_FONTS = {
  sans: 'Arial, Helvetica, sans-serif',
  serif: "Georgia, 'Times New Roman', serif",
  trebuchet: "'Trebuchet MS', Helvetica, sans-serif",
  verdana: 'Verdana, Geneva, sans-serif',
  tahoma: 'Tahoma, Geneva, sans-serif',
  palatino: "'Palatino Linotype', 'Book Antiqua', serif",
  mono: "'Courier New', Courier, monospace",
} as const

export type StarterLayout = {
  key: string
  name: string
  category: TemplateCategory
  description: string
  subject: string
  preheader: string
  /** Static real-design WebP thumbnail path under /template-thumbs/ */
  thumbnail: string
  /** Optional search tags for gallery & ImportTemplateModal */
  tags?: string[]
  /** Template-specific curated palette & typography */
  globalStyle: (brand?: Partial<Brand>) => TemplateGlobalStyle
  /** Full editable EmailBlock[] tree using ZozoMarket's 12 native block types */
  design: (brand?: Partial<Brand>) => EmailBlock[]
}

export function makeGlobalStyle(
  overrides: Partial<TemplateGlobalStyle>,
): TemplateGlobalStyle {
  return {
    outerBg: '#f3f4f6',
    contentBg: '#ffffff',
    contentWidth: 600,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: 15,
    lineHeight: 1.6,
    textColor: '#1f2937',
    headingColor: '#111827',
    headingFont: EMAIL_FONTS.sans,
    linkColor: '#2563eb',
    linkUnderline: true,
    buttonBg: '#2563eb',
    buttonColor: '#ffffff',
    buttonRadius: 6,
    contentPadding: 0,
    cardRadius: 8,
    ...overrides,
  }
}
