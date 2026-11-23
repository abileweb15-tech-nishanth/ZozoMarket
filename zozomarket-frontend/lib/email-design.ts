import type {
  ColumnStyle,
  Contact,
  EmailBlock,
  SocialItem,
  TemplateGlobalStyle,
  WorkspaceSettings,
} from '@/lib/api'

export type Brand = Pick<
  WorkspaceSettings,
  'name' | 'brandColor' | 'font' | 'logoUrl' | 'mailingAddress' | 'fromName' | 'fromEmail' | 'replyTo'
>

export const MERGE_TAGS = [
  { label: 'First name', value: '{{first_name}}' },
  { label: 'Last name', value: '{{last_name}}' },
  { label: 'Full name', value: '{{name}}' },
  { label: 'Email address', value: '{{email}}' },
  { label: 'Company name', value: '{{company_name}}' },
  { label: 'Unsubscribe link', value: '{{unsubscribe_url}}' },
  { label: 'Preferences link', value: '{{preferences_url}}' },
] as const

export const SAMPLE_VALUES: Record<string, string> = {
  first_name: 'Alex',
  last_name: 'Morgan',
  name: 'Alex Morgan',
  email: 'alex@example.com',
  company_name: 'ZozoMarket',
  unsubscribe_url: '#unsubscribe',
  preferences_url: '#preferences',
}

const TAG_ALIASES: Record<string, string> = {
  firstname: 'first_name',
  first_name: 'first_name',
  fname: 'first_name',
  lastname: 'last_name',
  last_name: 'last_name',
  lname: 'last_name',
  fullname: 'name',
  full_name: 'name',
  name: 'name',
  email: 'email',
  emailaddress: 'email',
  email_address: 'email',
  companyname: 'company_name',
  company_name: 'company_name',
  unsubscribeurl: 'unsubscribe_url',
  unsubscribe_url: 'unsubscribe_url',
  preferencesurl: 'preferences_url',
  preferences_url: 'preferences_url',
}

export function applyMergeTags(
  text: string,
  variables: Record<string, string> = SAMPLE_VALUES,
  unknownAsBracket = false,
): string {
  const lower: Record<string, string> = {}
  for (const [k, v] of Object.entries(variables)) {
    lower[k.toLowerCase()] = v
  }
  return text.replace(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_.]*)\s*\}\}/g, (_, rawKey: string) => {
    if (rawKey in variables) return variables[rawKey]
    const stripped = rawKey.includes('.') ? rawKey.slice(rawKey.indexOf('.') + 1) : rawKey
    if (stripped in variables) return variables[stripped]
    const low = stripped.toLowerCase()
    if (low in lower) return lower[low]
    const canonical = TAG_ALIASES[low]
    if (canonical && canonical in variables) return variables[canonical]
    if (canonical && canonical in lower) return lower[canonical]
    return unknownAsBracket ? `[${rawKey}]` : ''
  })
}

export function contactVariables(contact?: Contact | null): Record<string, string> {
  if (!contact) return { ...SAMPLE_VALUES }
  const extraLower: Record<string, string> = {}
  for (const [k, v] of Object.entries(contact.attributes || {})) {
    if (v !== undefined && v !== null && String(v).trim()) {
      extraLower[k.toLowerCase().replace(/-/g, '_')] = String(v).trim()
    }
  }
  const cleanName = (contact.name || '').trim()
  const spaceIdx = cleanName.indexOf(' ')
  const parsedFirst = spaceIdx === -1 ? cleanName : cleanName.slice(0, spaceIdx)
  const parsedLast = spaceIdx === -1 ? '' : cleanName.slice(spaceIdx + 1).trim()

  const first = parsedFirst || extraLower.first_name || extraLower.firstname || extraLower.fname || ''
  const last = parsedLast || extraLower.last_name || extraLower.lastname || extraLower.lname || ''
  const fullName =
    cleanName || extraLower.full_name || extraLower.fullname || extraLower.name || [first, last].filter(Boolean).join(' ')

  return {
    ...contact.attributes,
    first_name: first || 'there',
    last_name: last,
    name: fullName || contact.email,
    email: contact.email,
    unsubscribe_url: '#unsubscribe',
    preferences_url: '#preferences',
  }
}

export function applySampleTags(text: string): string {
  return applyMergeTags(text, SAMPLE_VALUES, true)
}

