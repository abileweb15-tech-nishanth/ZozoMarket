'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Building2,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
  Workflow,
  XCircle,
} from 'lucide-react'
import { KpiCard, PageHeader, Panel } from '@/components/app/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type AdminOverview } from '@/lib/api'

export default function AdminOverviewPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const ov = await api.admin.overview()
      setOverview(ov)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load admin overview')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Overview"
        description="Real-time cross-workspace metrics and email deliverability."
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading} className="gap-1.5">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading && !overview ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : overview ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Total Users"
              value={overview.totalUsers.toLocaleString()}
              detail={`${overview.activeUsers.toLocaleString()} active`}
              icon={Users}
            />
            <KpiCard
              label="Workspaces"
              value={overview.totalWorkspaces.toLocaleString()}
              detail={`${overview.awsConfiguredWorkspaces} AWS configured · ${overview.suspendedWorkspaces} suspended`}
              icon={Building2}
            />
            <KpiCard
              label="Total Contacts"
              value={overview.totalContacts.toLocaleString()}
              detail="Across all workspaces"
              icon={Mail}
            />
            <KpiCard
              label="Campaigns & Flows"
              value={overview.totalCampaigns.toLocaleString()}
              detail={`${overview.activeAutomations} active automations`}
              icon={Workflow}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Emails Sent"
              value={overview.emailsSent.toLocaleString()}
              detail={`${overview.emailsDelivered.toLocaleString()} delivered (${overview.deliveryRate}%)`}
              icon={Send}
            />
            <KpiCard
              label="Open Rate"
              value={`${overview.openRate}%`}
              detail={`${overview.emailsOpened.toLocaleString()} opened · ${overview.emailsClicked.toLocaleString()} clicked`}
              icon={Activity}
            />
            <KpiCard
              label="Bounced"
              value={overview.emailsBounced.toLocaleString()}
              detail={`${overview.bounceRate}% bounce rate`}
              icon={AlertTriangle}
            />
            <KpiCard
              label="Complaints"
              value={overview.emailsComplained.toLocaleString()}
              detail="Spam / abuse complaints"
              icon={XCircle}
            />
          </div>
        </>
      ) : null}

      <Panel title="Quick Actions" description="Jump to Super Admin management areas">
        <div className="grid gap-3 md:grid-cols-3">
          <Link
            href="/admin/users"
            className="flex items-center gap-3 rounded-lg border border-border p-3 hover:bg-muted/50 transition-colors"
          >
            <Users className="size-5 shrink-0 text-primary" />
            <div>
              <div className="text-sm font-medium">Users &amp; Workspaces</div>
              <div className="text-xs text-muted-foreground">Suspend accounts, manage roles, reset passwords</div>
            </div>
          </Link>
          <Link
            href="/admin/deliverability"
            className="flex items-center gap-3 rounded-lg border border-border p-3 hover:bg-muted/50 transition-colors"
          >
            <Activity className="size-5 shrink-0 text-primary" />
            <div>
              <div className="text-sm font-medium">Deliverability &amp; Logs</div>
              <div className="text-xs text-muted-foreground">Inspect opens, clicks, bounces, complaints, and failures</div>
            </div>
          </Link>
          <Link
            href="/admin/settings"
            className="flex items-center gap-3 rounded-lg border border-border p-3 hover:bg-muted/50 transition-colors"
          >
            <ShieldCheck className="size-5 shrink-0 text-primary" />
            <div>
              <div className="text-sm font-medium">Settings &amp; Audit Logs</div>
              <div className="text-xs text-muted-foreground">Toggle signups, maintenance mode, announcements, and audit logs</div>
            </div>
          </Link>
        </div>
      </Panel>
    </div>
  )
}
