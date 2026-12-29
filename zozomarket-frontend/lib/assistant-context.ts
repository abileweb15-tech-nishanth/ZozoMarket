import { findNav } from '@/lib/nav'

export interface AssistantPageContext {
  pageKey: string
  label: string
  group: string
  pathname: string
  suggestedPrompts: string[]
}

const ROUTE_PROMPTS: Record<string, string[]> = {
  '/dashboard': [
    'Explain how delivery, open, and click rates are calculated',
    'Walk me through sending my first email campaign',
    'How do I check if my AWS SES sending setup is ready?',
    'What should I configure first in a new workspace?',
  ],
  '/calendar': [
    'How do scheduled campaigns appear on the Campaign Calendar?',
    'Can I reschedule or edit a campaign after scheduling it?',
    'Best practices for spacing out weekly email sends',
  ],
  '/autopilot': [
    'How does the Autonomous Weekly Campaign Planner choose send times?',
    'What is the difference between Approval Required and Full Auto mode?',
    'How do autopilot guardrails protect subscriber engagement?',
  ],
  '/email/campaigns': [
    'Why would a campaign stay in Draft or mark as Failed?',
    'How do I target a specific segment or tag in a campaign?',
    'How does open, click, and unsubscribe tracking work?',
    'How can I export a campaign performance report?',
  ],
  '/email/builder': [
    'How do merge tags like {{first_name}} and {{unsubscribe_url}} work?',
    'How do I apply my workspace brand colors and logo to an email?',
    'Tips for mobile-friendly email layouts that avoid spam filters',
  ],
  '/email/templates': [
    'How do I create and save a reusable email template?',
    'Can I import an external HTML email template?',
    'How are template blocks converted into final email HTML?',
  ],
  '/email/automations': [
    'How do automation delays and Yes/No condition splits work?',
    'Why did a contact not enter my active automation?',
    'How does the automation approval tray work?',
  ],
  '/contacts': [
    'How do I filter contacts by custom attributes or tags?',
    'How do I import contacts from a CSV file safely?',
    'What happens when a contact unsubscribes or bounces?',
  ],
  '/contacts/lists': [
    'What is the difference between Segments and Tags?',
    'How do dynamic segment rules evaluate contacts?',
    'How do I target a segment in a new email campaign?',
  ],
  '/contacts/tags': [
    'How should I organize tags for campaigns and automations?',
    'Can an automation automatically add or remove tags?',
    'How do I bulk-tag existing contacts?',
  ],
  '/forms': [
    'How do I embed a signup form on my website?',
    'How do hosted landing pages work for lead capture?',
    'Can form submissions automatically trigger an email automation?',
  ],
  '/media': [
    'What image formats and file sizes work best in emails?',
    'How does AWS S3 media storage work with ZozoMarket?',
    'How do I insert uploaded media into the Email Builder?',
  ],
  '/analytics': [
    'Why do workspace-wide stats come from SES CloudWatch?',
    'How do I diagnose high bounce rates or low deliverability?',
    'How can I export analytics data for reporting?',
  ],
  '/settings': [
    'How do I configure AWS SES, SQS, and S3 credentials?',
    'What IAM policies are required for ZozoMarket AWS integration?',
    'How do I update my From email, Reply-To, and brand defaults?',
  ],
  '/profile': [
    'How do I update my profile name, avatar, or password?',
    'Where do I manage workspace-level sending settings?',
    'How do I navigate ZozoMarket documentation quickly?',
  ],
  '/documentation': [
    'Give me a quick overview of all ZozoMarket features',
    'Guide me through AWS SES setup step by step',
    'How do forms, segments, and automations connect together?',
  ],
}

const DEFAULT_PROMPTS = [
  'How do I set up AWS SES and verify my sender address?',
  'Walk me through creating and sending a campaign',
  'How do segments, tags, and automations work together?',
  'Troubleshoot why emails are not being delivered',
]

export function resolvePageContext(pathname: string): AssistantPageContext {
  const nav = findNav(pathname)
  const matchedHref = nav?.item.href ?? pathname

  let prompts = ROUTE_PROMPTS[matchedHref]
  if (!prompts) {
    const prefixMatch = Object.keys(ROUTE_PROMPTS).find(
      (key) => pathname === key || pathname.startsWith(`${key}/`),
    )
    prompts = prefixMatch ? ROUTE_PROMPTS[prefixMatch] : DEFAULT_PROMPTS
  }

  return {
    pageKey: matchedHref,
    label: nav?.item.label ?? 'ZozoMarket',
    group: nav?.group ?? 'Platform',
    pathname,
    suggestedPrompts: prompts,
  }
}