export function defaultGlobalStyle(brand?: Partial<Brand>): TemplateGlobalStyle {
  const accent = brand?.brandColor || '#4f46e5'
  return {
    outerBg: '#f3f4f6',
    contentBg: '#ffffff',
    contentWidth: 600,
    fontFamily: brand?.font || 'Inter',
    fontSize: 15,
    lineHeight: 1.5,
    textColor: '#1f2937',
    headingColor: '#111827',
    headingFont: brand?.font || 'Inter',
    linkColor: accent,
    linkUnderline: true,
    buttonBg: accent,
    buttonColor: '#ffffff',
    buttonRadius: 6,
    contentPadding: 0,
    cardRadius: 8,
  }
}

export function defaultColumnStyle(): ColumnStyle {
  return {
    bg: '',
    bgTransparent: false,
    padding: 8,
    borderWidth: 0,
    borderStyle: 'solid',
    borderColor: '#e5e7eb',
    borderRadius: 0,
    verticalAlign: 'top',
  }
}

export function blockPaddingCss(block: EmailBlock): string {
  const hasSide =
    block.paddingTop !== undefined ||
    block.paddingRight !== undefined ||
    block.paddingBottom !== undefined ||
    block.paddingLeft !== undefined
  if (!hasSide) return `${block.padding}px`
  const t = block.paddingTop ?? block.padding
  const r = block.paddingRight ?? block.padding
  const b = block.paddingBottom ?? block.padding
  const l = block.paddingLeft ?? block.padding
  return `${t}px ${r}px ${b}px ${l}px`
}

let blockSeq = 0

export function nextBlockId(type: string) {
  return `b${++blockSeq}-${Date.now().toString(36).slice(-4)}-${type}`
}

const DEFAULT_SOCIAL_ITEMS: SocialItem[] = [
  { platform: 'instagram', url: 'https://instagram.com', label: 'Instagram' },
  { platform: 'facebook', url: 'https://facebook.com', label: 'Facebook' },
  { platform: 'youtube', url: 'https://youtube.com', label: 'YouTube' },
  { platform: 'x', url: 'https://x.com', label: 'X (Twitter)' },
  { platform: 'linkedin', url: 'https://linkedin.com', label: 'LinkedIn' },
]

