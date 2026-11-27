'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Mail,
  MailCheck,
  MailOpen,
  MousePointerClick,
  RefreshCw,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  PageHeader,
  KpiCard,
  KpiCardSkeleton,
  NativeSelect,
  Panel,
  PanelChartSkeleton,
  StatusBadge,
  EmptyState,
  TableSkeleton,
  TableWrap,
  th,
  td,
  thRight,
  tdRight,
} from '@/components/app/shared'
import { Skeleton } from '@/components/ui/skeleton'
import { TrendChart, BarsChart, C } from '@/components/app/charts'
import { NewUserOnboarding } from '@/components/app/new-user-onboarding'
import {
  api,
  type AnalyticsCampaign,
  type EmailCampaign,
  type CalendarEvent,
  type EmailPerformancePoint,
  type DashboardKPIs,
  type MailSource,
  type WorkspaceSettings,
} from '@/lib/api'
import { cachedFetch, invalidateCache, peekCache } from '@/lib/query-cache'
import { loadUser, type SessionUser } from '@/lib/session'

const SOURCE_LABELS = ['All mail', 'Campaigns only', 'Automations only'] as const
const LABEL_TO_SOURCE: Record<(typeof SOURCE_LABELS)[number], MailSource> = {
  'All mail': 'all',
  'Campaigns only': 'campaigns',
  'Automations only': 'automations',
}

const BAR_METRIC_OPTIONS = [
  'Delivery, Open & Click %',
  'Open & Click %',
  'Delivery %',
  'Open %',
  'Click %',
  'Email Counts',
] as const

function computeDashboardRange(label: string): {
  start: string
  end: string
  interval: 'day' | 'week' | 'month'
  windowDays: number
} {
  const now = new Date()
  const end = now.toISOString().slice(0, 10)
  const startDate = new Date(now)
  let interval: 'day' | 'week' | 'month' = 'day'
  let windowDays = 30

  if (label === 'Last 7 days') {
    startDate.setDate(startDate.getDate() - 6)
    interval = 'day'
    windowDays = 7
  } else if (label === 'Last 90 days') {
    startDate.setDate(startDate.getDate() - 89)
    interval = 'week'
    windowDays = 90
  } else if (label === 'This year') {
    startDate.setMonth(0, 1)
    interval = 'month'
    windowDays = Math.max(1, Math.ceil((now.getTime() - startDate.getTime()) / 86400000) + 1)
  } else {
    startDate.setDate(startDate.getDate() - 29)
    interval = 'day'
    windowDays = 30
  }

  return { start: startDate.toISOString().slice(0, 10), end, interval, windowDays }
}

