'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  KeyRound,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toast } from 'sonner'
import { KpiCard, PageHeader, Panel } from '@/components/app/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  api,
  type AdminAIOverview,
  type AdminAISettings,
  type AdminAIUsageLog,
  type AdminAIUsagePoint,
  type AdminAIUserUsage,
} from '@/lib/api'
import { cn } from '@/lib/utils'

type Granularity = 'daily' | 'weekly' | 'monthly'

function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

export default function AdminAIManagementPage() {
  const [overview, setOverview] = useState<AdminAIOverview | null>(null)
  const [series, setSeries] = useState<AdminAIUsagePoint[]>([])
  const [granularity, setGranularity] = useState<Granularity>('daily')
  const [userRows, setUserRows] = useState<AdminAIUserUsage[]>([])
  const [userQuery, setUserQuery] = useState('')
  const [logs, setLogs] = useState<AdminAIUsageLog[]>([])
  const [logTab, setLogTab] = useState<'all' | 'errors'>('all')
  const [logQuery, setLogQuery] = useState('')
  const [settings, setSettings] = useState<AdminAISettings | null>(null)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [reindexing, setReindexing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Editable settings form state
  const [aiEnabled, setAiEnabled] = useState(true)
  const [provider, setProvider] = useState('gemini')
  const [modelName, setModelName] = useState('gemini-2.5-flash')
  const [embeddingModel, setEmbeddingModel] = useState('gemini-embedding-001')
  const [temperature, setTemperature] = useState('0.3')
  const [maxOutputTokens, setMaxOutputTokens] = useState('1500')
  const [rateLimitPerMinute, setRateLimitPerMinute] = useState('15')
  const [dailyTokenLimit, setDailyTokenLimit] = useState('100000')
  const [creditResetPeriod, setCreditResetPeriod] = useState<'monthly' | 'daily' | 'total'>('monthly')

  // Per-user token limit modal state
  const [editingUser, setEditingUser] = useState<AdminAIUserUsage | null>(null)
  const [limitInput, setLimitInput] = useState('')
  const [savingLimit, setSavingLimit] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [ov, sr, us, lg, st] = await Promise.all([
        api.admin.ai.overview(30),
        api.admin.ai.usageSeries(granularity),
        api.admin.ai.users({ q: userQuery || undefined, days: 30, page: 1, pageSize: 25 }),
        api.admin.ai.logs({
          q: logQuery || undefined,
          errorsOnly: logTab === 'errors',
          page: 1,
          pageSize: 30,
        }),
        api.admin.ai.settings(),
      ])
      setOverview(ov)
      setSeries(sr)
      setUserRows(us.data)
      setLogs(lg.data)
      setSettings(st)

      setAiEnabled(st.aiEnabled)
      setProvider(st.provider)
      setModelName(st.modelName)
      setEmbeddingModel(st.embeddingModel)
      setTemperature(String(st.temperature))
      setMaxOutputTokens(String(st.maxOutputTokens))
      setRateLimitPerMinute(String(st.rateLimitPerMinute))
      setDailyTokenLimit(String(st.defaultDailyTokenLimit))
      setCreditResetPeriod(st.creditResetPeriod || 'monthly')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load AI management data')
    } finally {
      setLoading(false)
    }
  }, [granularity, logQuery, logTab, userQuery])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const updated = await api.admin.ai.updateSettings({
        aiEnabled,
        provider,
        modelName: modelName.trim(),
        embeddingModel: embeddingModel.trim(),
        temperature: Number(temperature),
        maxOutputTokens: Number(maxOutputTokens),
        rateLimitPerMinute: Number(rateLimitPerMinute),
        defaultDailyTokenLimit: Number(dailyTokenLimit),
        creditResetPeriod,
      })
      setSettings(updated)
      toast.success('AI settings saved')
      void loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save AI settings')
    } finally {
      setSaving(false)
    }
  }

  const handleReindex = async (force = false) => {
    setReindexing(true)
    try {
      const res = await api.admin.ai.reindexKnowledge(force)
      toast.success(
        `Knowledge base synced: ${res.documentsUpdated}/${res.documentsScanned} docs updated (${res.chunksCreated} chunks)`,
      )
      void loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to re-index knowledge base')
    } finally {
      setReindexing(false)
    }
  }

  const openLimitModal = (user: AdminAIUserUsage) => {
    setEditingUser(user)
    setLimitInput(user.tokenLimit === null ? '' : String(user.tokenLimit))
  }

  const handleSaveUserLimit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingUser?.userId) return
    const trimmed = limitInput.trim()
    let parsed: number | null = null
    if (trimmed !== '') {
      const n = Number(trimmed)
      if (!Number.isInteger(n) || n < 0) {
        toast.error('Enter a whole number (0 for unlimited) or leave blank for platform default.')
        return
      }
      parsed = n
    }
    setSavingLimit(true)
    try {
      await api.admin.ai.updateUserLimit(editingUser.userId, parsed)
      toast.success(
        parsed === null
          ? `Reset ${editingUser.userEmail} to platform default token limit`
          : parsed === 0
            ? `Set ${editingUser.userEmail} to unlimited platform tokens`
            : `Updated token limit for ${editingUser.userEmail} to ${parsed.toLocaleString()}`,
      )
      setEditingUser(null)
      void loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update user token limit')
    } finally {
      setSavingLimit(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Management"
        description="Monitor token consumption, user usage, request logs, knowledge base, and provider settings."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadAll()}
            disabled={loading}
            className="gap-1.5"
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            Refresh
          </Button>
        }
      />

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* KPI Row */}
      {loading && !overview ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : overview ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Platform Tokens (30d)"
            value={overview.totalTokens.toLocaleString()}
            detail={`In: ${overview.totalInputTokens.toLocaleString()} · Out: ${overview.totalOutputTokens.toLocaleString()} · Platform key only`}
            icon={Sparkles}
          />
          <KpiCard
            label="Platform AI Requests"
            value={overview.totalRequests.toLocaleString()}
            detail={`${overview.successRate}% success · ${overview.avgLatencyMs}ms avg · ${overview.failedRequests} failed`}
            icon={Activity}
          />
          <KpiCard
            label="Knowledge Base"
            value={`${overview.kbDocuments} docs`}
            detail={`${overview.kbChunks.toLocaleString()} indexed chunks in PostgreSQL`}
            icon={Database}
          />
          <KpiCard
            label="Active Model"
            value={overview.activeModel}
            detail={`${overview.activeProvider.toUpperCase()} · ${overview.apiKeyConfigured ? 'API Key Ready' : 'API Key Missing'} · ${overview.aiEnabled ? 'Enabled' : 'Disabled'}`}
            icon={Cpu}
          />
        </div>
      ) : null}

      {/* Usage Charts (Daily / Weekly / Monthly) */}
      <Panel
        title="Platform AI Token & Request Trends"
        description="Input vs. output tokens and requests using the platform API key (excludes user BYOK keys)."
        actions={
          <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
            {(['daily', 'weekly', 'monthly'] as Granularity[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={cn(
                  'cursor-pointer rounded-md px-2.5 py-1 font-medium capitalize transition-colors',
                  granularity === g
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {g}
              </button>
            ))}
          </div>
        }
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Input vs. Output Tokens</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="inputTokens"
                    name="Input Tokens"
                    stackId="1"
                    stroke="var(--chart-1)"
                    fill="var(--chart-1)"
                    fillOpacity={0.28}
                  />
                  <Area
                    type="monotone"
                    dataKey="outputTokens"
                    name="Output Tokens"
                    stackId="1"
                    stroke="var(--chart-2)"
                    fill="var(--chart-2)"
                    fillOpacity={0.28}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">API Requests & Failures</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="requests" name="Total Requests" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="failedRequests" name="Failed Requests" fill="var(--destructive)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </Panel>

      {/* Tabs: Logs | User-wise Usage | Settings & Knowledge Base */}
      <Tabs defaultValue="logs" className="space-y-5">
        <TabsList className="grid w-full grid-cols-1 gap-1.5 rounded-xl border border-border bg-muted/60 p-1.5 group-data-horizontal/tabs:h-auto sm:grid-cols-3">
          <TabsTrigger
            value="logs"
            className="h-11 cursor-pointer gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-all data-active:bg-primary data-active:text-primary-foreground data-active:shadow-sm dark:data-active:border-primary dark:data-active:bg-primary dark:data-active:text-primary-foreground"
          >
            <Activity className="size-4" />
            <span>Request &amp; Error Logs</span>
          </TabsTrigger>
          <TabsTrigger
            value="users"
            className="h-11 cursor-pointer gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-all data-active:bg-primary data-active:text-primary-foreground data-active:shadow-sm dark:data-active:border-primary dark:data-active:bg-primary dark:data-active:text-primary-foreground"
          >
            <Users className="size-4" />
            <span>User-wise Usage</span>
          </TabsTrigger>
          <TabsTrigger
            value="settings"
            className="h-11 cursor-pointer gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-all data-active:bg-primary data-active:text-primary-foreground data-active:shadow-sm dark:data-active:border-primary dark:data-active:bg-primary dark:data-active:text-primary-foreground"
          >
            <Cpu className="size-4" />
            <span>Model Settings &amp; Knowledge Base</span>
          </TabsTrigger>
        </TabsList>

        {/* Request & Error Logs */}
        <TabsContent value="logs">
          <Panel
            title="Recent AI Request Logs"
            description="Inspect provider calls, token usage, latency, tool calls, and failure details."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setLogTab('all')}
                    className={cn(
                      'cursor-pointer rounded-md px-2.5 py-1 font-medium',
                      logTab === 'all'
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    All Requests
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogTab('errors')}
                    className={cn(
                      'cursor-pointer rounded-md px-2.5 py-1 font-medium',
                      logTab === 'errors'
                        ? 'bg-destructive text-white'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Failed Only
                  </button>
                </div>
                <div className="relative w-56">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={logQuery}
                    onChange={(e) => setLogQuery(e.target.value)}
                    placeholder="Filter user, model, error…"
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>User / Workspace</TableHead>
                    <TableHead>Provider / Model</TableHead>
                    <TableHead className="text-right">Tokens (In / Out)</TableHead>
                    <TableHead className="text-right">Latency</TableHead>
                    <TableHead>Status &amp; Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                        No AI request logs match your current filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    logs.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatDateTime(row.createdAt)}
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-medium">{row.userEmail}</div>
                          <div className="text-[11px] text-muted-foreground">{row.workspaceName}</div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium">{row.modelName}</span>
                            <Badge
                              variant="outline"
                              className={cn(
                                'px-1.5 py-0 text-[10px]',
                                row.keySource === 'byok'
                                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : 'border-border bg-muted/50 text-muted-foreground',
                              )}
                            >
                              {row.keySource === 'byok' ? 'BYOK' : 'Platform'}
                            </Badge>
                          </div>
                          <div className="text-[11px] uppercase text-muted-foreground">
                            {row.provider} · {row.feature}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          <div>{row.totalTokens.toLocaleString()}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {row.inputTokens.toLocaleString()} / {row.outputTokens.toLocaleString()}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">{row.latencyMs}ms</TableCell>
                        <TableCell className="max-w-xs">
                          <div className="flex items-center gap-1.5">
                            {row.status === 'success' ? (
                              <Badge variant="outline" className="border-success/40 bg-success/10 text-success">
                                <CheckCircle2 className="mr-1 size-3" />
                                Success
                              </Badge>
                            ) : (
                              <Badge variant="destructive" className="gap-1">
                                <XCircle className="size-3" />
                                {row.status}
                              </Badge>
                            )}
                            {row.toolCalls.length > 0 && (
                              <span className="truncate text-[10px] text-muted-foreground">
                                {row.toolCalls.length} tool{row.toolCalls.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          {row.errorMessage && (
                            <p className="mt-1 truncate text-[11px] text-destructive" title={row.errorMessage}>
                              {row.errorCode ? `[${row.errorCode}] ` : ''}
                              {row.errorMessage}
                            </p>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Panel>
        </TabsContent>

        {/* User-Wise Usage */}
        <TabsContent value="users">
          <Panel
            title="User-Wise AI Usage & Token Limits"
            description="Monitor per-user platform credits, BYOK usage, active key mode, and customize token limits."
            actions={
              <div className="relative w-60">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  placeholder="Search user or workspace…"
                  className="h-8 pl-8 text-xs"
                />
              </div>
            }
          >
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Workspace</TableHead>
                    <TableHead>Key Mode</TableHead>
                    <TableHead className="text-right">Platform Credits</TableHead>
                    <TableHead className="text-right">BYOK Tokens</TableHead>
                    <TableHead className="text-right">Platform Reqs</TableHead>
                    <TableHead>Last Active</TableHead>
                    <TableHead className="text-right">Limit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {userRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                        No users found matching your filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    userRows.map((u) => {
                      const exhausted =
                        u.effectiveTokenLimit > 0 && u.platformTokensUsed >= u.effectiveTokenLimit
                      return (
                        <TableRow key={`${u.workspaceId}-${u.userId ?? 'anon'}`}>
                          <TableCell>
                            <div className="text-xs font-medium">{u.userName}</div>
                            <div className="text-[11px] text-muted-foreground">{u.userEmail}</div>
                          </TableCell>
                          <TableCell className="text-xs">{u.workspaceName}</TableCell>
                          <TableCell>
                            <div className="flex flex-col items-start gap-0.5">
                              {u.keySource === 'byok' ? (
                                <Badge
                                  variant="outline"
                                  className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-300"
                                >
                                  <KeyRound className="size-3" />
                                  Own Key
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="border-border bg-muted/40 text-[11px] text-muted-foreground"
                                >
                                  Platform
                                </Badge>
                              )}
                              {u.hasOwnKey && u.keySource === 'platform' && (
                                <span className="text-[10px] text-muted-foreground">Own key saved</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            <div className={cn('font-medium', exhausted && 'text-amber-600 dark:text-amber-400')}>
                              {u.platformTokensUsed.toLocaleString()} /{' '}
                              {u.effectiveTokenLimit === 0
                                ? '∞'
                                : u.effectiveTokenLimit.toLocaleString()}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {u.tokenLimit !== null ? 'Custom limit' : 'Platform default'}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-muted-foreground">
                            {u.byokTokensUsed.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {u.totalRequests.toLocaleString()}
                            {u.failedRequests > 0 && (
                              <span className="ml-1 text-destructive">({u.failedRequests} err)</span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {formatDateTime(u.lastUsedAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            {u.userId && (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => openLimitModal(u)}
                                className="gap-1"
                              >
                                <SlidersHorizontal className="size-3" />
                                Set Limit
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </Panel>
        </TabsContent>

        {/* Settings & Knowledge Base */}
        <TabsContent value="settings">
          <div className="grid gap-6 lg:grid-cols-3">
            <Panel
              className="lg:col-span-2"
              title="AI Model & Guardrail Configuration"
              description="Configure active provider, model, and workspace limits. AI_API_KEY is read strictly from server environment variables."
            >
              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium">Enable AI Platform Assistant</p>
                    <p className="text-xs text-muted-foreground">
                      Master switch to enable or pause AI responses across all workspaces.
                    </p>
                  </div>
                  <Switch checked={aiEnabled} onCheckedChange={setAiEnabled} />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ai-provider">Provider</Label>
                    <select
                      id="ai-provider"
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      {(settings?.supportedProviders ?? ['gemini', 'openai', 'anthropic']).map((p) => (
                        <option key={p} value={p}>
                          {p.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ai-model">Model Name</Label>
                    <Input
                      id="ai-model"
                      value={modelName}
                      onChange={(e) => setModelName(e.target.value)}
                      placeholder="gemini-2.5-flash"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ai-embed">Embedding Model</Label>
                    <Input
                      id="ai-embed"
                      value={embeddingModel}
                      onChange={(e) => setEmbeddingModel(e.target.value)}
                      placeholder="gemini-embedding-001"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ai-temp">Temperature (0.0 – 2.0)</Label>
                    <Input
                      id="ai-temp"
                      type="number"
                      step="0.1"
                      min="0"
                      max="2"
                      value={temperature}
                      onChange={(e) => setTemperature(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ai-max-tokens">Max Output Tokens</Label>
                    <Input
                      id="ai-max-tokens"
                      type="number"
                      min="100"
                      max="8192"
                      value={maxOutputTokens}
                      onChange={(e) => setMaxOutputTokens(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ai-rpm">Rate Limit (req / min / user)</Label>
                    <Input
                      id="ai-rpm"
                      type="number"
                      min="0"
                      max="1000"
                      value={rateLimitPerMinute}
                      onChange={(e) => setRateLimitPerMinute(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ai-daily-cap">Default Platform Token Limit per User (0 = unlimited)</Label>
                    <Input
                      id="ai-daily-cap"
                      type="number"
                      min="0"
                      max="50000000"
                      value={dailyTokenLimit}
                      onChange={(e) => setDailyTokenLimit(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ai-credit-period">Platform Credit Reset Window</Label>
                    <select
                      id="ai-credit-period"
                      value={creditResetPeriod}
                      onChange={(e) =>
                        setCreditResetPeriod(e.target.value as 'monthly' | 'daily' | 'total')
                      }
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      <option value="monthly">Monthly (resets 1st of each month UTC)</option>
                      <option value="daily">Daily (resets daily at UTC midnight)</option>
                      <option value="total">One-Time Starter Credits (lifetime pool)</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-2 text-xs">
                    {settings?.apiKeyConfigured ? (
                      <Badge variant="outline" className="border-success/40 bg-success/10 text-success">
                        <CheckCircle2 className="mr-1 size-3" />
                        AI_API_KEY configured in server environment
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning">
                        <AlertTriangle className="mr-1 size-3" />
                        AI_API_KEY not set in backend .env
                      </Badge>
                    )}
                  </div>

                  <Button type="submit" size="sm" disabled={saving} className="gap-1.5">
                    <Save className="size-3.5" />
                    {saving ? 'Saving…' : 'Save Settings'}
                  </Button>
                </div>
              </form>
            </Panel>

            <Panel
              title="PostgreSQL Knowledge Base"
              description="Platform documentation indexed in PostgreSQL for RAG retrieval."
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-border bg-muted/30 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <BookOpen className="size-3.5 text-brand-pine" />
                      Documents
                    </div>
                    <p className="mt-1 text-xl font-semibold">
                      {(settings?.kbDocuments ?? 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Database className="size-3.5 text-primary" />
                      Chunks
                    </div>
                    <p className="mt-1 text-xl font-semibold">
                      {(settings?.kbChunks ?? 0).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>
                    Vector embeddings:{' '}
                    <span className="font-medium text-foreground">
                      {(settings?.kbEmbeddedChunks ?? 0).toLocaleString()} /{' '}
                      {(settings?.kbChunks ?? 0).toLocaleString()}
                    </span>
                  </p>
                  <p>
                    Last indexed:{' '}
                    <span className="font-medium text-foreground">
                      {formatDateTime(settings?.kbLastIndexedAt ?? null)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={reindexing}
                    onClick={() => void handleReindex(false)}
                    className="w-full gap-1.5"
                  >
                    <RefreshCw className={cn('size-3.5', reindexing && 'animate-spin')} />
                    {reindexing ? 'Indexing…' : 'Sync Changed Docs'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={reindexing}
                    onClick={() => void handleReindex(true)}
                    className="w-full text-xs text-muted-foreground"
                  >
                    Force Full Re-index
                  </Button>
                </div>
              </div>
            </Panel>
          </div>
        </TabsContent>
      </Tabs>

      {/* Edit Per-User Token Limit Dialog */}
      <Dialog open={Boolean(editingUser)} onOpenChange={(open) => !open && setEditingUser(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set User AI Token Limit</DialogTitle>
            <DialogDescription>
              Customize the platform credit allowance for{' '}
              <span className="font-medium text-foreground">{editingUser?.userEmail}</span>. Users who
              bring their own API key bypass platform token limits.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveUserLimit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="user-token-limit">Platform Token Limit</Label>
              <Input
                id="user-token-limit"
                type="number"
                min="0"
                max="50000000"
                placeholder={`Leave blank for platform default (${settings?.defaultDailyTokenLimit.toLocaleString() ?? '100,000'})`}
                value={limitInput}
                onChange={(e) => setLimitInput(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Leave empty to inherit the platform default, or enter <span className="font-mono">0</span>{' '}
                for unlimited platform credits.
              </p>
            </div>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingUser(null)}
                disabled={savingLimit}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingLimit}>
                {savingLimit ? 'Saving…' : 'Save Limit'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
