'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Gauge, KeyRound, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader, NativeSelect } from '@/components/app/shared'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type UserAISettings, type WorkspaceAIMemory, type WorkspaceSesQuota, type WorkspaceSettings } from '@/lib/api'
import { loadUser, saveSession } from '@/lib/session'
import { cn } from '@/lib/utils'

const sections = [
  'Workspace Profile',
  'Brand Settings',
  'Email Sending Defaults',
  'AWS Settings',
  'AI Settings',
] as const
type Section = (typeof sections)[number]

const timezones = ['UTC', 'Asia/Kolkata', 'America/New_York', 'America/Los_Angeles', 'Europe/London']
const fonts = ['Inter', 'Georgia', 'Helvetica', 'Arial']
const awsRegions = [
  { value: 'us-east-1', label: 'US East (N. Virginia) — us-east-1' },
  { value: 'us-east-2', label: 'US East (Ohio) — us-east-2' },
  { value: 'us-west-1', label: 'US West (N. California) — us-west-1' },
  { value: 'us-west-2', label: 'US West (Oregon) — us-west-2' },
  { value: 'ap-south-1', label: 'Asia Pacific (Mumbai) — ap-south-1' },
  { value: 'ap-northeast-1', label: 'Asia Pacific (Tokyo) — ap-northeast-1' },
  { value: 'ap-northeast-2', label: 'Asia Pacific (Seoul) — ap-northeast-2' },
  { value: 'ap-southeast-1', label: 'Asia Pacific (Singapore) — ap-southeast-1' },
  { value: 'ap-southeast-2', label: 'Asia Pacific (Sydney) — ap-southeast-2' },
  { value: 'ca-central-1', label: 'Canada (Central) — ca-central-1' },
  { value: 'eu-central-1', label: 'Europe (Frankfurt) — eu-central-1' },
  { value: 'eu-west-1', label: 'Europe (Ireland) — eu-west-1' },
  { value: 'eu-west-2', label: 'Europe (London) — eu-west-2' },
  { value: 'eu-west-3', label: 'Europe (Paris) — eu-west-3' },
  { value: 'eu-north-1', label: 'Europe (Stockholm) — eu-north-1' },
  { value: 'sa-east-1', label: 'South America (São Paulo) — sa-east-1' },
]

function Field({
  id,
  label,
  subtitle,
  help,
  children,
}: {
  id: string
  label: string
  subtitle?: string
  help?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col">
      <Label htmlFor={id} className="mb-2 text-sm font-medium text-foreground">
        {label}
        {subtitle && <span className="ml-1.5 font-normal text-muted-foreground">{subtitle}</span>}
      </Label>
      {children}
      {help && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{help}</p>}
    </div>
  )
}

function rememberName(name: string) {
  const user = loadUser()
  const accessToken = localStorage.getItem('zozo.accessToken')
  const refreshToken = localStorage.getItem('zozo.refreshToken')
  if (!user || !accessToken || !refreshToken) return
  saveSession({
    accessToken,
    refreshToken,
    tokenType: 'bearer',
    expiresIn: 0,
    user: { ...user, workspaceName: name },
  })
}

