'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
  MailCheck,
  MailOpen,
  MousePointerClick,
  Printer,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  PageHeader,
  KpiCard,
  KpiCardSkeleton,
  Panel,
  PanelChartSkeleton,
  NativeSelect,
  Segmented,
  TableSkeleton,
  TableWrap,
  th,
  td,
  thRight,
  tdRight,
  EmptyState,
} from '@/components/app/shared'
import { Skeleton } from '@/components/ui/skeleton'
import { TrendChart, BarsChart, C } from '@/components/app/charts'
import {
  exportAnalyticsToCsv,
  exportAnalyticsToPdf,
  openPrintablePdfReport,
  type AnalyticsExportPayload,
  type ExportKpiItem,
} from '@/lib/analytics-export'
import {
  api,
  type AnalyticsCampaign,
  type AnalyticsOverview,
  type EmailPerformancePoint,
  type MailSource,
  type SesAnalyticsResponse,
} from '@/lib/api'
import { cachedFetch, invalidateCache, peekCache } from '@/lib/query-cache'

const TABS = ['Email Analytics', 'AWS SES CloudWatch'] as const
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

const SES_TREND_METRIC_OPTIONS = [
  'Delivery & Engagement',
  'All CloudWatch Metrics',
  'Bounces & Complaints',
] as const

const SES_BAR_VIEW_OPTIONS = [
  'Campaign Rates (%)',
  'Campaign Counts',
  'Event Funnel',
] as const

const SES_FUNNEL_UNIT_OPTIONS = ['Event Counts', 'Rates (%)'] as const

const TIMEFRAME_OPTIONS = [
  { label: 'Last 24 Hours', value: '24h' },
  { label: 'Last 7 Days', value: '7d' },
  { label: 'Last 30 Days', value: '30d' },
  { label: 'Last 90 Days', value: '90d' },
]