export function makeBlock(
  type: EmailBlock['type'],
  brand?: Partial<Brand>,
  extra?: Partial<EmailBlock>,
): EmailBlock {
  const color = brand?.brandColor || '#4f46e5'
  const font = brand?.font || 'Inter'
  const base: EmailBlock = {
    id: nextBlockId(type),
    type,
    text: '',
    align: 'center',
    size: 15,
    color: '#1f2937',
    bg: '#ffffff',
    padding: 16,
    font,
  }
  const presets: Partial<Record<EmailBlock['type'], Partial<EmailBlock>>> = {
    logo: { text: brand?.name || 'Your brand', size: 20, color, image: brand?.logoUrl || undefined },
    heading: { text: 'Write a clear headline', size: 26, padding: 14 },
    paragraph: {
      text: 'Hi {{first_name}}, share your update here. You can format text or add a <a href="https://example.com" target="_blank">clickable link</a> directly.',
      size: 15,
      align: 'left',
    },
    image: { text: 'Featured image', image: '' },
    button: {
      text: 'Get started',
      link: 'https://example.com',
      size: 15,
      bg: color,
      color: '#ffffff',
      actionType: 'url',
      target: '_blank',
      borderRadius: 6,
      paddingX: 24,
      paddingY: 12,
      borderWidth: 0,
      borderColor: color,
      fullWidth: false,
      fontWeight: '700',
    },
    divider: { text: '', color: '#e5e7eb', padding: 12 },
    spacer: { text: '', padding: 24 },
    columns: {
      text: '',
      size: 14,
      padding: 12,
      columnLayout: '50-50',
      columnGap: 16,
      stackOnMobile: true,
      columns: [
        [
          {
            id: nextBlockId('heading'),
            type: 'heading',
            text: 'First highlight',
            align: 'left',
            size: 17,
            color: '#111827',
            bg: '#f9fafb',
            padding: 8,
            font,
          },
          {
            id: nextBlockId('paragraph'),
            type: 'paragraph',
            text: 'Add a heading, image, button, or paragraph inside this column.',
            align: 'left',
            size: 14,
            color: '#4b5563',
            bg: '#f9fafb',
            padding: 8,
            font,
          },
        ],
        [
          {
            id: nextBlockId('heading'),
            type: 'heading',
            text: 'Second highlight',
            align: 'left',
            size: 17,
            color: '#111827',
            bg: '#f9fafb',
            padding: 8,
            font,
          },
          {
            id: nextBlockId('paragraph'),
            type: 'paragraph',
            text: 'Customize widths (50/50, 60/40, or 3 columns) in the right panel.',
            align: 'left',
            size: 14,
            color: '#4b5563',
            bg: '#f9fafb',
            padding: 8,
            font,
          },
        ],
      ],
    },
    social: {
      text: 'Follow us',
      size: 13,
      padding: 16,
      socialItems: DEFAULT_SOCIAL_ITEMS.map((i) => ({ ...i })),
      socialTheme: 'brand',
      socialShape: 'circle',
      socialSize: 32,
      socialGap: 10,
    },
    product: {
      text: 'Featured Product',
      image: '',
      width: 140,
      size: 16,
      padding: 16,
      align: 'left',
      productMeta: {
        title: 'Signature Starter Kit',
        description: 'Everything your team needs to launch faster with clean analytics.',
        price: '$49.00',
        compareAtPrice: '$69.00',
        badge: 'BESTSELLER',
        ctaLabel: 'Shop now',
        ctaUrl: 'https://example.com',
        layout: 'horizontal',
        borderColor: '#e5e7eb',
        buttonColor: color,
        buttonTextColor: '#ffffff',
      },
    },
    banner: {
      text: 'Save 20% this week',
      size: 20,
      bg: '#ffffff',
      color: '#ffffff',
      padding: 16,
      bannerMeta: {
        eyebrow: 'LIMITED TIME OFFER',
        headline: 'Save 20% on your next order',
        subtext: 'Use this exclusive subscriber code at checkout before Sunday midnight.',
        couponCode: 'WELCOME20',
        showCoupon: true,
        ctaLabel: 'Claim offer',
        ctaUrl: 'https://example.com',
        accentColor: color,
        ctaColor: '#ffffff',
      },
    },
    footer: {
      text: footerText(brand),
      size: 12,
      color: '#6b7280',
      bg: '#f9fafb',
      padding: 20,
      unsubscribeText: 'Unsubscribe',
      showUnsubscribe: true,
    },
  }
  return { ...base, ...presets[type], ...extra }
}

export function footerText(brand?: Partial<Brand>) {
  const company = brand?.name?.trim() || 'ZozoMarket'
  const address = brand?.mailingAddress?.trim()
  return address
    ? `${company} · ${address}\nManage your email preferences or {{unsubscribe_url}}.`
    : `${company} · You are receiving this email because you subscribed.\n{{unsubscribe_url}}`
}

/** Realistic default starter design inspired by modern CRM welcome layouts. */
export function blankDesign(brand?: Partial<Brand>): EmailBlock[] {
  const color = brand?.brandColor || '#4f46e5'
  const brandName = brand?.name?.trim() || 'ZozoMarket'
  return [
    makeBlock('logo', brand, { padding: 20 }),
    makeBlock('banner', brand, {
      padding: 12,
      bannerMeta: {
        eyebrow: `WELCOME TO ${brandName.toUpperCase()}`,
        headline: 'Glad to have you with us, {{first_name}}',
        subtext: 'Here is everything you need to get started in just a couple of minutes.',
        couponCode: '',
        showCoupon: false,
        ctaLabel: 'Explore your dashboard',
        ctaUrl: 'https://example.com',
        accentColor: color,
        ctaColor: '#ffffff',
      },
    }),
    makeBlock('heading', brand, {
      text: 'Your first steps start here',
      align: 'left',
      size: 22,
      padding: 16,
    }),
    makeBlock('paragraph', brand, {
      text: 'Hi {{first_name}},<br><br>Thank you for joining <strong>' + brandName + '</strong>. You can use this space to share product tips, onboarding resources, or include helpful <a href="https://example.com" target="_blank">getting started links</a> for your subscribers.',
      align: 'left',
      size: 15,
      padding: 12,
    }),
    makeBlock('button', brand, {
      text: 'Get started now',
      link: 'https://example.com',
      align: 'center',
      padding: 16,
    }),
    makeBlock('divider', brand),
    makeBlock('columns', brand, { padding: 12 }),
    makeBlock('social', brand, { padding: 16 }),
    makeBlock('footer', brand),
  ]
}