export default function SettingsPage() {
  const [section, setSection] = useState<Section>('Workspace Profile')
  const [workspace, setWorkspace] = useState<WorkspaceSettings | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [awsAccessKey, setAwsAccessKey] = useState('')
  const [awsSecretKey, setAwsSecretKey] = useState('')
  const [replacingAccessKey, setReplacingAccessKey] = useState(false)
  const [replacingSecretKey, setReplacingSecretKey] = useState(false)
  const [sesQuota, setSesQuota] = useState<WorkspaceSesQuota | null>(null)
  const [quotaLoading, setQuotaLoading] = useState(false)

  // AI Settings (Per-User Credits & BYOK)
  const [aiSettings, setAiSettings] = useState<UserAISettings | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiSaving, setAiSaving] = useState(false)
  const [aiTesting, setAiTesting] = useState(false)
  const [aiTestResult, setAiTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [aiKeySource, setAiKeySource] = useState<'platform' | 'byok'>('platform')
  const [aiProvider, setAiProvider] = useState('gemini')
  const [aiModelName, setAiModelName] = useState('')
  const [aiApiKey, setAiApiKey] = useState('')
  const [replacingAiKey, setReplacingAiKey] = useState(false)

  // AI Brand & Design Memory
  const [aiMemories, setAiMemories] = useState<WorkspaceAIMemory[]>([])
  const [memType, setMemType] = useState<'brand_rule' | 'audience_profile'>('brand_rule')
  const [memTitle, setMemTitle] = useState('')
  const [memContent, setMemContent] = useState('')
  const [memSaving, setMemSaving] = useState(false)

  const loadAiMemories = useCallback(async () => {
    try {
      const rows = await api.ai.memories()
      setAiMemories(rows)
    } catch {
      setAiMemories([])
    }
  }, [])

  const handleAddMemory = async () => {
    if (!memTitle.trim() || !memContent.trim()) {
      toast.error('Please enter both a short title and rule description.')
      return
    }
    setMemSaving(true)
    try {
      const created = await api.ai.createMemory({
        memoryType: memType,
        title: memTitle.trim(),
        content: memContent.trim(),
      })
      setAiMemories((prev) => [created, ...prev])
      setMemTitle('')
      setMemContent('')
      toast.success('Brand memory rule saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save memory rule')
    } finally {
      setMemSaving(false)
    }
  }

  const handleDeleteMemory = async (id: string) => {
    try {
      await api.ai.deleteMemory(id)
      setAiMemories((prev) => prev.filter((m) => m.id !== id))
      toast.success('Memory removed')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete memory')
    }
  }

  const loadAiSettings = useCallback(async () => {
    setAiLoading(true)
    try {
      const data = await api.ai.settings()
      setAiSettings(data)
      setAiKeySource(data.keySource)
      const provider = data.customProvider || data.platformProvider || 'gemini'
      setAiProvider(provider)
      setAiModelName(
        data.customModelName ||
        data.defaultModelsByProvider?.[provider] ||
        data.platformModelName ||
        '',
      )
      setAiApiKey('')
      setReplacingAiKey(false)
    } catch {
      setAiSettings(null)
    } finally {
      setAiLoading(false)
    }
  }, [])

  const loadSesQuota = useCallback(async () => {
    setQuotaLoading(true)
    try {
      const data = await api.workspace.sesQuota()
      setSesQuota(data)
    } catch {
      setSesQuota(null)
    } finally {
      setQuotaLoading(false)
    }
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const param = (params.get('section') || params.get('tab') || '').toLowerCase()
    if (param === 'aws') setSection('AWS Settings')
    else if (param === 'brand') setSection('Brand Settings')
    else if (param === 'sending') setSection('Email Sending Defaults')
    else if (param === 'profile') setSection('Workspace Profile')
    else if (param === 'ai') setSection('AI Settings')
  }, [])

  useEffect(() => {
    api.workspace
      .get()
      .then((ws) => {
        setWorkspace(ws)
        void loadSesQuota()
        void loadAiSettings()
        void loadAiMemories()
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load the workspace'))
  }, [loadSesQuota, loadAiSettings, loadAiMemories])

  const handleAiProviderChange = (nextProvider: string) => {
    setAiProvider(nextProvider)
    setAiTestResult(null)
    const defaultModel = aiSettings?.defaultModelsByProvider?.[nextProvider]
    if (defaultModel) {
      setAiModelName(defaultModel)
    }
  }

  const handleSaveAiSettings = async (clearKey = false) => {
    if (aiKeySource === 'byok' && !clearKey && !aiSettings?.hasOwnKey && !aiApiKey.trim()) {
      toast.error('Please enter your API key before switching to My Own API Key mode.')
      return
    }
    setAiSaving(true)
    setAiTestResult(null)
    try {
      const saved = await api.ai.updateSettings({
        keySource: clearKey ? 'platform' : aiKeySource,
        customProvider: aiProvider,
        customModelName: aiModelName.trim() || undefined,
        customApiKey: clearKey ? undefined : aiApiKey.trim() || undefined,
        clearApiKey: clearKey,
      })
      setAiSettings(saved)
      setAiKeySource(saved.keySource)
      setAiProvider(saved.customProvider || saved.platformProvider || 'gemini')
      setAiModelName(
        saved.customModelName ||
        saved.defaultModelsByProvider?.[saved.customProvider || saved.platformProvider || 'gemini'] ||
        saved.platformModelName ||
        '',
      )
      setAiApiKey('')
      setReplacingAiKey(false)
      window.dispatchEvent(new Event('zozo-ai-settings-updated'))
      toast.success(clearKey ? 'Personal API key removed. Switched to Platform Credits.' : 'AI settings saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save AI settings')
    } finally {
      setAiSaving(false)
    }
  }

  const handleTestAiKey = async () => {
    setAiTesting(true)
    setAiTestResult(null)
    try {
      const res = await api.ai.testKey({
        provider: aiProvider,
        modelName: aiModelName.trim() || undefined,
        apiKey: aiApiKey.trim() || undefined,
      })
      setAiTestResult({ ok: res.ok, message: res.message })
      if (res.ok) toast.success(res.message)
      else toast.error(res.message)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Key test failed'
      setAiTestResult({ ok: false, message: msg })
      toast.error(msg)
    } finally {
      setAiTesting(false)
    }
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!workspace) return
    setPending(true)
    try {
      if (section === 'AWS Settings') {
        // Also persist sender settings if edited on the AWS connection screen
        await api.workspace.update({
          fromName: workspace.fromName,
          fromEmail: workspace.fromEmail,
          replyTo: workspace.replyTo,
          trackOpens: workspace.trackOpens,
          trackClicks: workspace.trackClicks,
        })
        const saved = await api.workspace.updateAws({
          awsAccessKeyId: awsAccessKey.trim() || undefined,
          awsSecretAccessKey: awsSecretKey.trim() || undefined,
          awsRegion: workspace.awsRegion,
          awsEncryptionDisabled: workspace.awsEncryptionDisabled,
          awsS3MediaEnabled: workspace.awsS3MediaEnabled,
        })
        setWorkspace(saved)
        setAwsAccessKey('')
        setAwsSecretKey('')
        setReplacingAccessKey(false)
        setReplacingSecretKey(false)
        void loadSesQuota()
        if (saved.awsProvisioningWarnings && saved.awsProvisioningWarnings.length > 0) {
          toast.warning(
            saved.awsProvisioningWarnings.length === 1
              ? saved.awsProvisioningWarnings[0]
              : `AWS connection saved with ${saved.awsProvisioningWarnings.length} setup warnings. See details below.`,
            { duration: 8000 },
          )
        } else {
          toast.success('AWS connection & tracking infrastructure saved')
        }
      } else {
        const saved = await api.workspace.update({
          name: workspace.name,
          website: workspace.website,
          timezone: workspace.timezone,
          mailingAddress: workspace.mailingAddress,
          brandColor: workspace.brandColor,
          font: workspace.font,
          fromName: workspace.fromName,
          fromEmail: workspace.fromEmail,
          replyTo: workspace.replyTo,
          trackOpens: workspace.trackOpens,
          trackClicks: workspace.trackClicks,
        })
        setWorkspace(saved)
        rememberName(saved.name)
        toast.success('Workspace saved')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the workspace')
    } finally {
      setPending(false)
    }
  }

  const patch = (next: Partial<WorkspaceSettings>) =>
    setWorkspace((current) => (current ? { ...current, ...next } : current))

  const isAwsConfigured = Boolean(workspace?.hasAwsAccessKey && workspace?.hasAwsSecretKey)

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <PageHeader
        title="Workspace Settings"
        description="Manage your workspace profile, brand identity, sender defaults, and Amazon SES connection."
      />
      {error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
      {!workspace && !error && (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[240px_1fr]">
          <div className="space-y-2 rounded-xl border border-border bg-card p-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-10 w-full rounded-lg" />
            ))}
          </div>
          <div className="space-y-6 rounded-xl border border-border bg-card p-6">
            <Skeleton className="h-6 w-48" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
            <Skeleton className="h-10 w-36" />
          </div>
        </div>
      )}
      {workspace && (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[240px_1fr]">
          <nav
            aria-label="Settings sections"
            className="rounded-xl border border-border bg-card p-2 shadow-2xs"
          >
            <ul className="flex gap-1 overflow-x-auto lg:flex-col">
              {sections.map((item) => (
                <li key={item}>
                  <button
                    type="button"
                    aria-current={section === item ? 'page' : undefined}
                    onClick={() => setSection(item)}
                    className={cn(
                      'flex h-10 w-full items-center justify-between rounded-lg px-3.5 text-left text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                      section === item
                        ? 'bg-accent font-semibold text-accent-foreground'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    <span>{item}</span>
                    {item === 'AWS Settings' && (
                      <span
                        className={cn(
                          'ml-2 size-2 rounded-full',
                          isAwsConfigured ? 'bg-emerald-500' : 'bg-amber-500',
                        )}
                        title={isAwsConfigured ? 'AWS SES Connected' : 'AWS Keys Not Configured'}
                      />
                    )}
                    {item === 'AI Settings' && aiSettings && (
                      <span
                        className={cn(
                          'ml-2 size-2 rounded-full',
                          aiSettings.keySource === 'byok'
                            ? 'bg-emerald-500'
                            : aiSettings.creditsExhausted
                              ? 'bg-amber-500'
                              : 'bg-emerald-500',
                        )}
                        title={
                          aiSettings.keySource === 'byok'
                            ? 'Using your own API key'
                            : aiSettings.creditsExhausted
                              ? 'Platform AI credits exhausted'
                              : 'Platform AI credits active'
                        }
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <form className="flex flex-col gap-6" onSubmit={save}>
            {section === 'Workspace Profile' && (
              <div className="rounded-xl border border-border bg-card p-6 shadow-2xs">
                <div className="mb-6 border-b border-border pb-4">
                  <h2 className="text-base font-semibold text-foreground">Workspace Profile</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    General organization details used across campaigns and compliance footers.
                  </p>
                </div>
                <div className="grid max-w-2xl grid-cols-1 gap-6">
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <Field id="ws-name" label="Workspace Name">
                      <Input
                        id="ws-name"
                        value={workspace.name}
                        required
                        onChange={(e) => patch({ name: e.target.value })}
                      />
                    </Field>
                    <Field id="ws-tz" label="Time Zone">
                      <NativeSelect
                        label="Time zone"
                        value={workspace.timezone}
                        onChange={(value) => patch({ timezone: value })}
                        options={timezones}
                        className="w-full"
                      />
                    </Field>
                  </div>
                  <Field id="ws-url" label="Website URL" help="Used in email footers and link tracking.">
                    <Input
                      id="ws-url"
                      type="url"
                      placeholder="https://example.com"
                      value={workspace.website ?? ''}
                      onChange={(e) => patch({ website: e.target.value })}
                    />
                  </Field>
                  <Field
                    id="ws-addr"
                    label="Physical Mailing Address"
                    help="Required by anti-spam laws in every marketing email."
                  >
                    <Textarea
                      id="ws-addr"
                      rows={3}
                      value={workspace.mailingAddress}
                      onChange={(e) => patch({ mailingAddress: e.target.value })}
                    />
                  </Field>
                </div>
              </div>
            )}

            {section === 'Brand Settings' && (
              <div className="rounded-xl border border-border bg-card p-6 shadow-2xs">
                <div className="mb-6 border-b border-border pb-4">
                  <h2 className="text-base font-semibold text-foreground">Brand Settings</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Default colors, typography, and logo applied to new email templates.
                  </p>
                </div>
                <div className="grid max-w-2xl grid-cols-1 gap-6">
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <Field id="b-color" label="Primary Brand Color">
                      <div className="flex items-center gap-3">
                        <Input
                          id="b-color"
                          type="color"
                          value={workspace.brandColor}
                          className="w-16 cursor-pointer p-1"
                          onChange={(e) => patch({ brandColor: e.target.value })}
                        />
                        <Input
                          type="text"
                          value={workspace.brandColor}
                          onChange={(e) => patch({ brandColor: e.target.value })}
                          className="font-mono text-sm"
                          aria-label="Brand color hex"
                        />
                      </div>
                    </Field>
                    <Field id="b-font" label="Default Font">
                      <NativeSelect
                        label="Default font"
                        value={workspace.font}
                        onChange={(value) => patch({ font: value })}
                        options={fonts}
                        className="w-full"
                      />
                    </Field>
                  </div>
                  <Field
                    id="b-logo"
                    label="Workspace Logo"
                    help="PNG, JPEG, GIF, or WebP. The file is stored on the server."
                  >
                    {workspace.logoUrl && (
                      <div className="mb-3 inline-flex rounded-lg border border-border bg-muted/20 p-3">
                        <img
                          src={workspace.logoUrl}
                          alt="Workspace logo"
                          className="h-14 w-auto object-contain"
                        />
                      </div>
                    )}
                    <Input
                      id="b-logo"
                      type="file"
                      accept="image/png,image/jpeg,image/gif,image/webp"
                      onChange={async (e) => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        setPending(true)
                        try {
                          const saved = await api.workspace.uploadLogo(file)
                          setWorkspace(saved)
                          toast.success('Logo saved')
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : 'Could not upload the logo')
                        } finally {
                          setPending(false)
                        }
                      }}
                    />
                  </Field>

                  <div className="rounded-xl border border-border bg-muted/30 p-4">
                    <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      How Brand Settings Apply
                    </h3>
                    <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                      <li>• <strong>Primary Brand Color</strong> sets the default CTA button fill, promo highlights, and link accent in new emails and forms.</li>
                      <li>• <strong>Default Font</strong> sets the Global Style font family for new templates and campaigns.</li>
                      <li>• <strong>Workspace Logo</strong> automatically populates header logo blocks on new templates, and can be synced onto open drafts via <em>Global Style → Apply Brand Defaults</em> in the Email Builder.</li>
                    </ul>
                    <div
                      className="mt-4 overflow-hidden rounded-lg border border-border bg-background p-4 text-center"
                      style={{ fontFamily: workspace.font }}
                    >
                      {workspace.logoUrl ? (
                        <img
                          src={workspace.logoUrl}
                          alt="Brand preview logo"
                          className="mx-auto mb-3 h-8 w-auto object-contain"
                        />
                      ) : (
                        <p className="mb-2 text-sm font-bold" style={{ color: workspace.brandColor }}>
                          {workspace.name || 'ZozoMarket'}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Preview email body copy using <span className="font-medium text-foreground">{workspace.font.split(',')[0]}</span> and{' '}
                        <span className="underline" style={{ color: workspace.brandColor }}>accent links</span>.
                      </p>
                      <span
                        className="mt-3 inline-block rounded-md px-4 py-1.5 text-xs font-semibold text-white"
                        style={{ backgroundColor: workspace.brandColor }}
                      >
                        Sample CTA Button
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === 'Email Sending Defaults' && (
              <div className="rounded-xl border border-border bg-card p-6 shadow-2xs">
                <div className="mb-6 border-b border-border pb-4">
                  <h2 className="text-base font-semibold text-foreground">Email Sending Defaults</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Default sender identity and engagement tracking for all campaigns and automations.
                  </p>
                </div>
                <div className="grid max-w-2xl grid-cols-1 gap-6">
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <Field
                      id="from-email"
                      label="From Email"
                      help="Must belong to a verified Amazon SES identity before sending live mail."
                    >
                      <Input
                        id="from-email"
                        type="email"
                        placeholder="info@yourdomain.com"
                        value={workspace.fromEmail ?? ''}
                        onChange={(e) => patch({ fromEmail: e.target.value })}
                      />
                    </Field>
                    <Field
                      id="from-name"
                      label="From Name"
                      help="Displayed in your subscribers' inbox alongside the From Email."
                    >
                      <Input
                        id="from-name"
                        placeholder="ZozoMarket"
                        value={workspace.fromName}
                        onChange={(e) => patch({ fromName: e.target.value })}
                      />
                    </Field>
                  </div>
                  <Field
                    id="reply"
                    label="Reply-To Address"
                    help="Optional. Replies from subscribers will be routed to this email address."
                  >
                    <Input
                      id="reply"
                      type="email"
                      placeholder="support@yourdomain.com"
                      value={workspace.replyTo ?? ''}
                      onChange={(e) => patch({ replyTo: e.target.value })}
                    />
                  </Field>
                  <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-foreground">Track email opens</p>
                        <p className="text-xs text-muted-foreground">
                          Embeds an invisible tracking pixel to measure open rates.
                        </p>
                      </div>
                      <Switch
                        checked={workspace.trackOpens}
                        onCheckedChange={(on) => patch({ trackOpens: on })}
                        aria-label="Track opens"
                      />
                    </div>
                    <div className="border-t border-border/60 pt-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-foreground">Track link clicks</p>
                        <p className="text-xs text-muted-foreground">
                          Rewrites links in outbound emails to record subscriber clicks.
                        </p>
                      </div>
                      <Switch
                        checked={workspace.trackClicks}
                        onCheckedChange={(on) => patch({ trackClicks: on })}
                        aria-label="Track link clicks"
                      />
                    </div>
                  </div>

                  {/* Compact AWS SES Daily Sending Limit readout */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Gauge className="size-4" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">AWS SES Daily Sending Limit</p>
                        {quotaLoading && !sesQuota ? (
                          <p className="text-xs text-muted-foreground">Checking Amazon SES quota…</p>
                        ) : sesQuota?.available ? (
                          <p className="text-xs text-muted-foreground">
                            <span className="font-semibold text-foreground tabular-nums">
                              {sesQuota.max24HourSend.toLocaleString()}
                            </span>{' '}
                            emails / 24h ·{' '}
                            <span className="tabular-nums">{sesQuota.remaining24Hours.toLocaleString()}</span> remaining ·{' '}
                            <span className="tabular-nums">{sesQuota.maxSendRate}</span>/sec
                          </p>
                        ) : !isAwsConfigured ? (
                          <p className="text-xs text-muted-foreground">
                            Configure your AWS SES credentials to view your live daily sending limit.
                          </p>
                        ) : (
                          <p className="text-xs text-amber-600 dark:text-amber-400">
                            {sesQuota?.error || 'Unable to retrieve AWS SES quota right now.'}
                          </p>
                        )}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSection('AWS Settings')}
                    >
                      {isAwsConfigured ? 'View AWS Quota' : 'Configure AWS'}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {section === 'AWS Settings' && (
              <div className="flex flex-col gap-6">
                {/* Top Header Bar matching reference image */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-6 py-4 shadow-2xs">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Connection Provider</p>
                    <h2 className="text-lg font-semibold text-foreground">Edit AWS SES Connection</h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium',
                        isAwsConfigured
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                      )}
                    >
                      <span
                        className={cn(
                          'size-1.5 rounded-full',
                          isAwsConfigured ? 'bg-emerald-500' : 'bg-amber-500',
                        )}
                      />
                      {isAwsConfigured ? 'Connected' : 'Setup Required'}
                    </span>
                    <div className="flex h-10 items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-bold tracking-tight text-foreground shadow-2xs">
                      <span>aws</span>
                      <span className="ml-0.5 text-amber-500">•</span>
                    </div>
                  </div>
                </div>

                {/* Live AWS SES Daily Sending Quota Card */}
                <div className="rounded-xl border border-border bg-card p-6 shadow-2xs">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
                    <div className="flex items-center gap-2.5">
                      <Gauge className="size-4 text-primary" />
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">AWS SES Daily Sending Limit</h3>
                        <p className="text-xs text-muted-foreground">
                          Live 24-hour sending quota fetched directly from your configured Amazon SES account.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {sesQuota?.available && sesQuota.productionAccessEnabled !== null && (
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
                            sesQuota.productionAccessEnabled
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                          )}
                        >
                          {sesQuota.productionAccessEnabled ? 'Production Access' : 'SES Sandbox'}
                        </span>
                      )}
                      {isAwsConfigured && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={quotaLoading}
                          onClick={() => void loadSesQuota()}
                          className="gap-1.5"
                        >
                          <RefreshCw className={cn('size-3.5', quotaLoading && 'animate-spin')} />
                          Refresh
                        </Button>
                      )}
                    </div>
                  </div>

                  {!isAwsConfigured ? (
                    <p className="text-sm text-muted-foreground">
                      Save your AWS Access Key ID and Secret Access Key below to automatically load your Amazon SES daily email limit.
                    </p>
                  ) : quotaLoading && !sesQuota ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-16 rounded-lg" />
                      ))}
                    </div>
                  ) : sesQuota?.available ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                        <div className="rounded-lg border border-border bg-muted/20 p-3">
                          <p className="text-xs text-muted-foreground">Daily Limit (24h)</p>
                          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                            {sesQuota.max24HourSend.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/20 p-3">
                          <p className="text-xs text-muted-foreground">Sent (Last 24h)</p>
                          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                            {sesQuota.sentLast24Hours.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/20 p-3">
                          <p className="text-xs text-muted-foreground">Remaining (24h)</p>
                          <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {sesQuota.remaining24Hours.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/20 p-3">
                          <p className="text-xs text-muted-foreground">Max Send Rate</p>
                          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                            {sesQuota.maxSendRate} <span className="text-xs font-normal text-muted-foreground">/ sec</span>
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>24-hour quota usage ({sesQuota.region})</span>
                          <span className="tabular-nums font-medium text-foreground">
                            {sesQuota.max24HourSend > 0
                              ? `${Math.min(100, Math.round((sesQuota.sentLast24Hours / sesQuota.max24HourSend) * 1000) / 10)}%`
                              : '0%'}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{
                              width: `${sesQuota.max24HourSend > 0
                                ? Math.min(100, (sesQuota.sentLast24Hours / sesQuota.max24HourSend) * 100)
                                : 0
                                }%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
                      {sesQuota?.error || 'Could not retrieve your AWS SES daily sending quota. Click Refresh to try again.'}
                    </div>
                  )}
                </div>

                {/* Card 1: Sender Settings (like reference screenshot) */}
                <div className="rounded-xl border border-border bg-card p-6 shadow-2xs">
                  <div className="mb-5 border-b border-border pb-3.5">
                    <h3 className="text-sm font-semibold text-foreground">Sender Settings</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Used as the verified sender identity for campaigns and automations sent via Amazon SES.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    <Field
                      id="aws-from-email"
                      label="From Email"
                      help="Must be a verified identity in your Amazon SES account."
                    >
                      <Input
                        id="aws-from-email"
                        type="email"
                        placeholder="info@zozothemes.com"
                        value={workspace.fromEmail ?? ''}
                        onChange={(e) => patch({ fromEmail: e.target.value })}
                      />
                    </Field>
                    <Field
                      id="aws-from-name"
                      label="From Name"
                      help="Sender name shown to recipients in their inbox."
                    >
                      <Input
                        id="aws-from-name"
                        type="text"
                        placeholder="zozo_user"
                        value={workspace.fromName}
                        onChange={(e) => patch({ fromName: e.target.value })}
                      />
                    </Field>
                  </div>
                </div>

                {/* Card 2: Amazon SES API Settings (matching reference screenshot) */}
                <div className="rounded-xl border border-border bg-card p-6 shadow-2xs">
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Amazon SES API Settings</h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Credentials are stored securely in the database and automatically configure SES, CloudWatch, and SQS.
                      </p>
                    </div>
                    <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                      <span className="rounded-md bg-foreground px-3 py-1 font-medium text-background shadow-2xs">
                        Store in Database
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-6">
                    <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
                      <Field
                        id="aws-access-key"
                        label="Access Key"
                        help={
                          workspace.hasAwsAccessKey && !replacingAccessKey
                            ? 'Saved and hidden. This credential is never sent back to your browser - press Replace to enter a new one.'
                            : 'IAM user Access Key ID (e.g. AKIA...).'
                        }
                      >
                        {workspace.hasAwsAccessKey && !replacingAccessKey ? (
                          <div className="flex items-center gap-2.5">
                            <Input
                              id="aws-access-key"
                              type="password"
                              className="flex-1 bg-muted/40 font-mono tracking-widest"
                              value="••••••••••••••••••••"
                              disabled
                              readOnly
                              aria-label="Saved AWS Access Key"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              className="shrink-0 px-4"
                              onClick={() => {
                                setReplacingAccessKey(true)
                                setAwsAccessKey('')
                              }}
                            >
                              Replace
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2.5">
                            <Input
                              id="aws-access-key"
                              type="text"
                              className="flex-1 font-mono"
                              placeholder="Enter AWS Access Key ID"
                              value={awsAccessKey}
                              onChange={(e) => setAwsAccessKey(e.target.value)}
                              autoComplete="off"
                            />
                            {workspace.hasAwsAccessKey && (
                              <Button
                                type="button"
                                variant="outline"
                                className="shrink-0 px-3.5"
                                onClick={() => {
                                  setReplacingAccessKey(false)
                                  setAwsAccessKey('')
                                }}
                              >
                                Cancel
                              </Button>
                            )}
                          </div>
                        )}
                      </Field>

                      <Field
                        id="aws-secret-key"
                        label="Secret Key"
                        help={
                          workspace.hasAwsSecretKey && !replacingSecretKey
                            ? 'Saved and hidden. This credential is never sent back to your browser - press Replace to enter a new one.'
                            : 'IAM user Secret Access Key.'
                        }
                      >
                        {workspace.hasAwsSecretKey && !replacingSecretKey ? (
                          <div className="flex items-center gap-2.5">
                            <Input
                              id="aws-secret-key"
                              type="password"
                              className="flex-1 bg-muted/40 font-mono tracking-widest"
                              value="••••••••••••••••••••"
                              disabled
                              readOnly
                              aria-label="Saved AWS Secret Key"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              className="shrink-0 px-4"
                              onClick={() => {
                                setReplacingSecretKey(true)
                                setAwsSecretKey('')
                              }}
                            >
                              Replace
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2.5">
                            <Input
                              id="aws-secret-key"
                              type="password"
                              className="flex-1 font-mono"
                              placeholder="Enter AWS Secret Access Key"
                              value={awsSecretKey}
                              onChange={(e) => setAwsSecretKey(e.target.value)}
                              autoComplete="new-password"
                            />
                            {workspace.hasAwsSecretKey && (
                              <Button
                                type="button"
                                variant="outline"
                                className="shrink-0 px-3.5"
                                onClick={() => {
                                  setReplacingSecretKey(false)
                                  setAwsSecretKey('')
                                }}
                              >
                                Cancel
                              </Button>
                            )}
                          </div>
                        )}
                      </Field>
                    </div>

                    <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-4">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-foreground">
                            Store Media &amp; Email Images in Amazon S3
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Automatically creates and configures an S3 media bucket when you save connection settings.
                          </p>
                        </div>
                        <Switch
                          checked={workspace.awsS3MediaEnabled}
                          onCheckedChange={(on) => patch({ awsS3MediaEnabled: on })}
                          aria-label="Store Media and Email Images in Amazon S3"
                        />
                      </div>

                      <div className="border-t border-border/60 pt-3">
                        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground select-none">
                          <input
                            type="checkbox"
                            className="size-4 rounded border-input accent-primary"
                            checked={workspace.awsEncryptionDisabled}
                            onChange={(e) => patch({ awsEncryptionDisabled: e.target.checked })}
                          />
                          <span>Disable Encryption for Secret Key (Not Recommended)</span>
                        </label>
                      </div>
                    </div>

                    <Field
                      id="aws-region"
                      label="Region"
                      subtitle="(default: US East, N. Virginia / us-east-1)"
                      help="Select the AWS region where your SES identities are verified."
                    >
                      <select
                        id="aws-region"
                        aria-label="AWS Region"
                        value={workspace.awsRegion}
                        onChange={(e) => patch({ awsRegion: e.target.value })}
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {awsRegions.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </Field>

                    {/* Auto-configured infrastructure summary */}
                    <div className="rounded-lg border border-border/80 bg-muted/30 p-4">
                      <p className="mb-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        Auto-Configured AWS Pipeline
                      </p>
                      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-md border border-border/60 bg-background p-3">
                          <span className="text-muted-foreground">Configuration Set</span>
                          <p
                            className="mt-1 truncate font-mono font-medium text-foreground"
                            title={
                              workspace.sesConfigurationSet ||
                              (workspace.awsResourcePrefix
                                ? `${workspace.awsResourcePrefix}-tracking`
                                : 'zozomarket-tracking')
                            }
                          >
                            {workspace.sesConfigurationSet ||
                              (workspace.awsResourcePrefix
                                ? `${workspace.awsResourcePrefix}-tracking`
                                : 'zozomarket-tracking')}
                          </p>
                        </div>
                        <div className="rounded-md border border-border/60 bg-background p-3">
                          <span className="text-muted-foreground">CloudWatch Dimension</span>
                          <p
                            className="mt-1 truncate font-mono font-medium text-foreground"
                            title={`campaign = ${workspace.sesCloudwatchDimensionValue || 'zozomarket'}`}
                          >
                            campaign = {workspace.sesCloudwatchDimensionValue || 'zozomarket'}
                          </p>
                        </div>
                        <div className="rounded-md border border-border/60 bg-background p-3">
                          <span className="text-muted-foreground">SQS Event Queue</span>
                          <p
                            className="mt-1 truncate font-mono font-medium text-foreground"
                            title={
                              workspace.sqsQueueUrl ||
                              (workspace.awsResourcePrefix
                                ? `${workspace.awsResourcePrefix}-ses-events-queue (auto-created on save)`
                                : 'Auto-created on save')
                            }
                          >
                            {workspace.sqsQueueUrl
                              ? workspace.sqsQueueUrl.split('/').pop()
                              : workspace.awsResourcePrefix
                                ? `${workspace.awsResourcePrefix}-ses-events-queue`
                                : 'Auto-created on save'}
                          </p>
                        </div>
                        <div className="rounded-md border border-border/60 bg-background p-3">
                          <span className="text-muted-foreground">Email Images & Media</span>
                          <p
                            className="mt-1 truncate font-mono font-medium text-foreground"
                            title={
                              workspace.awsS3MediaEnabled
                                ? workspace.s3BucketName ||
                                'S3 bucket not verified/created (using Inline MIME fallback)'
                                : 'Local Storage + Inline MIME (CID)'
                            }
                          >
                            {workspace.awsS3MediaEnabled
                              ? workspace.s3BucketName || 'Not created (Inline MIME active)'
                              : 'Inline MIME (CID)'}
                          </p>
                        </div>
                      </div>
                      {workspace.awsProvisioningWarnings &&
                        workspace.awsProvisioningWarnings.length > 0 && (
                          <div className="mt-3 space-y-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                            <p className="font-semibold">
                              Missing AWS Resources / Permissions ({workspace.awsProvisioningWarnings.length}):
                            </p>
                            <ul className="list-disc space-y-1 pl-4">
                              {workspace.awsProvisioningWarnings.map((warn, idx) => (
                                <li key={idx} className="break-words">{warn}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === 'AI Settings' && (
              <div className="space-y-6">
                {/* Platform Credits Overview Card */}
                <div className="rounded-xl border border-border bg-card p-6 shadow-2xs">
                  <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-semibold text-foreground">Platform AI Credits</h2>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Track your included ZozoMarket AI token allowance or switch to your own API key anytime.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={aiLoading}
                      onClick={() => void loadAiSettings()}
                      className="gap-1.5"
                    >
                      <RefreshCw className={cn('size-3.5', aiLoading && 'animate-spin')} />
                      Refresh
                    </Button>
                  </div>

                  {aiLoading && !aiSettings ? (
                    <div className="space-y-3">
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-3 w-full rounded-full" />
                    </div>
                  ) : aiSettings ? (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-foreground">
                            {aiSettings.platformTokensUsed.toLocaleString()} /{' '}
                            {aiSettings.platformTokenLimit === 0
                              ? 'Unlimited'
                              : `${aiSettings.platformTokenLimit.toLocaleString()} tokens`}
                          </span>
                          <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            {aiSettings.creditResetPeriod === 'monthly'
                              ? 'Resets monthly (1st UTC)'
                              : aiSettings.creditResetPeriod === 'daily'
                                ? 'Resets daily (UTC)'
                                : 'One-time starter pool'}
                          </span>
                        </div>
                        <span
                          className={cn(
                            'text-xs font-medium',
                            aiSettings.creditsExhausted ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground',
                          )}
                        >
                          {aiSettings.platformTokenLimit === 0
                            ? 'Unlimited platform credits'
                            : aiSettings.creditsExhausted
                              ? '0 tokens remaining'
                              : `${(aiSettings.remainingPlatformTokens ?? 0).toLocaleString()} tokens remaining`}
                        </span>
                      </div>

                      {aiSettings.platformTokenLimit > 0 && (
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              aiSettings.creditsExhausted
                                ? 'bg-amber-500'
                                : aiSettings.platformTokensUsed / aiSettings.platformTokenLimit > 0.8
                                  ? 'bg-amber-500'
                                  : 'bg-primary',
                            )}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round((aiSettings.platformTokensUsed / aiSettings.platformTokenLimit) * 100),
                              )}%`,
                            }}
                          />
                        </div>
                      )}

                      {aiSettings.creditsExhausted && aiSettings.keySource === 'platform' && (
                        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                          <div>
                            <p className="font-semibold">Your platform AI credits have run out.</p>
                            <p className="mt-0.5">
                              Add your own Gemini, OpenAI, or Anthropic API key below and switch to{' '}
                              <span className="font-medium">My Own API Key</span> to continue using Zozo AI without interruption.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">Unable to load AI credit status.</p>
                  )}
                </div>

                {/* Active AI Key Source Mode Selector */}
                <div className="rounded-xl border border-border bg-card p-6 shadow-2xs">
                  <div className="mb-5 border-b border-border pb-4">
                    <h2 className="text-base font-semibold text-foreground">Current AI Usage Mode</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Choose whether Zozo AI runs on your included platform credits or your own personal API key.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setAiKeySource('platform')}
                      className={cn(
                        'flex cursor-pointer flex-col items-start rounded-xl border p-4 text-left transition-all',
                        aiKeySource === 'platform'
                          ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                          : 'border-border bg-background hover:border-primary/40',
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">Platform Credits</span>
                        {aiKeySource === 'platform' && (
                          <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        Uses ZozoMarket&apos;s managed AI up to your allocated token limit.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAiKeySource('byok')}
                      className={cn(
                        'flex cursor-pointer flex-col items-start rounded-xl border p-4 text-left transition-all',
                        aiKeySource === 'byok'
                          ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                          : 'border-border bg-background hover:border-primary/40',
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">Own API Key</span>
                        {aiKeySource === 'byok' && (
                          <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        Uses your own Gemini, OpenAI, or Anthropic API key. Usage does not count against platform credit limits.
                      </p>
                    </button>
                  </div>

                  {/* BYOK Credentials Form */}
                  <div className="mt-6 space-y-5 border-t border-border pt-6">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <KeyRound className="size-4 text-muted-foreground" />
                        <h3 className="text-sm font-semibold text-foreground">Personal API Key Configuration</h3>
                      </div>
                      {aiSettings?.hasOwnKey && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="size-3" />
                          Encrypted key saved
                        </span>
                      )}
                    </div>

                    <div className="grid max-w-2xl grid-cols-1 gap-5 sm:grid-cols-2">
                      <Field id="ai-provider" label="AI Provider">
                        <NativeSelect
                          label="AI provider"
                          value={aiProvider}
                          onChange={handleAiProviderChange}
                          options={(aiSettings?.supportedProviders ?? ['gemini', 'openai', 'anthropic']).map((p) => ({
                            value: p,
                            label:
                              p === 'gemini'
                                ? 'Google Gemini'
                                : p === 'openai'
                                  ? 'OpenAI'
                                  : p === 'anthropic'
                                    ? 'Anthropic Claude'
                                    : p,
                          }))}
                        />
                      </Field>

                      <Field
                        id="ai-model"
                        label="Model Name"
                        help="Leave the default or enter any supported model ID for your provider."
                      >
                        <Input
                          id="ai-model"
                          value={aiModelName}
                          placeholder={aiSettings?.defaultModelsByProvider?.[aiProvider] || 'gemini-2.5-flash'}
                          onChange={(e) => {
                            setAiModelName(e.target.value)
                            setAiTestResult(null)
                          }}
                        />
                      </Field>
                    </div>

                    <div className="max-w-2xl">
                      <Field
                        id="ai-api-key"
                        label="API Key"
                        help="The key is encrypted."
                      >
                        {aiSettings?.hasOwnKey && !replacingAiKey ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              id="ai-api-key"
                              type="password"
                              value="••••••••••••••••••••••••••••"
                              disabled
                              className="flex-1 font-mono"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setReplacingAiKey(true)}
                            >
                              Replace Key
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={aiSaving}
                              onClick={() => void handleSaveAiSettings(true)}
                              className="gap-1 text-destructive hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                              Remove
                            </Button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              id="ai-api-key"
                              type="password"
                              autoComplete="new-password"
                              placeholder={
                                aiProvider === 'gemini'
                                  ? 'AIza...'
                                  : aiProvider === 'openai'
                                    ? 'sk-...'
                                    : 'sk-ant-...'
                              }
                              value={aiApiKey}
                              onChange={(e) => {
                                setAiApiKey(e.target.value)
                                setAiTestResult(null)
                              }}
                              className="flex-1 font-mono"
                            />
                            {aiSettings?.hasOwnKey && replacingAiKey && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setReplacingAiKey(false)
                                  setAiApiKey('')
                                }}
                              >
                                Cancel
                              </Button>
                            )}
                          </div>
                        )}
                      </Field>
                    </div>

                    {aiTestResult && (
                      <div
                        className={cn(
                          'max-w-2xl rounded-lg border px-3.5 py-2.5 text-xs',
                          aiTestResult.ok
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-destructive/30 bg-destructive/10 text-destructive',
                        )}
                      >
                        {aiTestResult.message}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Button
                        type="button"
                        disabled={aiSaving}
                        onClick={() => void handleSaveAiSettings(false)}
                        className="px-6 font-medium"
                      >
                        {aiSaving ? 'Saving…' : 'Save AI Settings'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={aiTesting || (!aiApiKey.trim() && !aiSettings?.hasOwnKey)}
                        onClick={() => void handleTestAiKey()}
                      >
                        {aiTesting ? 'Testing…' : 'Test Connection'}
                      </Button>
                    </div>
                  </div>
                </div>

                {/* AI Brand & Design Memory Card */}
                <div className="rounded-xl border border-border bg-card p-6 shadow-2xs">
                  <div className="mb-5 border-b border-border pb-4">
                    <h2 className="text-base font-semibold text-foreground">AI Brand &amp; Design Memory</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Teach the AI Email Builder your brand voice, audience, and visual preferences. It also learns automatically when you Keep or Discard generated designs.
                    </p>
                  </div>

                  <div className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-3">
                    <Field id="mem-type" label="Memory Type">
                      <NativeSelect
                        label="Memory type"
                        value={memType}
                        onChange={(v) => setMemType(v as 'brand_rule' | 'audience_profile')}
                        options={[
                          { value: 'brand_rule', label: 'Brand & Design Rule' },
                          { value: 'audience_profile', label: 'Audience Profile' },
                        ]}
                      />
                    </Field>
                    <div className="sm:col-span-2">
                      <Field id="mem-title" label="Short Title">
                        <Input
                          id="mem-title"
                          value={memTitle}
                          onChange={(e) => setMemTitle(e.target.value)}
                          placeholder="e.g., Indie Bookstore Voice"
                        />
                      </Field>
                    </div>
                  </div>

                  <div className="mt-4 max-w-2xl space-y-3">
                    <Field id="mem-content" label="Instruction / Preference">
                      <Textarea
                        id="mem-content"
                        rows={2}
                        value={memContent}
                        onChange={(e) => setMemContent(e.target.value)}
                        placeholder="e.g., Prefer warm editorial serif layouts, highlight free shipping over $35, avoid excessive exclamation marks."
                      />
                    </Field>
                    <Button
                      type="button"
                      size="sm"
                      disabled={memSaving || !memTitle.trim() || !memContent.trim()}
                      onClick={() => void handleAddMemory()}
                    >
                      {memSaving ? 'Saving…' : 'Add Brand Memory'}
                    </Button>
                  </div>

                  <div className="mt-6 space-y-2 border-t border-border pt-4">
                    <p className="text-xs font-medium text-muted-foreground">
                      Active Memories ({aiMemories.length})
                    </p>
                    {aiMemories.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No memories saved yet. Add a rule above or click Keep on an AI-generated email design to train your workspace agent.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {aiMemories.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background p-3 text-xs"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-foreground">{m.title}</span>
                                <span
                                  className={cn(
                                    'rounded-full px-2 py-0.5 text-[10px] font-medium',
                                    m.memoryType === 'kept_design'
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : m.memoryType === 'discarded_design'
                                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                        : 'bg-primary/15 text-primary',
                                  )}
                                >
                                  {m.memoryType === 'kept_design'
                                    ? 'Learned (Kept)'
                                    : m.memoryType === 'discarded_design'
                                      ? 'Learned (Skipped)'
                                      : m.memoryType === 'audience_profile'
                                        ? 'Audience'
                                        : 'Brand Rule'}
                                </span>
                              </div>
                              <p className="text-muted-foreground">{m.content}</p>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Delete memory ${m.title}`}
                              onClick={() => void handleDeleteMemory(m.id)}
                              className="shrink-0 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {section !== 'AI Settings' && (
              <div className="flex items-center justify-start">
                <Button type="submit" className="px-6 font-medium" disabled={pending}>
                  {pending
                    ? 'Saving…'
                    : section === 'AWS Settings'
                      ? 'Save Connection Settings'
                      : 'Save Changes'}
                </Button>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  )
}
