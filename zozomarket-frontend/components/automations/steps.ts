import { Clock, Eraser, Flag, GitBranch, Mail, PencilLine, Square, Tag, Zap, type LucideIcon } from 'lucide-react'
import type { FlowNode, LeadForm, Segment, Template } from '@/lib/api'
import type { StepKind } from '@/lib/automation-tree'

export const TRIGGERS = [
  { type: 'contact_subscribed', label: 'Contact subscribes', needs: null },
  { type: 'tag_added', label: 'Tag is added', needs: 'tag' },
  { type: 'tag_removed', label: 'Tag is removed', needs: 'tag' },
  { type: 'list_added', label: 'Added to list / segment', needs: 'segment' },
  { type: 'link_clicked', label: 'Email link clicked', needs: 'url' },
  { type: 'form_submitted', label: 'Form is submitted', needs: 'form' },
] as const

export const PICKER: { group: string; kinds: StepKind[] }[] = [
  { group: 'Messages', kinds: ['Email'] },
  { group: 'Timing', kinds: ['Delay'] },
  { group: 'Conditions', kinds: ['Condition'] },
  { group: 'Contact actions', kinds: ['Add tag', 'Remove tag', 'Update field', 'Goal'] },
  { group: 'Exit', kinds: ['End'] },
]

export const STEP_META: Record<string, { icon: LucideIcon; title: string; hint: string; tone: string }> = {
  Trigger: { icon: Zap, title: 'Trigger', hint: 'Starts the automation', tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300' },
  Email: { icon: Mail, title: 'Send email', hint: 'Send one email', tone: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300' },
  Delay: { icon: Clock, title: 'Wait', hint: 'Pause before the next step', tone: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300' },
  Condition: { icon: GitBranch, title: 'If / else', hint: 'Split into Yes and No', tone: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300' },
  'Add tag': { icon: Tag, title: 'Add tag', hint: 'Tag the contact', tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' },
  'Remove tag': { icon: Eraser, title: 'Remove tag', hint: 'Take a tag off', tone: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' },
  'Update field': { icon: PencilLine, title: 'Update field', hint: 'Set a contact property', tone: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' },
  Goal: { icon: Flag, title: 'Goal', hint: 'Record a milestone', tone: 'bg-lime-100 text-lime-700 dark:bg-lime-950 dark:text-lime-300' },
  End: { icon: Square, title: 'End', hint: 'Exit the automation', tone: 'bg-muted text-muted-foreground' },
}

const CONDITIONS: Record<string, string> = {
  opened_previous: 'Opened the previous email',
  not_opened_previous: 'Did not open the previous email',
  clicked_previous: 'Clicked the previous email',
  not_clicked_previous: 'Did not click the previous email',
  has_tag: 'Has tag',
  not_has_tag: 'Does not have tag',
  in_segment: 'Is in list / segment',
  not_in_segment: 'Is not in list / segment',
  field_equals: 'Contact field equals',
  field_contains: 'Contact field contains',
}
export const CONDITION_OPTIONS = Object.entries(CONDITIONS).map(([value, label]) => ({ value, label }))

const plural = (amount: number, unit: string) => {
  const base = unit.replace(/s$/, '')
  return `${amount} ${amount === 1 ? base : `${base}s`}`
}

export function summary(
  node: FlowNode,
  ctx: {
    triggerType: string
    triggerConfig: Record<string, string>
    templates: Template[]
    forms: LeadForm[]
    segments?: Segment[]
  },
): string {
  const config = node.config as Record<string, string | number | undefined>
  switch (node.kind) {
    case 'Trigger': {
      const trigger = TRIGGERS.find((item) => item.type === ctx.triggerType)
      if (ctx.triggerType === 'tag_added') return `Tag is added: ${ctx.triggerConfig.tag || 'any tag'}`
      if (ctx.triggerType === 'tag_removed') return `Tag is removed: ${ctx.triggerConfig.tag || 'any tag'}`
      if (ctx.triggerType === 'list_added') {
        const seg = ctx.segments?.find((item) => item.id === ctx.triggerConfig.segmentId)
        return `List joined: ${seg?.name ?? 'any list'}`
      }
      if (ctx.triggerType === 'link_clicked') {
        return ctx.triggerConfig.urlContains
          ? `Link clicked: *${ctx.triggerConfig.urlContains}*`
          : 'Any email link clicked'
      }
      if (ctx.triggerType === 'form_submitted') {
        const form = ctx.forms.find((item) => item.id === ctx.triggerConfig.formId)
        return `Form is submitted: ${form?.name ?? 'any form'}`
      }
      return trigger?.label ?? 'Pick a trigger'
    }
    case 'Email': {
      const template = ctx.templates.find((item) => item.id === config.templateId)
      const subject = String(config.subject || template?.subject || '') || 'No subject yet'
      const source = template ? template.name : config.html ? 'Custom HTML' : 'No content yet'
      return `${subject} · ${source}`
    }
    case 'Delay': {
      if (config.mode === 'until') {
        const date = config.until ? new Date(String(config.until)) : null
        if (!date || Number.isNaN(date.getTime())) return 'Wait until — pick a date'
        return `Wait until ${date.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}`
      }
      return `Wait ${plural(Number(config.amount) || 0, String(config.unit || 'days'))}`
    }
    case 'Condition': {
      const type = String(config.type || 'opened_previous')
      if (type === 'has_tag') return `Has tag: ${config.tag || '—'}`
      if (type === 'not_has_tag') return `Does not have tag: ${config.tag || '—'}`
      if (type === 'in_segment' || type === 'not_in_segment') {
        const seg = ctx.segments?.find((item) => item.id === String(config.segmentId || ''))
        return `${type === 'in_segment' ? 'In list' : 'Not in list'}: ${seg?.name || '—'}`
      }
      if (type === 'field_equals' || type === 'field_contains') {
        const field = String(config.field || 'field')
        const value = String(config.value || '—')
        return `${field} ${type === 'field_equals' ? '=' : 'contains'} "${value}"`
      }
      return CONDITIONS[type] || 'Condition'
    }
    case 'Add tag':
    case 'Remove tag':
      return String(config.tag || 'No tag yet')
    case 'Update field': {
      const field = String(config.field || '').trim()
      const value = String(config.value || '').trim()
      return field ? `Set ${field} = ${value || '""'}` : 'Choose a contact field'
    }
    case 'Goal': {
      const goalLabel = node.label || 'Goal reached'
      const tag = String(config.tag || '').trim()
      const exit = config.afterGoal === 'exit'
      const extras = [tag ? `Tag: ${tag}` : null, exit ? 'Exits flow' : null].filter(Boolean)
      return extras.length > 0 ? `${goalLabel} · ${extras.join(' · ')}` : goalLabel
    }
    default:
      return 'Exit the automation'
  }
}