const PLACEHOLDER_FOOTER = 'Your company · {{unsubscribe_url}}'

function normalizeBlock(block: EmailBlock, brand?: Partial<Brand>): EmailBlock {
  if (block.type === 'footer') {
    const text = (block.text || '').trim()
    return {
      ...block,
      text: !text || text === PLACEHOLDER_FOOTER ? footerText(brand) : block.text,
      unsubscribeText: block.unsubscribeText ?? 'Unsubscribe',
      showUnsubscribe: block.showUnsubscribe ?? true,
    }
  }
  if (block.type === 'columns' && (!block.columns || block.columns.length === 0)) {
    const [left, right] = (block.text || '').split('|')
    return {
      ...block,
      columnLayout: block.columnLayout || '50-50',
      columnGap: block.columnGap ?? 16,
      stackOnMobile: block.stackOnMobile ?? true,
      columns: [
        [makeBlock('paragraph', brand, { text: (left ?? '').trim() || 'Left column', align: 'left', bg: '#f9fafb', padding: 10 })],
        [makeBlock('paragraph', brand, { text: (right ?? '').trim() || 'Right column', align: 'left', bg: '#f9fafb', padding: 10 })],
      ],
    }
  }
  if (block.type === 'social' && (!block.socialItems || block.socialItems.length === 0)) {
    return {
      ...block,
      socialItems: DEFAULT_SOCIAL_ITEMS.map((i) => ({ ...i })),
      socialTheme: block.socialTheme || 'brand',
      socialShape: block.socialShape || 'circle',
      socialSize: block.socialSize ?? 32,
      socialGap: block.socialGap ?? 10,
    }
  }
  return block
}

export function preserveSavedDesign(blocks: EmailBlock[], brand?: Partial<Brand>): EmailBlock[] {
  const normalized = blocks.map((block) => normalizeBlock(block, brand))
  return ensureFooter(normalized, brand)
}

export function ensureFooter(blocks: EmailBlock[], brand?: Partial<Brand>): EmailBlock[] {
  const has = blocks.some(
    (block) => block.type === 'footer' || (block.text && block.text.includes('unsubscribe_url')),
  )
  return has ? blocks : [...blocks, makeBlock('footer', brand)]
}

/** Deep block tree helpers supporting nested blocks inside multi-column layouts. */
export function findBlockLocation(
  blocks: EmailBlock[],
  targetId: string | null,
): { block: EmailBlock; parentId: string | null; colIndex: number | null } | null {
  if (!targetId) return null
  for (const block of blocks) {
    if (block.id === targetId) return { block, parentId: null, colIndex: null }
    if (block.columns) {
      for (let colIndex = 0; colIndex < block.columns.length; colIndex++) {
        const match = block.columns[colIndex].find((child) => child.id === targetId)
        if (match) return { block: match, parentId: block.id, colIndex }
      }
    }
  }
  return null
}

export function updateBlockInTree(
  blocks: EmailBlock[],
  targetId: string,
  updater: (block: EmailBlock) => EmailBlock,
): EmailBlock[] {
  return blocks.map((block) => {
    if (block.id === targetId) return updater(block)
    if (!block.columns) return block
    let changed = false
    const nextCols = block.columns.map((col) =>
      col.map((child) => {
        if (child.id === targetId) {
          changed = true
          return updater(child)
        }
        return child
      }),
    )
    return changed ? { ...block, columns: nextCols } : block
  })
}

export function removeBlockFromTree(blocks: EmailBlock[], targetId: string): EmailBlock[] {
  return blocks
    .filter((block) => block.id !== targetId)
    .map((block) =>
      block.columns
        ? { ...block, columns: block.columns.map((col) => col.filter((child) => child.id !== targetId)) }
        : block,
    )
}

export function cloneBlockWithFreshIds(block: EmailBlock): EmailBlock {
  return {
    ...block,
    id: nextBlockId(block.type),
    columns: block.columns?.map((col) => col.map((child) => cloneBlockWithFreshIds(child))),
  }
}

export function duplicateBlockInTree(
  blocks: EmailBlock[],
  targetId: string,
): { next: EmailBlock[]; createdId: string | null } {
  let createdId: string | null = null
  const out: EmailBlock[] = []
  for (const block of blocks) {
    if (block.id === targetId) {
      const copy = cloneBlockWithFreshIds(block)
      createdId = copy.id
      out.push(block, copy)
      continue
    }
    if (block.columns) {
      const nextCols = block.columns.map((col) => {
        const list: EmailBlock[] = []
        for (const child of col) {
          list.push(child)
          if (child.id === targetId) {
            const copy = cloneBlockWithFreshIds(child)
            createdId = copy.id
            list.push(copy)
          }
        }
        return list
      })
      out.push({ ...block, columns: nextCols })
      continue
    }
    out.push(block)
  }
  return { next: out, createdId }
}