function computeDateRange(label: string): {
  start: string
  end: string
  interval: 'day' | 'week' | 'month'
  windowDays: number
} {
  const now = new Date()
  const end = now.toISOString().slice(0, 10)
  const startDate = new Date(now)
  let interval: 'day' | 'week' | 'month' = 'week'
  let windowDays = 30

  if (label === 'Last 7 days') {
    startDate.setDate(startDate.getDate() - 6)
    interval = 'day'
    windowDays = 7
  } else if (label === 'Last 30 days') {
    startDate.setDate(startDate.getDate() - 29)
    interval = 'day'
    windowDays = 30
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

export default function EmailAnalyticsPage() {
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('Email Analytics')
  const [range, setRange] = useState('Last 30 days')
  const [sourceLabel, setSourceLabel] = useState<(typeof SOURCE_LABELS)[number]>('All mail')
  const mailSource: MailSource = LABEL_TO_SOURCE[sourceLabel]
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null)
  const [emailPerformance, setEmailPerformance] = useState<EmailPerformancePoint[]>([])
  const [campaigns, setCampaigns] = useState<AnalyticsCampaign[]>([])
  const [loadingAnalytics, setLoadingAnalytics] = useState<boolean>(true)
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>('all')
  const [trendInterval, setTrendInterval] = useState<'day' | 'week' | 'month'>('day')
  const [trendMetric, setTrendMetric] = useState<string>('All Metrics')
  const [barCampaignId, setBarCampaignId] = useState<string>('all')
  const [barTypeFilter, setBarTypeFilter] = useState<string>('All Types')
  const [barMetricFilter, setBarMetricFilter] = useState<string>('Delivery, Open & Click %')
  const [analyticsError, setAnalyticsError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  // AWS SES CloudWatch State
  const [timeframe, setTimeframe] = useState<string>('30d')
  const [campaign, setCampaign] = useState<string>('all')
  const [availableCampaigns, setAvailableCampaigns] = useState<string[]>([])
  const [sesData, setSesData] = useState<SesAnalyticsResponse | null>(null)
  const [loadingSes, setLoadingSes] = useState<boolean>(true)
  const [sesError, setSesError] = useState<string | null>(null)
  const [sesTrendMetric, setSesTrendMetric] = useState<string>('Delivery & Engagement')
  const [sesBarView, setSesBarView] = useState<string>('Campaign Rates (%)')
  const [sesFunnelUnit, setSesFunnelUnit] = useState<string>('Event Counts')

  const activeDateRange = useMemo(() => computeDateRange(range), [range])
  const effectiveTrendInterval: 'day' | 'week' | 'month' =
    activeDateRange.windowDays > 186 && trendInterval === 'day' ? 'week' : trendInterval

  const handleRangeChange = useCallback((nextRange: string) => {
    setRange(nextRange)
    setTrendInterval(computeDateRange(nextRange).interval)
  }, [])

  // Fetch CloudWatch SES Metrics (only when AWS SES CloudWatch tab is active, with SWR caching)
  const loadSesMetrics = useCallback(async (camp: string, tf: string, force = false) => {
    const key = `analytics:ses:${camp}:${tf}`
    const warm = peekCache<SesAnalyticsResponse>(key)
    if (warm && !force) {
      setSesData(warm)
      if (warm.availableCampaigns && warm.availableCampaigns.length > 0) {
        setAvailableCampaigns(warm.availableCampaigns)
      }
      setLoadingSes(false)
    } else {
      setLoadingSes(true)
    }
    setSesError(null)
    try {
      const data = await cachedFetch(
        key,
        () => api.analytics.getSesMetrics(camp, tf, force),
        { freshMs: 180_000, force },
      )
      setSesData(data)
      if (data.availableCampaigns && data.availableCampaigns.length > 0) {
        setAvailableCampaigns(data.availableCampaigns)
      }
    } catch (err) {
      setSesError(err instanceof Error ? err.message : 'Could not load AWS SES CloudWatch metrics.')
    } finally {
      setLoadingSes(false)
    }
  }, [])

  // Lazy CloudWatch loading only when viewing AWS SES CloudWatch tab
  useEffect(() => {
    if (activeTab !== 'AWS SES CloudWatch') return
    loadSesMetrics(campaign, timeframe)
  }, [activeTab, campaign, timeframe, loadSesMetrics])

  // Reactive Email Analytics loading when date range, source, interval, or campaign filter changes
  useEffect(() => {
    let active = true
    const force = reloadNonce > 0
    const { start, end } = activeDateRange
    const ovKey = `analytics:overview:${start}:${end}:${mailSource}`
    const perfKey = `analytics:perf:${effectiveTrendInterval}:${start}:${end}:${selectedCampaignId}:${mailSource}`
    const campKey = `analytics:campaigns:${start}:${end}`
    const warmOv = peekCache<AnalyticsOverview>(ovKey)
    const warmPerf = peekCache<EmailPerformancePoint[]>(perfKey)
    const warmCamps = peekCache<AnalyticsCampaign[]>(campKey)

    if (warmOv && warmPerf && warmCamps && !force) {
      setOverview(warmOv)
      setEmailPerformance(warmPerf)
      setCampaigns(warmCamps)
      setLoadingAnalytics(false)
    } else {
      setLoadingAnalytics(true)
    }
    setAnalyticsError(null)

    Promise.all([
      cachedFetch(ovKey, () => api.analytics.getOverview(start, end, force, mailSource), { force }),
      cachedFetch(
        perfKey,
        () =>
          api.analytics.getEmailPerformance(
            effectiveTrendInterval,
            start,
            end,
            selectedCampaignId,
            force,
            mailSource,
          ),
        { force },
      ),
      cachedFetch(campKey, () => api.analytics.getCampaigns(50, start, end, force), { force }),
    ])
      .then(([ov, perf, camps]) => {
        if (!active) return
        setOverview(ov)
        setEmailPerformance(perf)
        setCampaigns(camps)
      })
      .catch((err) => {
        if (!active) return
        setAnalyticsError(err instanceof Error ? err.message : 'Could not load email analytics.')
      })
      .finally(() => {
        if (active) setLoadingAnalytics(false)
      })
    return () => {
      active = false
    }
  }, [activeDateRange, mailSource, effectiveTrendInterval, selectedCampaignId, reloadNonce])

  const allComparisonCampaigns = useMemo(
    () =>
      campaigns.filter(
        (c) => c.status === 'Sent' || c.delivery !== null || c.open !== null || (c.sent ?? 0) > 0,
      ),
    [campaigns],
  )

  const displayCampaigns = useMemo(
    () =>
      allComparisonCampaigns.filter(
        (c) =>
          (barCampaignId === 'all' || c.id === barCampaignId) &&
          (barTypeFilter === 'All Types' || c.type === barTypeFilter),
      ),
    [allComparisonCampaigns, barCampaignId, barTypeFilter],
  )

  const trendSeries = useMemo(
    () => [
      ...(trendMetric === 'All Metrics' || trendMetric === 'Delivered'
        ? [{ key: 'delivered', label: 'Delivered', color: C.gray }]
        : []),
      ...(trendMetric === 'All Metrics' || trendMetric === 'Opens'
        ? [{ key: 'opens', label: 'Opens', color: C.primary }]
        : []),
      ...(trendMetric === 'All Metrics' || trendMetric === 'Clicks'
        ? [{ key: 'clicks', label: 'Clicks', color: C.indigo }]
        : []),
    ],
    [trendMetric],
  )

  const barSeries = useMemo(() => {
    if (barMetricFilter === 'Email Counts') {
      return [
        { key: 'deliveredCount', label: 'Delivered', color: C.green },
        { key: 'opensCount', label: 'Opens', color: C.primary },
        { key: 'clicksCount', label: 'Clicks', color: C.indigo },
      ]
    }
    return [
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
  }, [barMetricFilter])

  const campaignBarData = useMemo(
    () =>
      displayCampaigns.map((c) => ({
        name: c.name.split(' ').slice(0, 2).join(' '),
        delivery: c.delivery ?? 0,
        open: c.open ?? 0,
        click: c.click ?? 0,
        deliveredCount: c.delivered ?? 0,
        opensCount: c.opens ?? 0,
        clicksCount: c.clicks ?? 0,
      })),
    [displayCampaigns],
  )

  const displayBreakdown = useMemo(() => sesData?.breakdown ?? [], [sesData])
  const sesTimeseries = useMemo(() => sesData?.timeseries ?? [], [sesData])

  const displayMetrics = useMemo(() => ({
    metrics: sesData?.metrics ?? {
      send: 0,
      delivery: 0,
      open: 0,
      click: 0,
      bounce: 0,
      complaint: 0,
      reject: 0,
    },
    rates: sesData?.rates ?? {
      deliveryRate: 0,
      openRate: 0,
      clickRate: 0,
      bounceRate: 0,
      complaintRate: 0,
    },
  }), [sesData])

  const selectedTfLabel = TIMEFRAME_OPTIONS.find((t) => t.value === timeframe)?.label || timeframe
  const isOverall = campaign === 'all' || !campaign

  const sesTrendSeries = useMemo(() => {
    if (sesTrendMetric === 'Bounces & Complaints') {
      return [
        { key: 'bounced', label: 'Bounced', color: C.warning },
        { key: 'complaint', label: 'Complaints', color: C.destructive },
      ]
    }
    const base = [
      { key: 'sent', label: 'Sent', color: C.gray },
      { key: 'delivered', label: 'Delivered', color: C.green },
      { key: 'opened', label: 'Opened', color: C.primary },
      { key: 'clicked', label: 'Clicked', color: C.indigo },
    ]
    if (sesTrendMetric === 'All CloudWatch Metrics') {
      return [
        ...base,
        { key: 'bounced', label: 'Bounced', color: C.warning },
        { key: 'complaint', label: 'Complaints', color: C.destructive },
      ]
    }
    return base
  }, [sesTrendMetric])

  const hasSesBreakdownActivity = useMemo(
    () =>
      isOverall &&
      displayBreakdown.some(
        (r) =>
          r.sent > 0 ||
          r.delivered > 0 ||
          r.opened > 0 ||
          r.clicked > 0 ||
          r.bounced > 0 ||
          r.complaint > 0,
      ),
    [isOverall, displayBreakdown],
  )

  const sesBreakdownBarData = useMemo(
    () =>
      displayBreakdown.map((row) => ({
        name: row.campaign,
        deliveryRate: row.deliveryRate ?? 0,
        openRate: row.openRate ?? 0,
        clickRate: row.clickRate ?? 0,
        bounceRate: row.bounceRate ?? 0,
        sent: row.sent,
        delivered: row.delivered,
        opened: row.opened,
        clicked: row.clicked,
        bounced: row.bounced,
      })),
    [displayBreakdown],
  )

  const sesBreakdownBarSeries = useMemo(
    () =>
      sesBarView === 'Campaign Counts'
        ? [
            { key: 'sent', label: 'Sent', color: C.gray },
            { key: 'delivered', label: 'Delivered', color: C.green },
            { key: 'opened', label: 'Opened', color: C.primary },
            { key: 'clicked', label: 'Clicked', color: C.indigo },
            { key: 'bounced', label: 'Bounced', color: C.warning },
          ]
        : [
            { key: 'deliveryRate', label: 'Delivery %', color: C.green },
            { key: 'openRate', label: 'Open %', color: C.primary },
            { key: 'clickRate', label: 'Click %', color: C.indigo },
            { key: 'bounceRate', label: 'Bounce %', color: C.warning },
          ],
    [sesBarView],
  )

  const sesFunnelBarData = useMemo(() => {
    const m = displayMetrics.metrics
    const r = displayMetrics.rates
    if (sesFunnelUnit === 'Rates (%)') {
      return [
        { metric: 'Delivery %', value: r.deliveryRate },
        { metric: 'Open %', value: r.openRate },
        { metric: 'Click %', value: r.clickRate },
        { metric: 'Bounce %', value: r.bounceRate },
        { metric: 'Spam %', value: r.complaintRate },
      ]
    }
    return [
      { metric: 'Sent', value: m.send },
      { metric: 'Delivered', value: m.delivery },
      { metric: 'Opened', value: m.open },
      { metric: 'Clicked', value: m.click },
      { metric: 'Bounced', value: m.bounce },
      { metric: 'Complaints', value: m.complaint },
    ]
  }, [displayMetrics, sesFunnelUnit])

  // Build comprehensive export payload from active view and data
  const getExportPayload = (): AnalyticsExportPayload => {
    const isSes = activeTab === 'AWS SES CloudWatch'
    const generatedAt = new Date().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })

    const kpiItems: ExportKpiItem[] = isSes
      ? [
          { label: 'Total Sent', value: displayMetrics.metrics.send.toLocaleString(), subtext: 'Delivered SES mails' },
          { label: 'Delivered', value: displayMetrics.metrics.delivery.toLocaleString(), detail: `${displayMetrics.rates.deliveryRate}% Delivery rate` },
          { label: 'Opened', value: displayMetrics.metrics.open.toLocaleString(), detail: `${displayMetrics.rates.openRate}% Open rate` },
          { label: 'Clicked', value: displayMetrics.metrics.click.toLocaleString(), detail: `${displayMetrics.rates.clickRate}% Click rate (CTR)` },
          { label: 'Bounced', value: displayMetrics.metrics.bounce.toLocaleString(), detail: `${displayMetrics.rates.bounceRate}% Bounce rate` },
          { label: 'Complaints', value: displayMetrics.metrics.complaint.toLocaleString(), detail: `${displayMetrics.rates.complaintRate}% Spam rate` },
        ]
      : [
          {
            label: 'Delivered emails',
            value: (overview?.delivered ?? 0).toLocaleString(),
            detail: `${overview?.campaignDelivered ?? 0} campaign · ${overview?.automationDelivered ?? 0} automation`,
          },
          {
            label: 'Campaign emails',
            value: (overview?.campaignDelivered ?? 0).toLocaleString(),
            detail: `${(overview?.campaignSent ?? 0).toLocaleString()} sent`,
          },
          {
            label: 'Automation emails',
            value: (overview?.automationDelivered ?? 0).toLocaleString(),
            detail: `${(overview?.automationSent ?? 0).toLocaleString()} sent`,
          },
          {
            label: 'Avg. open rate',
            value: `${(overview?.openRate ?? 0).toFixed(1)}%`,
            detail: `${(overview?.opens ?? 0).toLocaleString()} opened`,
          },
          {
            label: 'Avg. click rate',
            value: `${(overview?.clickRate ?? 0).toFixed(1)}%`,
            detail: `${(overview?.clicks ?? 0).toLocaleString()} clicked`,
          },
        ]

    return {
      title: isSes ? 'AWS SES Campaign Tracking & Analytics' : 'Email Analytics',
      subtitle: isSes
        ? 'Real-time Amazon SES CloudWatch metrics, dynamic campaign tags, deliverability, and engagement rates.'
        : `Delivery, open rates, and click engagement across your workspace (${sourceLabel}).`,
      range: isSes ? `${selectedTfLabel} (${isOverall ? 'All Campaigns' : campaign})` : range,
      activeTab,
      generatedAt,
      kpis: kpiItems,
      performance: isSes ? [] : emailPerformance,
      campaigns: isSes
        ? []
        : displayCampaigns.map((c) => ({
            name: c.name,
            audience: c.audience,
            delivery: c.delivery,
            open: c.open,
            click: c.click,
          })),
      sesBreakdown: isSes ? displayBreakdown : undefined,
      sesTimeseries: isSes ? sesTimeseries : undefined,
    }
  }

  const handleExportPdf = () => {
    try {
      const payload = getExportPayload()
      exportAnalyticsToPdf(payload)
      toast.success('Opening PDF print preview…')
    } catch {
      toast.error('Failed to export PDF')
    }
  }

  const handlePrintPreview = () => {
    try {
      const payload = getExportPayload()
      openPrintablePdfReport(payload, false)
      toast.info('Opening printable report preview…')
    } catch {
      toast.error('Failed to open preview')
    }
  }

  const handleExportCsv = () => {
    try {
      const payload = getExportPayload()
      exportAnalyticsToCsv(payload)
      toast.success('CSV spreadsheet exported successfully!')
    } catch {
      toast.error('Failed to export CSV')
    }
  }

  const renderExportMenu = () => (
    <DropdownMenu>
      <DropdownMenuTrigger
        type="button"
        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring cursor-pointer"
      >
        <Download className="size-4" />
        Export Report
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 border border-border bg-popover p-1.5 text-popover-foreground shadow-md">
        <DropdownMenuItem
          onClick={handleExportPdf}
          className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 hover:bg-muted transition-colors"
        >
          <FileText className="size-4 shrink-0 text-primary" />
          <div className="flex flex-col">
            <span className="font-semibold text-xs text-foreground">Save as PDF Report</span>
            <span className="text-[10px] text-muted-foreground">Executive printable document</span>
          </div>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={handlePrintPreview}
          className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 hover:bg-muted transition-colors"
        >
          <Printer className="size-4 shrink-0 text-muted-foreground" />
          <div className="flex flex-col">
            <span className="font-semibold text-xs text-foreground">Print / PDF Preview</span>
            <span className="text-[10px] text-muted-foreground">Preview before saving</span>
          </div>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={handleExportCsv}
          className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 hover:bg-muted transition-colors"
        >
          <FileSpreadsheet className="size-4 shrink-0 text-success" />
          <div className="flex flex-col">
            <span className="font-semibold text-xs text-foreground">Download CSV Data</span>
            <span className="text-[10px] text-muted-foreground">Spreadsheet format (.csv)</span>
          </div>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title={activeTab === 'AWS SES CloudWatch' ? 'AWS SES Campaign Telemetry' : 'Email Analytics'}
        description={
          activeTab === 'AWS SES CloudWatch'
            ? 'Real-time Amazon SES CloudWatch metrics, campaign tags, deliverability, and engagement.'
            : 'Delivery, open rates, and click engagement across your campaigns and automations.'
        }
        actions={
          <>
            <Segmented
              label="Analytics View"
              value={activeTab}
              onChange={setActiveTab}
              options={TABS}
            />
            {activeTab === 'Email Analytics' ? (
              <>
                <NativeSelect
                  label="Mail source"
                  value={sourceLabel}
                  onChange={(v) => setSourceLabel(v as (typeof SOURCE_LABELS)[number])}
                  options={SOURCE_LABELS}
                />
                <NativeSelect
                  label="Date range"
                  value={range}
                  onChange={handleRangeChange}
                  options={['Last 7 days', 'Last 30 days', 'Last 90 days', 'This year']}
                />
              </>
            ) : (
              <Button
                variant="outline"
                onClick={() => {
                  invalidateCache('analytics:ses:')
                  loadSesMetrics(campaign, timeframe, true)
                  toast.success('Refreshing CloudWatch metrics…')
                }}
                disabled={loadingSes}
              >
                <RefreshCw className={`size-4 ${loadingSes ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            )}
            {renderExportMenu()}
          </>
        }
      />

      {/* ========================================================================= */}
      {/* TAB 1: EMAIL ANALYTICS                                                    */}
      {/* ========================================================================= */}
      {activeTab === 'Email Analytics' && (
        <div className="space-y-6">
          {/* Key Delivery & Engagement Metrics */}
          {analyticsError && !loadingAnalytics && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <span>{analyticsError}</span>
              <Button variant="outline" size="sm" onClick={() => setReloadNonce((n) => n + 1)}>
                Retry
              </Button>
            </div>
          )}
          <section aria-labelledby="kpi-heading">
            <h2 id="kpi-heading" className="mb-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Key Delivery &amp; Engagement Metrics
            </h2>
            {loadingAnalytics ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <KpiCardSkeleton withDetail />
                <KpiCardSkeleton withDetail />
                <KpiCardSkeleton withDetail />
                <KpiCardSkeleton withDetail />
                <KpiCardSkeleton withDetail />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <KpiCard
                  label="Delivered emails"
                  value={(overview?.delivered ?? 0).toLocaleString()}
                  detail={
                    mailSource === 'all'
                      ? `${(overview?.campaignDelivered ?? 0).toLocaleString()} campaign · ${(overview?.automationDelivered ?? 0).toLocaleString()} automation`
                      : `${overview?.sent ?? 0} sent · ${overview?.deliveryRate ?? 0}% delivery`
                  }
                  icon={MailCheck}
                />
                <KpiCard
                  label="Campaign emails"
                  value={(overview?.campaignDelivered ?? 0).toLocaleString()}
                  detail={`${(overview?.campaignSent ?? 0).toLocaleString()} sent`}
                  icon={Send}
                />
                <KpiCard
                  label="Automation emails"
                  value={(overview?.automationDelivered ?? 0).toLocaleString()}
                  detail={`${(overview?.automationSent ?? 0).toLocaleString()} sent`}
                  icon={Layers}
                />
                <KpiCard
                  label="Avg. open rate"
                  value={`${(overview?.openRate ?? 0).toFixed(1)}%`}
                  detail={`${(overview?.opens ?? 0).toLocaleString()} opened`}
                  icon={MailOpen}
                />
                <KpiCard
                  label="Avg. click rate"
                  value={`${(overview?.clickRate ?? 0).toFixed(1)}%`}
                  detail={`${(overview?.clicks ?? 0).toLocaleString()} clicked`}
                  icon={MousePointerClick}
                />
              </div>
            )}
          </section>

          {/* Performance Trend & Campaign Comparison Charts */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {loadingAnalytics ? (
              <>
                <PanelChartSkeleton title="Email performance trend" description={range} />
                <PanelChartSkeleton
                  title={mailSource === 'automations' ? 'Automation performance by period' : 'Campaign comparison'}
                  description={mailSource === 'automations' ? range : barMetricFilter}
                />
              </>
            ) : (
              <>
                <Panel
                  title="Email performance trend"
                  description={`${range} · ${sourceLabel} · ${trendMetric}`}
                  actions={
                    <div className="flex flex-wrap items-center gap-1.5">
                      <NativeSelect
                        size="sm"
                        label="Filter trend interval"
                        value={effectiveTrendInterval}
                        onChange={(v) => setTrendInterval(v as 'day' | 'week' | 'month')}
                        options={[
                          ...(activeDateRange.windowDays <= 186 ? [{ label: 'Daily', value: 'day' }] : []),
                          { label: 'Weekly', value: 'week' },
                          { label: 'Monthly', value: 'month' },
                        ]}
                      />
                      {mailSource !== 'automations' && (
                        <NativeSelect
                          size="sm"
                          label="Filter trend by campaign"
                          value={selectedCampaignId}
                          onChange={setSelectedCampaignId}
                          options={[
                            { label: 'All campaigns', value: 'all' },
                            ...allComparisonCampaigns.map((c) => ({ label: c.name, value: c.id })),
                          ]}
                        />
                      )}
                      <NativeSelect
                        size="sm"
                        label="Filter trend metric"
                        value={trendMetric}
                        onChange={setTrendMetric}
                        options={['All Metrics', 'Delivered', 'Opens', 'Clicks']}
                      />
                    </div>
                  }
                >
                  <TrendChart
                    data={emailPerformance}
                    x="week"
                    kind="line"
                    series={trendSeries}
                  />
                </Panel>

                {mailSource === 'automations' ? (
                  <Panel
                    title="Automation performance by period"
                    description={`${range} · Delivered, opens, and clicks from automations`}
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
                    <BarsChart data={emailPerformance} x="week" series={trendSeries} />
                  </Panel>
                ) : (
                  <Panel
                    title="Campaign comparison"
                    description={`${range} · ${barMetricFilter}`}
                    actions={
                      <div className="flex flex-wrap items-center gap-1.5">
                        <NativeSelect
                          size="sm"
                          label="Filter comparison campaign"
                          value={barCampaignId}
                          onChange={setBarCampaignId}
                          options={[
                            { label: 'All campaigns', value: 'all' },
                            ...allComparisonCampaigns.map((c) => ({ label: c.name, value: c.id })),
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
                          label="Filter comparison metric"
                          value={barMetricFilter}
                          onChange={setBarMetricFilter}
                          options={BAR_METRIC_OPTIONS}
                        />
                      </div>
                    }
                  >
                    {campaignBarData.length === 0 ? (
                      <div className="flex h-[240px] flex-col items-center justify-center text-center text-sm text-muted-foreground">
                        <MailCheck className="mb-2 size-6 opacity-50" />
                        <p className="font-medium text-foreground">No campaign activity in {range.toLowerCase()}</p>
                        <p className="mt-1 max-w-xs text-xs">
                          Switch the date range above or send a campaign to compare broadcast metrics here.
                        </p>
                      </div>
                    ) : (
                      <BarsChart data={campaignBarData} x="name" series={barSeries} />
                    )}
                  </Panel>
                )}
              </>
            )}
          </div>

          {/* Top-performing email campaigns table */}
          <Panel
            title="Top-performing email campaigns"
            description={
              mailSource === 'automations'
                ? `Broadcast campaigns active in ${range.toLowerCase()} (KPIs and charts above are filtered to Automations only)`
                : `Delivery, open rate, and click rate across broadcasts in ${range.toLowerCase()}`
            }
            bodyClassName="p-0"
          >
            {loadingAnalytics ? (
              <TableSkeleton columns={5} rows={4} />
            ) : displayCampaigns.length === 0 ? (
              <EmptyState
                icon={MailCheck}
                title="No sent campaigns yet"
                description="Send your first campaign to see per-campaign delivery, open, and click rates here."
              />
            ) : (
              <TableWrap>
                <table className="w-full">
                  <thead className="border-b border-border bg-muted/60">
                    <tr>
                      <th scope="col" className={th}>Campaign Name</th>
                      <th scope="col" className={th}>Audience</th>
                      <th scope="col" className={thRight}>Delivery Rate</th>
                      <th scope="col" className={thRight}>Open Rate</th>
                      <th scope="col" className={thRight}>Click Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {displayCampaigns.map((c) => (
                      <tr key={c.id} className="transition-colors hover:bg-muted/40">
                        <td className={`${td} font-medium`}>{c.name}</td>
                        <td className={`${td} text-muted-foreground`}>{c.audience || 'All Subscribers'}</td>
                        <td className={tdRight}>{c.delivery !== null ? `${c.delivery}%` : '—'}</td>
                        <td className={tdRight}>
                          <span className="font-semibold text-foreground">
                            {c.open !== null ? `${c.open}%` : '—'}
                          </span>
                        </td>
                        <td className={tdRight}>{c.click !== null ? `${c.click}%` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
          </Panel>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: AWS SES CLOUDWATCH                                                 */}
      {/* ========================================================================= */}
      {activeTab === 'AWS SES CloudWatch' && (
        <div className="space-y-6">
          {/* Controls Bar: Timeframe & Campaign Selectors */}
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Timeframe
                </span>
                <NativeSelect
                  size="sm"
                  label="Timeframe"
                  value={timeframe}
                  onChange={setTimeframe}
                  options={TIMEFRAME_OPTIONS}
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Campaign
                </span>
                <NativeSelect
                  size="sm"
                  label="Campaign"
                  value={campaign}
                  onChange={setCampaign}
                  options={[
                    { label: 'Overall (All Campaigns Combined)', value: 'all' },
                    ...availableCampaigns.map((c) => ({ label: c, value: c })),
                  ]}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-block size-1.5 rounded-full bg-success" />
              <span>
                {isOverall ? 'All campaigns' : campaign} · Last {selectedTfLabel}
              </span>
              <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 text-[11px]">
                AWS SES account telemetry
              </span>
            </div>
          </div>

          {/* CloudWatch SES Key Performance Indicators */}
          {sesError && !loadingSes && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <span>{sesError}</span>
              <Button variant="outline" size="sm" onClick={() => loadSesMetrics(campaign, timeframe)}>
                Retry
              </Button>
            </div>
          )}
          <section aria-labelledby="ses-kpis-heading">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="ses-kpis-heading" className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                CloudWatch SES Key Performance Indicators
              </h2>
              {loadingSes && <span className="text-xs text-muted-foreground">Updating metrics…</span>}
            </div>

            {loadingSes ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <KpiCardSkeleton key={idx} withDetail />
                ))}
              </div>
            ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Total Sent</span>
                  <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Send className="size-4" />
                  </span>
                </div>
                <span className="text-2xl font-semibold tracking-tight tabular-nums">
                  {loadingSes ? '…' : displayMetrics.metrics.send.toLocaleString()}
                </span>
                <span className="text-xs text-muted-foreground">Submitted to AWS SES</span>
              </div>

              <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Delivered</span>
                  <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <MailCheck className="size-4" />
                  </span>
                </div>
                <span className="text-2xl font-semibold tracking-tight tabular-nums">
                  {loadingSes ? '…' : displayMetrics.metrics.delivery.toLocaleString()}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center rounded-md bg-success/10 px-1.5 py-0.5 text-xs font-medium tabular-nums text-success">
                    {displayMetrics.rates.deliveryRate}%
                  </span>
                  <span className="text-xs text-muted-foreground">Delivery rate</span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Opened</span>
                  <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <MailOpen className="size-4" />
                  </span>
                </div>
                <span className="text-2xl font-semibold tracking-tight tabular-nums">
                  {loadingSes ? '…' : displayMetrics.metrics.open.toLocaleString()}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium tabular-nums text-foreground">
                    {displayMetrics.rates.openRate}%
                  </span>
                  <span className="text-xs text-muted-foreground">Open rate</span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Clicked</span>
                  <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <MousePointerClick className="size-4" />
                  </span>
                </div>
                <span className="text-2xl font-semibold tracking-tight tabular-nums">
                  {loadingSes ? '…' : displayMetrics.metrics.click.toLocaleString()}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium tabular-nums text-foreground">
                    {displayMetrics.rates.clickRate}%
                  </span>
                  <span className="text-xs text-muted-foreground">Click rate (CTR)</span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Bounced</span>
                  <span className={`flex size-8 items-center justify-center rounded-lg ${displayMetrics.metrics.bounce > 0 ? 'bg-warning/10 text-warning' : 'bg-muted text-muted-foreground'}`}>
                    <AlertTriangle className="size-4" />
                  </span>
                </div>
                <span className="text-2xl font-semibold tracking-tight tabular-nums">
                  {loadingSes ? '…' : displayMetrics.metrics.bounce.toLocaleString()}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums ${displayMetrics.rates.bounceRate > 0 ? 'bg-warning/10 text-warning' : 'bg-muted text-muted-foreground'}`}>
                    {displayMetrics.rates.bounceRate}%
                  </span>
                  <span className="text-xs text-muted-foreground">Bounce rate</span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Complaints</span>
                  <span className={`flex size-8 items-center justify-center rounded-lg ${displayMetrics.metrics.complaint > 0 ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'}`}>
                    <ShieldAlert className="size-4" />
                  </span>
                </div>
                <span className="text-2xl font-semibold tracking-tight tabular-nums">
                  {displayMetrics.metrics.complaint.toLocaleString()}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums ${displayMetrics.rates.complaintRate > 0 ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'}`}>
                    {displayMetrics.rates.complaintRate}%
                  </span>
                  <span className="text-xs text-muted-foreground">Spam rate</span>
                </div>
              </div>
            </div>
            )}
          </section>

          {/* Filtered View Banner (when viewing a single campaign) */}
          {!isOverall && (
            <div className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
              <div className="flex items-center gap-2">
                <Filter className="size-4 text-primary" />
                <span>
                  Currently viewing isolated CloudWatch metrics for campaign: <strong>{campaign}</strong>
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCampaign('all')}
                className="text-xs"
              >
                Show All Campaigns <ArrowRight className="size-3 ml-1" />
              </Button>
            </div>
          )}

          {/* AWS SES CloudWatch Trend & Bar Charts */}
          {loadingSes ? (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <PanelChartSkeleton
                title="CloudWatch telemetry trend"
                description={`${selectedTfLabel} · AWS SES CloudWatch`}
              />
              <PanelChartSkeleton
                title={isOverall ? 'CloudWatch campaign comparison' : `CloudWatch funnel: ${campaign}`}
                description={`${selectedTfLabel} · AWS SES CloudWatch`}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <Panel
                title="CloudWatch telemetry trend"
                description={`${isOverall ? 'All CloudWatch campaigns' : `Campaign: ${campaign}`} · ${selectedTfLabel} (${timeframe === '24h' ? 'hourly' : 'daily'})`}
                actions={
                  <NativeSelect
                    size="sm"
                    label="Filter CloudWatch trend metric"
                    value={sesTrendMetric}
                    onChange={setSesTrendMetric}
                    options={SES_TREND_METRIC_OPTIONS}
                  />
                }
              >
                <TrendChart
                  data={sesTimeseries}
                  x="label"
                  kind="area"
                  series={sesTrendSeries}
                />
              </Panel>

              {hasSesBreakdownActivity && sesBarView !== 'Event Funnel' ? (
                <Panel
                  title="CloudWatch campaign comparison"
                  description={`${selectedTfLabel} · ${sesBarView === 'Campaign Counts' ? 'SES event counts by campaign tag' : 'Deliverability & engagement rates (%)'}`}
                  actions={
                    <NativeSelect
                      size="sm"
                      label="Filter CloudWatch bar view"
                      value={sesBarView}
                      onChange={setSesBarView}
                      options={SES_BAR_VIEW_OPTIONS}
                    />
                  }
                >
                  <BarsChart
                    data={sesBreakdownBarData}
                    x="name"
                    series={sesBreakdownBarSeries}
                  />
                </Panel>
              ) : (
                <Panel
                  title={isOverall ? 'CloudWatch SES event funnel' : `CloudWatch funnel: ${campaign}`}
                  description={`${selectedTfLabel} · ${sesFunnelUnit === 'Rates (%)' ? 'CloudWatch delivery, engagement & bounce rates (%)' : 'Total SES events recorded in CloudWatch'}`}
                  actions={
                    <div className="flex flex-wrap items-center gap-1.5">
                      {hasSesBreakdownActivity && (
                        <NativeSelect
                          size="sm"
                          label="Filter CloudWatch bar view"
                          value={sesBarView}
                          onChange={setSesBarView}
                          options={SES_BAR_VIEW_OPTIONS}
                        />
                      )}
                      <NativeSelect
                        size="sm"
                        label="Filter CloudWatch funnel unit"
                        value={sesFunnelUnit}
                        onChange={setSesFunnelUnit}
                        options={SES_FUNNEL_UNIT_OPTIONS}
                      />
                    </div>
                  }
                >
                  <BarsChart
                    data={sesFunnelBarData}
                    x="metric"
                    series={[
                      {
                        key: 'value',
                        label: sesFunnelUnit === 'Rates (%)' ? 'Rate (%)' : 'CloudWatch Events',
                        color: C.primary,
                      },
                    ]}
                  />
                </Panel>
              )}
            </div>
          )}

          {/* Per-Campaign SES CloudWatch Breakdown Table */}
          {isOverall && (
            <section aria-labelledby="breakdown-heading">
              <Panel
                title="Per-Campaign SES CloudWatch Breakdown"
                description={`Aggregated across individual campaign tags over ${selectedTfLabel}.`}
                actions={
                  <span className="text-xs text-muted-foreground">
                    {displayBreakdown.length} active tag(s)
                  </span>
                }
                bodyClassName="p-0"
              >
                {loadingSes ? (
                  <TableSkeleton columns={10} rows={4} />
                ) : displayBreakdown.length === 0 ? (
                  <EmptyState
                    icon={Layers}
                    title="No Campaign Breakdown Available"
                    description="CloudWatch has not recorded datapoints for individual campaign tags in this timeframe yet."
                  />
                ) : (
                  <TableWrap>
                    <table className="w-full">
                      <thead className="border-b border-border bg-muted/60">
                        <tr>
                          <th scope="col" className={th}>Campaign Tag</th>
                          <th scope="col" className={thRight}>Sent</th>
                          <th scope="col" className={thRight}>Delivered</th>
                          <th scope="col" className={thRight}>Opened</th>
                          <th scope="col" className={thRight}>Clicked</th>
                          <th scope="col" className={thRight}>Bounced</th>
                          <th scope="col" className={thRight}>Delivery %</th>
                          <th scope="col" className={thRight}>Open %</th>
                          <th scope="col" className={thRight}>Click %</th>
                          <th scope="col" className={thRight}>Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {displayBreakdown.map((row) => (
                          <tr key={row.campaign} className="hover:bg-muted/40 transition-colors">
                            <td className={`${td} font-medium`}>
                              <div className="flex items-center gap-2">
                                <span className="inline-block size-2 rounded-full bg-primary" />
                                <span>{row.campaign}</span>
                              </div>
                            </td>
                            <td className={tdRight}>{row.sent.toLocaleString()}</td>
                            <td className={tdRight}>{row.delivered.toLocaleString()}</td>
                            <td className={tdRight}>{row.opened.toLocaleString()}</td>
                            <td className={tdRight}>{row.clicked.toLocaleString()}</td>
                            <td className={tdRight}>{row.bounced.toLocaleString()}</td>
                            <td className={tdRight}>
                              <span className="text-success font-medium">{row.deliveryRate ?? 0}%</span>
                            </td>
                            <td className={tdRight}>
                              <span className="font-semibold text-foreground">{row.openRate}%</span>
                            </td>
                            <td className={tdRight}>{row.clickRate ?? 0}%</td>
                            <td className={tdRight}>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 text-xs gap-1"
                                onClick={() => {
                                  setCampaign(row.campaign)
                                  toast.info(`Filtered down to campaign "${row.campaign}"`)
                                }}
                              >
                                <Filter className="size-3" />
                                Filter
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                )}
              </Panel>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
