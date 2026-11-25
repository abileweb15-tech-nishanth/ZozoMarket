'use client'

import Link from 'next/link'
import { ArrowRight, BookOpen, Check, LayoutTemplate } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { WorkspaceSettings } from '@/lib/api'
import type { SessionUser } from '@/lib/session'
import { cn } from '@/lib/utils'

type SetupStep = {
  id: string
  title: string
  description: string
  done: boolean
  required?: boolean
  primaryHref: string
  primaryLabel: string
  secondaryHref?: string
  secondaryLabel?: string
}

type NewUserOnboardingProps = {
  user: SessionUser | null
  workspace: WorkspaceSettings
  totalContacts: number
  totalCampaigns: number
  onSkipToDashboard: () => void
}

export function NewUserOnboarding({
  user,
  workspace,
  totalContacts,
  totalCampaigns,
  onSkipToDashboard,
}: NewUserOnboardingProps) {
  const firstName = (user?.name || workspace.ownerName || 'there').trim().split(' ')[0]
  const workspaceName = workspace.name || user?.workspaceName || 'your workspace'
  const profileReady = Boolean(workspace.name?.trim() && workspace.mailingAddress?.trim())
  const awsReady = Boolean(workspace.hasAwsAccessKey && workspace.hasAwsSecretKey)
  const contactsReady = totalContacts > 0
  const campaignsReady = totalCampaigns > 0

  const steps: SetupStep[] = [
    {
      id: 'workspace',
      title: 'Workspace profile & brand identity',
      description:
        'Add your logo, brand color, and default font so new email templates match your identity.',
      done: profileReady,
      primaryHref: '/settings?section=brand',
      primaryLabel: profileReady ? 'Customize brand' : 'Complete profile',
    },
    {
      id: 'aws',
      title: 'Connect Amazon SES credentials',
      description:
        'Add your AWS Access Key, Secret Key, and verified From Email to send campaigns and track engagement.',
      done: awsReady,
      required: true,
      primaryHref: '/settings?section=aws',
      primaryLabel: awsReady ? 'Manage AWS SES' : 'Connect Amazon SES',
    },
    {
      id: 'contacts',
      title: 'Add or import your first contacts',
      description:
        'Import a CSV list or add subscribers manually with tags and dynamic segments.',
      done: contactsReady,
      primaryHref: '/contacts',
      primaryLabel: contactsReady ? 'View contacts' : 'Add contacts',
    },
    {
      id: 'campaign',
      title: 'Create your first email campaign',
      description:
        'Start from 30 ready-to-edit templates or compose a layout in the visual email builder.',
      done: campaignsReady,
      primaryHref: '/email/templates',
      primaryLabel: 'Browse templates',
      secondaryHref: '/email/builder',
      secondaryLabel: 'Open builder',
    },
  ]

  const completedCount = steps.filter((s) => s.done).length
  const progressPct = Math.round((completedCount / steps.length) * 100)
  const nextStepId = steps.find((s) => !s.done)?.id ?? null

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-10">
      <div className="flex flex-col gap-3 border-b border-border/60 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Set up {workspaceName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Welcome, {firstName}. Complete these steps to connect your sender and launch your first campaign.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onSkipToDashboard} className="shrink-0 self-start sm:self-auto">
          Skip to dashboard
          <ArrowRight className="ml-1.5 size-3.5" />
        </Button>
      </div>

      <section aria-label="Workspace setup checklist" className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-semibold text-foreground">Getting started</h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {completedCount} of {steps.length} complete
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-muted sm:w-36" aria-hidden>
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {progressPct}%
            </span>
          </div>
        </div>

        <ol className="divide-y divide-border">
          {steps.map((step, index) => {
            const isNext = step.id === nextStepId
            return (
              <li
                key={step.id}
                className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/25 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <span
                    className={cn(
                      'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                      step.done
                        ? 'bg-success/15 text-success'
                        : isNext
                          ? 'border border-primary bg-primary/10 text-primary'
                          : 'border border-border bg-background text-muted-foreground',
                    )}
                    aria-label={step.done ? 'Completed' : `Step ${index + 1}`}
                  >
                    {step.done ? <Check className="size-3.5" aria-hidden /> : index + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={cn(
                          'text-sm font-medium',
                          step.done
                            ? 'text-muted-foreground line-through decoration-border'
                            : 'text-foreground',
                        )}
                      >
                        {step.title}
                      </h3>
                      {step.required && !step.done && (
                        <span className="rounded-md border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          Required
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {step.description}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2 pl-9 sm:pl-0">
                  {step.secondaryHref && step.secondaryLabel && (
                    <Button
                      size="sm"
                      variant="ghost"
                      nativeButton={false}
                      render={<Link href={step.secondaryHref} />}
                    >
                      {step.secondaryLabel}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={step.done ? 'ghost' : isNext ? 'default' : 'outline'}
                    nativeButton={false}
                    render={<Link href={step.primaryHref} />}
                  >
                    {step.primaryLabel}
                    {!step.done && <ArrowRight className="ml-1 size-3.5" />}
                  </Button>
                </div>
              </li>
            )
          })}
        </ol>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-3.5 text-xs">
        <span className="text-muted-foreground">
          Need help connecting Amazon SES or choosing a design?
        </span>
        <div className="flex items-center gap-4">
          <Link
            href="/email/templates"
            className="inline-flex items-center gap-1.5 font-medium text-foreground transition-colors hover:text-primary"
          >
            <LayoutTemplate className="size-3.5 text-muted-foreground" />
            Templates
          </Link>
          <Link
            href="/documentation"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-foreground transition-colors hover:text-primary"
          >
            <BookOpen className="size-3.5 text-muted-foreground" />
            Documentation
          </Link>
        </div>
      </div>
    </div>
  )
}