export function shiftChildInColumn(
  blocks: EmailBlock[],
  parentId: string,
  colIndex: number,
  childId: string,
  dir: -1 | 1,
): EmailBlock[] {
  return blocks.map((block) => {
    if (block.id !== parentId || !block.columns) return block
    const cols = block.columns.map((col, idx) => {
      if (idx !== colIndex) return col
      const from = col.findIndex((c) => c.id === childId)
      const to = from + dir
      if (from < 0 || to < 0 || to >= col.length) return col
      const copy = [...col]
      const [item] = copy.splice(from, 1)
      copy.splice(to, 0, item)
      return copy
    })
    return { ...block, columns: cols }
  })
}

export function addChildToColumn(
  blocks: EmailBlock[],
  columnBlockId: string,
  colIndex: number,
  child: EmailBlock,
): EmailBlock[] {
  return blocks.map((block) => {
    if (block.id !== columnBlockId) return block
    const existing = block.columns ?? [[], []]
    const nextCols = existing.map((col, idx) => (idx === colIndex ? [...col, child] : col))
    return { ...block, columns: nextCols }
  })
}

export function resizeColumnLayout(
  block: EmailBlock,
  layout: NonNullable<EmailBlock['columnLayout']>,
  brand?: Partial<Brand>,
): EmailBlock {
  const targetCount = layout === '33-33-33' ? 3 : 2
  const current = block.columns ? [...block.columns] : [[], []]
  while (current.length < targetCount) {
    current.push([makeBlock('paragraph', brand, { text: 'New column content', align: 'left', bg: '#f9fafb', padding: 8 })])
  }
  if (current.length > targetCount) {
    const overflow = current.slice(targetCount).flat()
    current.length = targetCount
    current[targetCount - 1] = [...current[targetCount - 1], ...overflow]
  }
  const styles = block.columnStyles ? [...block.columnStyles] : []
  while (styles.length < targetCount) {
    styles.push(defaultColumnStyle())
  }
  if (styles.length > targetCount) {
    styles.length = targetCount
  }
  return { ...block, columnLayout: layout, columns: current, columnStyles: styles }
}

export type SectionLayout = {
  key: string
  name: string
  description: string
  cols: string
  create: (brand?: Partial<Brand>) => EmailBlock
}

