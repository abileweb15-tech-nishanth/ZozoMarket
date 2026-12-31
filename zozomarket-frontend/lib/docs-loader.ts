import fs from 'node:fs/promises'
import path from 'node:path'

export type DocHeading = {
  id: string
  text: string
  level: 2 | 3
}

export type DocPage = {
  slug: string
  filename: string
  title: string
  label: string
  group: string
  order: number
  summary: string
  readingMinutes: number
  headings: DocHeading[]
  content: string
}

const GROUP_MAP: Record<string, { label: string; group: string; order?: number }> = {
  '01-introduction': { label: 'Introduction', group: 'Getting Started', order: 1 },
  '02-quick-start': { label: 'Quick Start', group: 'Getting Started', order: 2 },
  '03-aws-setup-and-configuration': { label: 'AWS Setup & Config', group: 'AWS & IAM Setup', order: 3 },
  '04-aws-iam-policies': { label: 'AWS IAM Policies', group: 'AWS & IAM Setup', order: 4 },
  '05-user-guide-features': { label: 'User Guide Overview', group: 'User Guides', order: 5 },
  '06-forms-and-landing-pages': { label: 'Forms & Landing Pages', group: 'User Guides', order: 6 },
  '08-dashboard-and-calendar': { label: 'Dashboard & Calendar', group: 'User Guides', order: 7 },
  '09-contacts-segments-and-tags': { label: 'Contacts, Segments & Tags', group: 'User Guides', order: 8 },
  '10-email-campaigns-builder-and-templates': { label: 'Campaigns, Builder & Templates', group: 'User Guides', order: 9 },
  '11-email-automation': { label: 'Email Automation', group: 'User Guides', order: 10 },
  '12-analytics-media-and-settings': { label: 'Analytics, Media & Settings', group: 'User Guides', order: 11 },
  '13-ai-assistant-and-ai-email-builder': { label: 'AI Assistant & AI Builder', group: 'User Guides', order: 12 },
  '07-developer-guide': { label: 'Developer Guide', group: 'Developer Docs', order: 99 },
  '06-developer-guide': { label: 'Developer Guide', group: 'Developer Docs', order: 99 },
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~()[\]{}]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
}

function resolveDocsDir(): string {
  return path.resolve(process.cwd(), '..', 'documentation')
}

function extractTitle(content: string, fallback: string): string {
  const match = /^#\s+(.+)$/m.exec(content)
  return match ? match[1].trim() : fallback
}

function extractSummary(content: string): string {
  const lines = content.split(/\r?\n/)
  const bodyLines: string[] = []
  let inCode = false
  for (const raw of lines) {
    const line = raw.trim()
    if (line.startsWith('```')) {
      inCode = !inCode
      continue
    }
    if (inCode || !line || line.startsWith('#') || line.startsWith('![') || line.startsWith('>') || line.startsWith('|') || line.startsWith('---')) {
      if (bodyLines.length > 0) break
      continue
    }
    bodyLines.push(line.replace(/[*_`[\]]/g, ''))
    if (bodyLines.join(' ').length >= 160) break
  }
  const combined = bodyLines.join(' ')
  return combined.length > 160 ? `${combined.slice(0, 157)}...` : combined
}

function extractHeadings(content: string): DocHeading[] {
  const headings: DocHeading[] = []
  const seen = new Map<string, number>()
  let inCode = false

  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim()
    if (line.startsWith('```')) {
      inCode = !inCode
      continue
    }
    if (inCode) continue
    const match = /^(#{2,3})\s+(.+)$/.exec(line)
    if (!match) continue
    const level = match[1].length as 2 | 3
    const text = match[2].replace(/[`*_~]/g, '').trim()
    const base = slugifyHeading(text) || 'section'
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    const id = count === 0 ? base : `${base}-${count}`
    headings.push({ id, text, level })
  }
  return headings
}

function humanizeSlug(slug: string): string {
  return slug
    .replace(/^\d+-/, '')
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ')
}

export async function loadAllDocs(): Promise<DocPage[]> {
  const dir = resolveDocsDir()
  let entries: string[]
  try {
    entries = await fs.readdir(dir)
  } catch {
    return []
  }

  const mdFiles = entries.filter((f) => f.toLowerCase().endsWith('.md')).sort((a, b) => a.localeCompare(b))
  const pages: DocPage[] = []

  for (const filename of mdFiles) {
    const slug = filename.replace(/\.md$/i, '')
    const fullPath = path.join(dir, filename)
    const content = await fs.readFile(fullPath, 'utf-8')
    const meta = GROUP_MAP[slug]
    const orderMatch = /^(\d+)-/.exec(slug)
    const order = meta?.order ?? (orderMatch ? Number.parseInt(orderMatch[1], 10) : 99)
    const title = extractTitle(content, humanizeSlug(slug))
    const label = meta?.label ?? humanizeSlug(slug)
    const group = meta?.group ?? 'Guides'
    const words = content.trim().split(/\s+/).filter(Boolean).length
    const readingMinutes = Math.max(1, Math.round(words / 200))

    pages.push({
      slug,
      filename,
      title,
      label,
      group,
      order,
      summary: extractSummary(content),
      readingMinutes,
      headings: extractHeadings(content),
      content,
    })
  }

  return pages.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
}