export default function DashboardPage() {
  const initialRange = computeDashboardRange('Last 30 days')
  const [kpis, setKpis] = useState<DashboardKPIs | null>(() =>
    peekCache<DashboardKPIs>(`dashboard:kpis:${initialRange.windowDays}:all`),
  )
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>(
    () => peekCache<EmailCampaign[]>('dashboard:campaigns') ?? [],
  )
  const [analyticsCampaigns, setAnalyticsCampaigns] = useState<AnalyticsCampaign[]>(
    () =>
      peekCache<AnalyticsCampaign[]>(
        `dashboard:analytics-campaigns:${initialRange.start}:${initialRange.end}`,
      ) ?? [],
  )
  const [calendar, setCalendar] = useState<CalendarEvent[]>(
    () => peekCache<CalendarEvent[]>('dashboard:calendar') ?? [],
  )
  const [emailPerf, setEmailPerf] = useState<EmailPerformancePoint[]>(
    () =>
      peekCache<EmailPerformancePoint[]>(
        `dashboard:perf:day:${initialRange.start}:${initialRange.end}:all:all`,
      ) ?? [],
  )
  const [workspace, setWorkspace] = useState<WorkspaceSettings | null>(() =>
    peekCache<WorkspaceSettings>('dashboard:workspace'),
  )
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null)
  const [onboardingDismissed, setOnboardingDismissed] = useState(false)

  // Independent per-section loading states (skip skeleton flash when warm cache exists)
  const [loadingWorkspace, setLoadingWorkspace] = useState(
    () => !peekCache<WorkspaceSettings>('dashboard:workspace'),
  )
  const [loadingKpis, setLoadingKpis] = useState(
    () => !peekCache<DashboardKPIs>(`dashboard:kpis:${initialRange.windowDays}:all`),
  )
  const [loadingCampaigns, setLoadingCampaigns] = useState(
    () => !peekCache<EmailCampaign[]>('dashboard:campaigns'),
  )
  const [loadingCalendar, setLoadingCalendar] = useState(
    () => !peekCache<CalendarEvent[]>('dashboard:calendar'),
  )
  const [loadingTrend, setLoadingTrend] = useState(
    () =>
      !peekCache<EmailPerformancePoint[]>(
        `dashboard:perf:day:${initialRange.start}:${initialRange.end}:all:all`,
      ),
  )
  const [loadingComparison, setLoadingComparison] = useState(
    () =>
      !peekCache<AnalyticsCampaign[]>(
        `dashboard:analytics-campaigns:${initialRange.start}:${initialRange.end}`,
      ),
  )
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshNonce, setRefreshNonce] = useState(0)

  // Graph & Bar Chart Filters
  const [dateRange, setDateRange] = useState('Last 30 days')
  const [sourceLabel, setSourceLabel] = useState<(typeof SOURCE_LABELS)[number]>('All mail')
  const mailSource: MailSource = LABEL_TO_SOURCE[sourceLabel]
  const [trendInterval, setTrendInterval] = useState<'day' | 'week' | 'month'>('day')
  const [trendCampaignId, setTrendCampaignId] = useState('all')
  const [trendMetric, setTrendMetric] = useState('All Metrics')
  const [barCampaignId, setBarCampaignId] = useState('all')
  const [barTypeFilter, setBarTypeFilter] = useState('All Types')
  const [barMetricFilter, setBarMetricFilter] = useState('Delivery, Open & Click %')

  const activeRange = computeDashboardRange(dateRange)
  const effectiveTrendInterval: 'day' | 'week' | 'month' =
    activeRange.windowDays > 186 && trendInterval === 'day' ? 'week' : trendInterval

  const handleDateRangeChange = useCallback((nextRange: string) => {
    setDateRange(nextRange)
    setTrendInterval(computeDashboardRange(nextRange).interval)
  }, [])

  const refreshAll = useCallback(() => {
    setLoadError(null)
    invalidateCache(['dashboard:', 'analytics:'])
    setRefreshNonce((n) => n + 1)
  }, [])

  // 1. Live workspace data (Campaigns, Calendar, Local Campaign Comparison — no blocking CloudWatch call)
  useEffect(() => {
    let active = true
    const force = refreshNonce > 0
    const fail = (err: Error) => {
      if (active) setLoadError(err.message)
      toast.error(err.message)
    }

    if (!peekCache<EmailCampaign[]>('dashboard:campaigns')) setLoadingCampaigns(true)
    cachedFetch('dashboard:campaigns', () => api.campaigns.list(), { force })
      .then((d) => {
        if (!active) return
        setCampaigns(d)
      })
      .catch(fail)
      .finally(() => {
        if (active) setLoadingCampaigns(false)
      })

    if (!peekCache<CalendarEvent[]>('dashboard:calendar')) setLoadingCalendar(true)
    cachedFetch('dashboard:calendar', () => api.calendar.list(), { force })
      .then((d) => {
        if (!active) return
        setCalendar(d)
      })
      .catch(fail)
      .finally(() => {
        if (active) setLoadingCalendar(false)
      })

    if (!peekCache<WorkspaceSettings>('dashboard:workspace')) setLoadingWorkspace(true)
    cachedFetch('dashboard:workspace', () => api.workspace.get(), { force })
      .then((ws) => {
        if (!active) return
        setWorkspace(ws)
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingWorkspace(false)
      })

    return () => {
      active = false
    }
  }, [refreshNonce])

  // 1b. Date-scoped campaign comparison bars
  useEffect(() => {
    let active = true
    const force = refreshNonce > 0
    const { start, end } = computeDashboardRange(dateRange)
    const key = `dashboard:analytics-campaigns:${start}:${end}`
    const warm = peekCache<AnalyticsCampaign[]>(key)
    if (warm && !force) {
      setAnalyticsCampaigns(warm)
      setLoadingComparison(false)
    } else {
      setLoadingComparison(true)
    }

    cachedFetch(key, () => api.analytics.getCampaigns(50, start, end, force), { force })
      .then((d) => {
        if (!active) return
        setAnalyticsCampaigns(d)
      })
      .catch((err: Error) => {
        if (active) setLoadError(err.message)
        toast.error(err.message)
      })
      .finally(() => {
        if (active) setLoadingComparison(false)
      })

    return () => {
      active = false
    }
  }, [dateRange, refreshNonce])

  useEffect(() => {
    const user = loadUser()
    setSessionUser(user)
    if (!user?.workspaceId) return
    try {
      setOnboardingDismissed(
        window.localStorage.getItem(`zozo.onboarding.dismissed.${user.workspaceId}`) === '1',
      )
    } catch {
      setOnboardingDismissed(false)
    }
  }, [])

  // 2. KPIs — instant from SWR cache if warm, refreshes in background or on Refresh button
  useEffect(() => {
    let active = true
    const force = refreshNonce > 0
    const { windowDays } = computeDashboardRange(dateRange)
    const key = `dashboard:kpis:${windowDays}:${mailSource}`
    const warm = peekCache<DashboardKPIs>(key)
    if (warm && !force) {
      setKpis(warm)
      setLoadingKpis(false)
    } else {
      setLoadingKpis(true)
    }

    cachedFetch(key, () => api.dashboard.getKPIs(windowDays, force, mailSource), { force })
      .then((d) => {
        if (!active) return
        setKpis(d)
      })
      .catch((err: Error) => {
        if (active) setLoadError(err.message)
        toast.error(err.message)
      })
      .finally(() => {
        if (active) setLoadingKpis(false)
      })

    return () => {
      active = false
    }
  }, [dateRange, mailSource, refreshNonce])

  // 3. Email trend line graph — instant from SWR cache if warm
  useEffect(() => {
    let active = true
    const force = refreshNonce > 0
    const { start, end } = computeDashboardRange(dateRange)
    const key = `dashboard:perf:${effectiveTrendInterval}:${start}:${end}:${trendCampaignId}:${mailSource}`
    const warm = peekCache<EmailPerformancePoint[]>(key)
    if (warm && !force) {
      setEmailPerf(warm)
      setLoadingTrend(false)
    } else {
      setLoadingTrend(true)
    }

    cachedFetch(
      key,
      () =>
        api.analytics.getEmailPerformance(
          effectiveTrendInterval,
          start,
          end,
          trendCampaignId,
          force,
          mailSource,
        ),
      { force },
    )
      .then((d) => {
        if (!active) return
        setEmailPerf(d)
      })
      .catch((err: Error) => {
        if (active) setLoadError(err.message)
        toast.error(err.message)
      })
      .finally(() => {
        if (active) setLoadingTrend(false)
      })

    return () => {
      active = false
    }
  }, [dateRange, effectiveTrendInterval, trendCampaignId, mailSource, refreshNonce])

  const sentCampaigns = campaigns.filter((c) => c.status === 'Sent')
  const upcomingEvents = calendar.filter((e) => e.status === 'Scheduled').slice(0, 5)
  const counts = {
    Draft: campaigns.filter((c) => c.status === 'Draft').length,
    Scheduled: campaigns.filter((c) => c.status === 'Scheduled').length,
    Sent: sentCampaigns.length,
  }

  const trendSeries = [
    ...(trendMetric === 'All Metrics' || trendMetric === 'Delivered'
      ? [{ key: 'delivered', label: 'Delivered', color: C.gray }]
      : []),
    ...(trendMetric === 'All Metrics' || trendMetric === 'Opens'
      ? [{ key: 'opens', label: 'Opens', color: C.primary }]
      : []),
    ...(trendMetric === 'All Metrics' || trendMetric === 'Clicks'
      ? [{ key: 'clicks', label: 'Clicks', color: C.indigo }]
      : []),
  ]

  const comparisonSource: AnalyticsCampaign[] = analyticsCampaigns

  const filteredBarCampaigns = comparisonSource
    .filter(
      (c) =>
        (barCampaignId === 'all' || c.id === barCampaignId) &&
        (barTypeFilter === 'All Types' || c.type === barTypeFilter),
    )
    .slice(0, 6)

  const barSeries =
    barMetricFilter === 'Email Counts'
      ? [
          { key: 'deliveredCount', label: 'Delivered', color: C.green },
          { key: 'opensCount', label: 'Opens', color: C.primary },
          { key: 'clicksCount', label: 'Clicks', color: C.indigo },
        ]
      : [
          ...(barMetricFilter === 'Delivery, Open & Click %' || barMetricFilter === 'Delivery %'
            ? [{ key: 'delivery', label: 'Delivery %', color: C.green }]
            : []),
          ...(barMetricFilter === 'Delivery, Open & Click %' ||
          barMetricFilter === 'Open & Click %' ||
          barMetricFilter === 'Open %'
            ? [{ key: 'open', label: 'Open %', color: C.primary }]
            : []),
          ...(barMetricFilter === 'Delivery, Open & Click %' ||
          barMetricFilter === 'Open & Click %' ||
          barMetricFilter === 'Click %'
            ? [{ key: 'click', label: 'Click %', color: C.indigo }]
            : []),
        ]

  const awsConfigured = Boolean(workspace?.hasAwsAccessKey && workspace?.hasAwsSecretKey)
  const totalContacts = kpis?.totalSubscribers.raw ?? 0
  const isFreshWorkspace =
    !loadingWorkspace &&
    !loadingCampaigns &&
    !loadingKpis &&
    workspace !== null &&
    !awsConfigured &&
    campaigns.length === 0 &&
    totalContacts === 0

  const dismissOnboarding = () => {
    setOnboardingDismissed(true)
    const wid = workspace?.id || sessionUser?.workspaceId
    if (wid) {
      try {
        window.localStorage.setItem(`zozo.onboarding.dismissed.${wid}`, '1')
      } catch {
        // ignore storage restrictions
      }
    }
  }

  const reopenOnboarding = () => {
    setOnboardingDismissed(false)
    const wid = workspace?.id || sessionUser?.workspaceId
    if (wid) {
      try {
        window.localStorage.removeItem(`zozo.onboarding.dismissed.${wid}`)
      } catch {
        // ignore storage restrictions
      }
    }
  }

  if (isFreshWorkspace && !onboardingDismissed && workspace) {
    return (
      <NewUserOnboarding
        user={sessionUser}
        workspace={workspace}
        totalContacts={totalContacts}
        totalCampaigns={campaigns.length}
        onSkipToDashboard={dismissOnboarding}
      />
    )
  }

  return (
    <div>
      <PageHeader
        title="Email Marketing Dashboard"
        description="Campaigns, delivery, and scheduled mail for this workspace."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect
              label="Mail source"
              value={sourceLabel}
              onChange={(v) => setSourceLabel(v as (typeof SOURCE_LABELS)[number])}
              options={SOURCE_LABELS}
            />
            <NativeSelect
              label="Dashboard date range"
              value={dateRange}
              onChange={handleDateRangeChange}
              options={['Last 7 days', 'Last 30 days', 'Last 90 days', 'This year']}
            />
            <Link href="/email/builder">
              <Button>
                <Mail /> Create Campaign
              </Button>
            </Link>
            <Button variant="outline" size="icon" title="Refresh live data" onClick={refreshAll}>
              <RefreshCw className="size-4" />
            </Button>
          </div>
        }
      />

      {!loadingWorkspace && workspace && !awsConfigured && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
            <AlertCircle className="size-4 shrink-0" />
            <span>
              <strong>Finish setting up {workspace.name}:</strong> Connect your Amazon SES keys in Settings to send live campaigns.
            </span>
          </div>
          <div className="flex items-center gap-2">
            {campaigns.length === 0 && totalContacts === 0 && (
              <Button size="sm" variant="outline" onClick={reopenOnboarding}>
                Setup guide
              </Button>
            )}
            <Button size="sm" nativeButton={false} render={<Link href="/settings?section=aws" />}>
              Connect Amazon SES
            </Button>
          </div>
        </div>
      )}

      {loadError && (
        <div className="mb-6 flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          <span className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            {loadError}
          </span>
          <Button size="sm" variant="outline" onClick={refreshAll}>
            Retry
          </Button>
        </div>
      )}

      {/* KPI cards */}
      {loadingKpis ? (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <KpiCardSkeleton key={idx} withDetail={idx <= 3} />
          ))}
        </div>
      ) : kpis ? (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <KpiCard
            label="Emails delivered"
            value={kpis.emailsDelivered.value}
            detail={kpis.emailsDelivered.detail}
            trend={kpis.emailsDelivered.trend}
            icon={MailCheck}
          />
          <KpiCard
            label="Avg. open rate"
            value={kpis.emailOpenRate.value}
            detail={kpis.emailOpenRate.detail}
            trend={kpis.emailOpenRate.trend}
            icon={MailOpen}
          />
          <KpiCard
            label="Avg. click rate"
            value={kpis.avgClickRate.value}
            detail={kpis.avgClickRate.detail}
            trend={kpis.avgClickRate.trend}
            icon={MousePointerClick}
          />
          <KpiCard
            label="Delivery rate"
            value={kpis.deliveryRate.value}
            detail={kpis.deliveryRate.detail}
            trend={kpis.deliveryRate.trend}
            icon={CheckCircle2}
          />
          <KpiCard
            label="Total subscribers"
            value={kpis.totalSubscribers.value}
            trend={kpis.totalSubscribers.trend}
            icon={Users}
          />
          <KpiCard
            label="Scheduled campaigns"
            value={kpis.scheduledCampaigns.value}
            trend={kpis.scheduledCampaigns.trend}
            icon={CalendarDays}
          />
        </div>
      ) : null}

      {/* Performance charts */}
      <div className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        {loadingTrend ? (
          <PanelChartSkeleton
            title="Email trend"
            description="Delivered, opens, and clicks for mail already sent"
          />
        ) : (
          <Panel
            title="Email trend"
            description={`${dateRange} · ${sourceLabel} · ${trendMetric}`}
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                <NativeSelect
                  size="sm"
                  label="Filter email trend interval"
                  value={effectiveTrendInterval}
                  onChange={(v) => setTrendInterval(v as 'day' | 'week' | 'month')}
                  options={[
                    ...(activeRange.windowDays <= 186 ? [{ label: 'Daily', value: 'day' }] : []),
                    { label: 'Weekly', value: 'week' },
                    { label: 'Monthly', value: 'month' },
                  ]}
                />
                {mailSource !== 'automations' && (
                  <NativeSelect
                    size="sm"
                    label="Filter email trend campaign"
                    value={trendCampaignId}
                    onChange={setTrendCampaignId}
                    options={[
                      { label: 'All campaigns', value: 'all' },
                      ...comparisonSource.map((c) => ({ label: c.name, value: c.id })),
                    ]}
                  />
                )}
                <NativeSelect
                  size="sm"
                  label="Filter email trend metric"
                  value={trendMetric}
                  onChange={setTrendMetric}
                  options={['All Metrics', 'Delivered', 'Opens', 'Clicks']}
                />
              </div>
            }
          >
            <TrendChart
              data={emailPerf}
              x="week"
              kind="line"
              series={trendSeries}
            />
          </Panel>
        )}

        {mailSource === 'automations' ? (
          loadingTrend ? (
            <PanelChartSkeleton
              title="Automation performance by period"
              description={`${dateRange} · Automations only`}
            />
          ) : (
            <Panel
              title="Automation performance by period"
              description={`${dateRange} · Delivered, opens, and clicks from automations`}
              actions={
                <NativeSelect
                  size="sm"
                  label="Filter automation bar metric"
                  value={trendMetric}
                  onChange={setTrendMetric}
                  options={['All Metrics', 'Delivered', 'Opens', 'Clicks']}
                />
              }
            >
              <BarsChart data={emailPerf} x="week" series={trendSeries} />
            </Panel>
          )
        ) : loadingComparison ? (
          <PanelChartSkeleton
            title="Campaign comparison"
            description={`${dateRange} · ${barMetricFilter}`}
          />
        ) : (
          <Panel
            title="Campaign comparison"
            description={`${dateRange} · ${barMetricFilter}`}
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                <NativeSelect
                  size="sm"
                  label="Filter bar chart campaign"
                  value={barCampaignId}
                  onChange={setBarCampaignId}
                  options={[
                    { label: 'All campaigns', value: 'all' },
                    ...comparisonSource.map((c) => ({ label: c.name, value: c.id })),
                  ]}
                />
                <NativeSelect
                  size="sm"
                  label="Filter campaign type"
                  value={barTypeFilter}
                  onChange={setBarTypeFilter}
                  options={['All Types', 'Newsletter', 'Promotional', 'Automated', 'Announcement']}
                />
                <NativeSelect
                  size="sm"
                  label="Filter campaign metric"
                  value={barMetricFilter}
                  onChange={setBarMetricFilter}
                  options={BAR_METRIC_OPTIONS}
                />
              </div>
            }
          >
            {filteredBarCampaigns.length === 0 ? (
              <div className="flex h-[240px] flex-col items-center justify-center text-center text-sm text-muted-foreground">
                <MailCheck className="mb-2 size-6 opacity-50" />
                <p className="font-medium text-foreground">No campaign activity in {dateRange.toLowerCase()}</p>
                <p className="mt-1 max-w-xs text-xs">
                  Switch the dashboard date range or send a campaign to compare broadcast metrics here.
                </p>
              </div>
            ) : (
              <BarsChart
                data={filteredBarCampaigns.map((c) => ({
                  name: c.name.split(' ').slice(0, 2).join(' '),
                  delivery: c.delivery ?? 0,
                  open: c.open ?? 0,
                  click: c.click ?? 0,
                  deliveredCount: c.delivered ?? 0,
                  opensCount: c.opens ?? 0,
                  clicksCount: c.clicks ?? 0,
                }))}
                x="name"
                series={barSeries}
              />
            )}
          </Panel>
        )}
      </div>

      {/* Recent campaigns + Upcoming scheduled emails */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel
          title="Recent campaigns"
          description="Latest broadcasts and newsletters"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {!loadingCampaigns && (
                <div className="hidden items-center gap-1.5 sm:flex">
                  {(['Draft', 'Scheduled', 'Sent'] as const).map((label) => (
                    <Link
                      key={label}
                      href="/email/campaigns"
                      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <span>{label}</span>
                      <span className="font-semibold text-foreground tabular-nums">{counts[label]}</span>
                    </Link>
                  ))}
                </div>
              )}
              <Link href="/email/campaigns">
                <Button variant="ghost" size="sm">
                  View all <ArrowRight className="ml-1 size-3.5" />
                </Button>
              </Link>
            </div>
          }
          bodyClassName="p-0"
        >
          {loadingCampaigns ? (
            <TableSkeleton columns={5} rows={4} />
          ) : campaigns.length === 0 ? (
            <EmptyState
              icon={Mail}
              title="No campaigns yet"
              description="Create your first email campaign to track delivery and engagement."
              action={
                <Button size="sm" nativeButton={false} render={<Link href="/email/builder" />}>
                  Create campaign
                </Button>
              }
            />
          ) : (
            <TableWrap>
              <table className="w-full">
                <thead className="border-b border-border bg-muted/60">
                  <tr>
                    <th scope="col" className={th}>Campaign</th>
                    <th scope="col" className={th}>Subject</th>
                    <th scope="col" className={th}>Status</th>
                    <th scope="col" className={thRight}>Open Rate</th>
                    <th scope="col" className={thRight}>Click Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {campaigns.slice(0, 5).map((c) => (
                    <tr key={c.id} className="transition-colors hover:bg-muted/40">
                      <td className={`${td} font-medium`}>
                        <Link href={`/email/builder?campaign=${c.id}`} className="hover:text-primary hover:underline">
                          {c.name}
                        </Link>
                      </td>
                      <td className={`${td} max-w-44 truncate text-muted-foreground`}>{c.subject || '—'}</td>
                      <td className={td}>
                        <StatusBadge status={c.status} />
                      </td>
                      <td className={tdRight}>{c.open !== null ? `${c.open}%` : '—'}</td>
                      <td className={tdRight}>{c.click !== null ? `${c.click}%` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Panel>

        <Panel
          title="Upcoming scheduled emails"
          description="Scheduled broadcasts & automated sequences"
          actions={
            <Link href="/calendar">
              <Button variant="ghost" size="sm">
                View calendar <ArrowRight className="ml-1 size-3.5" />
              </Button>
            </Link>
          }
          bodyClassName="p-0"
        >
          {loadingCalendar ? (
            <TableSkeleton columns={4} rows={4} />
          ) : upcomingEvents.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No upcoming scheduled emails"
              description="Schedule a campaign or automation to see upcoming send dates here."
            />
          ) : (
            <TableWrap>
              <table className="w-full">
                <thead className="border-b border-border bg-muted/60">
                  <tr>
                    {['Campaign', 'Send Date', 'Type', 'Status'].map((h) => (
                      <th key={h} scope="col" className={th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {upcomingEvents.map((e) => (
                    <tr key={e.id} className="transition-colors hover:bg-muted/40">
                      <td className={`${td} max-w-xs truncate font-medium`}>
                        <Link
                          href={`/email/builder?campaign=${encodeURIComponent(e.campaignId || e.id)}`}
                          className="hover:text-primary hover:underline"
                        >
                          {e.title}
                        </Link>
                      </td>
                      <td className={`${td} text-muted-foreground`}>
                        {new Date(`${e.date}T${e.time}`).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        at {e.time}
                      </td>
                      <td className={td}>
                        <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                          {e.type}
                        </span>
                      </td>
                      <td className={td}>
                        <StatusBadge status={e.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Panel>
      </div>
    </div>
  )
}