export const SECTION_LAYOUTS: SectionLayout[] = [
  {
    key: '2-col-equal',
    name: '2 Columns (50 / 50)',
    description: 'Balanced two-column content row.',
    cols: '50 / 50',
    create: (brand) =>
      makeBlock('columns', brand, {
        columnLayout: '50-50',
        columnGap: 16,
        padding: 16,
        columnStyles: [
          { ...defaultColumnStyle(), bg: '#f9fafb', padding: 12, borderRadius: 6 },
          { ...defaultColumnStyle(), bg: '#f9fafb', padding: 12, borderRadius: 6 },
        ],
      }),
  },
  {
    key: '2-col-image-text',
    name: 'Image + Text Card',
    description: 'Image on the left, headline, copy, and CTA on the right.',
    cols: '40 / 60',
    create: (brand) =>
      makeBlock('columns', brand, {
        columnLayout: '40-60',
        columnGap: 20,
        padding: 16,
        bg: '#f8fafc',
        columnStyles: [
          { ...defaultColumnStyle(), padding: 8, verticalAlign: 'middle' },
          { ...defaultColumnStyle(), padding: 8, verticalAlign: 'middle' },
        ],
        columns: [
          [makeBlock('image', brand, { bgTransparent: true, padding: 4, width: 220, imageRadius: 8 })],
          [
            makeBlock('heading', brand, {
              text: 'Highlight a key offer',
              align: 'left',
              size: 20,
              bgTransparent: true,
              padding: 4,
            }),
            makeBlock('paragraph', brand, {
              text: 'Pair a visual on the left with concise copy and a focused call to action.',
              align: 'left',
              size: 14,
              bgTransparent: true,
              padding: 4,
            }),
            makeBlock('button', brand, {
              text: 'Learn more',
              align: 'left',
              bgTransparent: true,
              padding: 8,
            }),
          ],
        ],
      }),
  },
  {
    key: '2-col-text-image',
    name: 'Text + Image Card',
    description: 'Story and CTA on the left, visual on the right.',
    cols: '60 / 40',
    create: (brand) =>
      makeBlock('columns', brand, {
        columnLayout: '60-40',
        columnGap: 20,
        padding: 16,
        columnStyles: [
          { ...defaultColumnStyle(), padding: 8, verticalAlign: 'middle' },
          { ...defaultColumnStyle(), padding: 8, verticalAlign: 'middle' },
        ],
        columns: [
          [
            makeBlock('heading', brand, {
              text: 'Feature spotlight',
              align: 'left',
              size: 20,
              bgTransparent: true,
              padding: 4,
            }),
            makeBlock('paragraph', brand, {
              text: 'Describe why this matters to your subscribers in two crisp sentences.',
              align: 'left',
              size: 14,
              bgTransparent: true,
              padding: 4,
            }),
            makeBlock('button', brand, {
              text: 'Explore',
              align: 'left',
              bgTransparent: true,
              padding: 8,
            }),
          ],
          [makeBlock('image', brand, { bgTransparent: true, padding: 4, width: 220, imageRadius: 8 })],
        ],
      }),
  },
  {
    key: '3-col-grid',
    name: '3 Columns (33 / 33 / 33)',
    description: 'Three-column feature or product grid.',
    cols: '3 Cols',
    create: (brand) =>
      makeBlock('columns', brand, {
        columnLayout: '33-33-33',
        columnGap: 12,
        padding: 16,
        columnStyles: [
          { ...defaultColumnStyle(), bg: '#f9fafb', padding: 10, borderRadius: 6 },
          { ...defaultColumnStyle(), bg: '#f9fafb', padding: 10, borderRadius: 6 },
          { ...defaultColumnStyle(), bg: '#f9fafb', padding: 10, borderRadius: 6 },
        ],
        columns: [
          [
            makeBlock('heading', brand, { text: 'Column 1', align: 'left', size: 16, bgTransparent: true, padding: 4 }),
            makeBlock('paragraph', brand, { text: 'Short highlight copy.', align: 'left', size: 13, bgTransparent: true, padding: 4 }),
          ],
          [
            makeBlock('heading', brand, { text: 'Column 2', align: 'left', size: 16, bgTransparent: true, padding: 4 }),
            makeBlock('paragraph', brand, { text: 'Short highlight copy.', align: 'left', size: 13, bgTransparent: true, padding: 4 }),
          ],
          [
            makeBlock('heading', brand, { text: 'Column 3', align: 'left', size: 16, bgTransparent: true, padding: 4 }),
            makeBlock('paragraph', brand, { text: 'Short highlight copy.', align: 'left', size: 13, bgTransparent: true, padding: 4 }),
          ],
        ],
      }),
  },
  {
    key: 'sidebar-left',
    name: 'Left Sidebar (25 / 75)',
    description: 'Narrow icon/avatar column beside main content.',
    cols: '25 / 75',
    create: (brand) =>
      makeBlock('columns', brand, {
        columnLayout: '25-75',
        columnGap: 16,
        padding: 16,
        columnStyles: [
          { ...defaultColumnStyle(), padding: 8, verticalAlign: 'top' },
          { ...defaultColumnStyle(), padding: 8, verticalAlign: 'top' },
        ],
        columns: [
          [makeBlock('image', brand, { bgTransparent: true, padding: 4, width: 120, imageRadius: 8 })],
          [
            makeBlock('heading', brand, { text: 'Sidebar heading', align: 'left', size: 18, bgTransparent: true, padding: 4 }),
            makeBlock('paragraph', brand, { text: 'Main content column with plenty of room for details.', align: 'left', size: 14, bgTransparent: true, padding: 4 }),
          ],
        ],
      }),
  },
  {
    key: 'sidebar-right',
    name: 'Right Sidebar (75 / 25)',
    description: 'Wide main content beside a compact callout.',
    cols: '75 / 25',
    create: (brand) =>
      makeBlock('columns', brand, {
        columnLayout: '75-25',
        columnGap: 16,
        padding: 16,
        columnStyles: [
          { ...defaultColumnStyle(), padding: 8, verticalAlign: 'top' },
          { ...defaultColumnStyle(), bg: '#f8fafc', padding: 10, borderRadius: 6, verticalAlign: 'middle' },
        ],
        columns: [
          [
            makeBlock('heading', brand, { text: 'Main story', align: 'left', size: 18, bgTransparent: true, padding: 4 }),
            makeBlock('paragraph', brand, { text: 'Share your primary message here while highlighting an action on the right.', align: 'left', size: 14, bgTransparent: true, padding: 4 }),
          ],
          [makeBlock('button', brand, { text: 'Act now', align: 'center', fullWidth: true, bgTransparent: true, padding: 4 })],
        ],
      }),
  },
]

export type StarterLayout = {
  key: string
  name: string
  category: string
  description: string
  subject: string
  preheader: string
  design: (brand?: Partial<Brand>) => EmailBlock[]
}

export const starterLayouts: StarterLayout[] = [
  {
    key: 'welcome',
    name: 'Modern Welcome',
    category: 'Welcome Email',
    description: 'Clean header, hero welcome banner, intro letter, primary CTA, 2-column tips, and social footer.',
    subject: 'Welcome to {{company_name}}, {{first_name}}!',
    preheader: 'Here is how to get the most out of your new account.',
    design: (brand) => blankDesign(brand),
  },
  {
    key: 'product-launch',
    name: 'Product Showcase',
    category: 'Promotional',
    description: 'Spotlight a hero product card with pricing, badge, description, and customer benefits.',
    subject: 'Just launched for {{first_name}}',
    preheader: 'See what is new in our latest release.',
    design: (brand) =>
      ensureFooter(
        [
          makeBlock('logo', brand),
          makeBlock('heading', brand, { text: 'Introducing our latest release', size: 28 }),
          makeBlock('paragraph', brand, {
            text: 'Designed to help your team save hours every week. Read the full breakdown on <a href="https://example.com">our release page</a>.',
            align: 'center',
          }),
          makeBlock('product', brand),
          makeBlock('columns', brand),
          makeBlock('social', brand),
        ],
        brand,
      ),
  },
  {
    key: 'promotional',
    name: 'Flash Sale Promo',
    category: 'Promotional',
    description: 'High-contrast promo banner with coupon code pill and focused shop call-to-action.',
    subject: 'Exclusive offer inside for {{first_name}}',
    preheader: 'Use your subscriber discount code before it expires.',
    design: (brand) =>
      ensureFooter(
        [
          makeBlock('logo', brand),
          makeBlock('banner', brand),
          makeBlock('paragraph', brand, {
            text: 'Hi {{first_name}}, enjoy 20% off storewide this weekend. Tap below to apply your subscriber discount automatically.',
          }),
          makeBlock('button', brand, { text: 'Shop the sale', link: 'https://example.com' }),
          makeBlock('social', brand),
        ],
        brand,
      ),
  },
  {
    key: 'newsletter',
    name: 'Weekly Newsletter',
    category: 'Newsletter',
    description: 'Editorial digest with top story heading, multi-column highlights, and social links.',
    subject: 'This week’s top highlights, {{first_name}}',
    preheader: 'Quick reads and updates curated for you.',
    design: (brand) =>
      ensureFooter(
        [
          makeBlock('logo', brand),
          makeBlock('heading', brand, { text: 'Weekly Digest', align: 'left', size: 26 }),
          makeBlock('paragraph', brand, {
            text: 'Hi {{first_name}}, here are this week’s top stories and product updates from our team.',
            align: 'left',
          }),
          makeBlock('columns', brand),
          makeBlock('button', brand, { text: 'Read full issue', link: 'https://example.com' }),
          makeBlock('divider', brand),
          makeBlock('social', brand),
        ],
        brand,
      ),
  },
  {
    key: 'minimal',
    name: 'Plain Founder Note',
    category: 'General',
    description: 'Personal, distraction-free letter focused on plain copy and one direct link.',
    subject: 'Quick note for you, {{first_name}}',
    preheader: 'Wanted to check in personally.',
    design: (brand) =>
      ensureFooter(
        [
          makeBlock('paragraph', brand, {
            text: 'Hi {{first_name}},<br><br>I wanted to share a quick personal update and ask how things are going so far. Reply directly to this email anytime, or <a href="https://example.com">book a 15-minute chat here</a>.<br><br>Best,<br>The Team',
            align: 'left',
            padding: 24,
          }),
        ],
        brand,
      ),
  },
]
