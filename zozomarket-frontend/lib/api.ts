/**
 * REST client for the ZozoMarket FastAPI backend.
 * JSON is camelCase and wrapped as `{ success, data }`.
 * List endpoints return `{ success, data: [...], total, page, pageSize, pages }`.
 */

import { clearSession, getAccessToken, getRefreshToken, saveSession, type AuthSession, type SessionUser } from '@/lib/session'
import { invalidateCache } from '@/lib/query-cache'

export type CampaignStatus = 'Draft' | 'Scheduled' | 'Sending' | 'Sent' | 'Failed'
export type MailSource = 'all' | 'campaigns' | 'automations'

export type PendingAutomationApproval = {
  id: string
  automationId: string
  automationName: string
  triggerLabel: string
  contactId: string
  contactName: string
  contactEmail: string
  contactSource: string
  requestedAt: string
}
export type EmailCampaign = {
  id: string
  name: string
  audience: string
  type: 'Newsletter' | 'Promotional' | 'Automated' | 'Announcement'
  status: CampaignStatus
  date: string
  recipients: number
  delivery: number | null
  open: number | null
  click: number | null
  subject?: string
  fromName?: string | null
  fromEmail?: string | null
  audienceTags?: string[]
  segmentId?: string | null
}

export type Contact = {
  id: string
  name: string
  email: string
  tags: string[]
  source: string
  status: 'Subscribed' | 'Unsubscribed' | 'Pending'
  added: string
  attributes: Record<string, string>
}

export type Segment = {
  id: string
  name: string
  description: string
  tags: string[]
  matchType: 'any' | 'all'
  status: 'Subscribed' | 'Unsubscribed' | 'Pending' | null
  source: string | null
  contactCount: number
  createdAt: string
  updatedAt: string
}

export type CalendarEvent = {
  id: string
  kind?: 'campaign' | 'automation'
  campaignId?: string | null
  automationId?: string | null
  title: string
  date: string
  time: string
  type: 'Newsletter' | 'Promotional' | 'Automated' | 'Announcement'
  status: string
  recipients?: number
}

export type TemplateGlobalStyle = {
  outerBg: string
  contentBg: string
  contentWidth: number
  fontFamily: string
  fontSize?: number
  lineHeight?: number
  textColor: string
  headingColor?: string
  headingFont?: string
  linkColor: string
  linkUnderline?: boolean
  buttonBg?: string
  buttonColor?: string
  buttonRadius?: number
  contentPadding: number
  cardRadius: number
}

export type ColumnStyle = {
  bg?: string
  bgTransparent?: boolean
  padding?: number
  borderWidth?: number
  borderStyle?: 'solid' | 'dashed' | 'dotted'
  borderColor?: string
  borderRadius?: number
  verticalAlign?: 'top' | 'middle' | 'bottom'
}

export type SocialPlatform =
  | 'instagram'
  | 'facebook'
  | 'x'
  | 'linkedin'
  | 'youtube'
  | 'tiktok'
  | 'pinterest'
  | 'whatsapp'
  | 'telegram'
  | 'threads'
  | 'discord'
  | 'reddit'
  | 'github'
  | 'snapchat'
  | 'vimeo'
  | 'spotify'
  | 'medium'
  | 'rss'
  | 'website'
  | 'email'

export type SocialItem = {
  platform: SocialPlatform
  url: string
  label?: string
}

export type ProductMeta = {
  title: string
  description: string
  price: string
  compareAtPrice?: string
  badge?: string
  ctaLabel: string
  ctaUrl: string
  layout: 'horizontal' | 'vertical'
  borderColor?: string
  buttonColor?: string
  buttonTextColor?: string
}

export type BannerMeta = {
  eyebrow: string
  headline: string
  subtext: string
  couponCode?: string
  showCoupon: boolean
  ctaLabel: string
  ctaUrl: string
  accentColor: string
  ctaColor: string
}

export type EmailBlock = {
  id: string
  type: 'heading' | 'paragraph' | 'image' | 'button' | 'divider' | 'spacer' | 'columns' | 'social' | 'product' | 'banner' | 'footer' | 'logo'
  text: string
  align: 'left' | 'center' | 'right'
  size: number
  color: string
  bg: string
  padding: number
  paddingTop?: number
  paddingRight?: number
  paddingBottom?: number
  paddingLeft?: number
  bgTransparent?: boolean
  borderStyle?: 'solid' | 'dashed' | 'dotted'
  lineHeight?: number
  letterSpacing?: number
  headingLevel?: 'h1' | 'h2' | 'h3' | 'h4'
  dividerStyle?: 'solid' | 'dashed' | 'dotted'
  dividerThickness?: number
  dividerWidth?: number
  imageRadius?: number
  link?: string
  image?: string
  font?: string
  width?: number
  // Button enhancements
  actionType?: 'url' | 'email' | 'phone'
  mailtoEmail?: string
  mailtoSubject?: string
  mailtoBody?: string
  phoneNumber?: string
  target?: '_blank' | '_self'
  hoverBg?: string
  hoverColor?: string
  borderColor?: string
  borderWidth?: number
  borderRadius?: number
  paddingX?: number
  paddingY?: number
  fullWidth?: boolean
  fontWeight?: '400' | '500' | '600' | '700'
  // Multi-column nested blocks
  columnLayout?: '50-50' | '60-40' | '40-60' | '33-33-33' | '25-75' | '75-25'
  columnGap?: number
  stackOnMobile?: boolean
  columns?: EmailBlock[][]
  columnStyles?: ColumnStyle[]
  // Footer customization
  unsubscribeText?: string
  showUnsubscribe?: boolean
  // Social icons
  socialItems?: SocialItem[]
  socialTheme?: 'brand' | 'dark' | 'light' | 'white' | 'outline'
  socialShape?: 'circle' | 'rounded' | 'square' | 'plain'
  socialSize?: number
  socialGap?: number
  // Structured blocks
  productMeta?: ProductMeta
  bannerMeta?: BannerMeta
}

export type WorkspaceTag = {
  id: string
  name: string
  color: string
  description: string
  count: number
}

export type AuthConfig = {
  signupEnabled: boolean
  maintenanceMode: boolean
  announcement: string
  recaptchaEnabled: boolean
  recaptchaVersion?: 'v2' | 'v3'
  recaptchaSiteKey: string | null
  sessionIdleMinutes: number
}

export type CampaignDraft = EmailCampaign & {
  subject: string
  preheader: string
  fromName: string | null
  fromEmail: string | null
  replyTo: string | null
  templateId: string | null
  design: EmailBlock[]
  globalStyle?: Partial<TemplateGlobalStyle>
  html: string
  audienceTags: string[]
  segmentId?: string | null
}

export type Template = {
  id: string
  name: string
  category: string
  image: string
  subject?: string
  preheader?: string
  globalStyle?: Partial<TemplateGlobalStyle>
}

export type TemplateDetail = Template & {
  subject: string
  preheader: string
  design: EmailBlock[]
  globalStyle?: Partial<TemplateGlobalStyle>
  html: string
}

export type MediaAsset = {
  id: string
  name: string
  type: string
  size: string
  src: string
}

export type SesMetrics = {
  send: number
  delivery: number
  open: number
  click: number
  bounce: number
  complaint: number
  reject: number
}

export type SesRates = {
  deliveryRate: number
  openRate: number
  clickRate: number
  bounceRate: number
  complaintRate: number
}

export type SesCampaignBreakdown = {
  campaign: string
  sent: number
  delivered: number
  opened: number
  clicked: number
  bounced: number
  complaint: number
  deliveryRate: number
  openRate: number
  clickRate: number
  bounceRate: number
}

export type SesTimePoint = {
  label: string
  timestamp: string
  sent: number
  delivered: number
  opened: number
  clicked: number
  bounced: number
  complaint: number
}

export type SesAnalyticsResponse = {
  timeframeHours: number
  mode: 'single' | 'overall'
  campaign: string
  availableCampaigns: string[]
  metrics: SesMetrics
  rates: SesRates
  breakdown: SesCampaignBreakdown[]
  timeseries: SesTimePoint[]
}

export type EmailPerformancePoint = {
  week: string
  delivered: number
  opens: number
  clicks: number
}

export type AnalyticsCampaign = EmailCampaign & {
  kind?: 'campaign' | 'automation'
  sent?: number
  delivered?: number
  opens?: number
  clicks?: number
  bounces?: number
}

export type AnalyticsOverview = {
  start: string
  end: string
  sent: number
  delivered: number
  opens: number
  clicks: number
  bounces: number
  unsubscribes: number
  deliveryRate: number | null
  openRate: number | null
  clickRate: number | null
  clickToOpenRate: number | null
  bounceRate: number | null
  unsubscribeRate: number | null
  campaignSent?: number
  campaignDelivered?: number
  automationSent?: number
  automationDelivered?: number
}

export type Kpi = { value: string; trend: number; raw?: number; detail?: string | null }

export type DashboardKPIs = {
  emailsDelivered: Kpi
  deliveryRate: Kpi
  emailOpenRate: Kpi
  avgClickRate: Kpi
  bounced: Kpi
  complaints: Kpi
  totalSubscribers: Kpi
  scheduledCampaigns: Kpi
}

export type CampaignReportMessage = {
  id: string
  toEmail: string
  status: string
  sentAt: string | null
  deliveredAt: string | null
  openedAt: string | null
  clickedAt: string | null
  bouncedAt: string | null
  complainedAt: string | null
  openCount: number
  clickCount: number
  error: string | null
}

export type CampaignReport = {
  id: string
  name: string
  subject: string
  type: string
  status: string
  audience: string
  recipients: number
  scheduledAt: string | null
  startedAt: string | null
  sentAt: string | null
  createdAt: string
  sent: number
  delivered: number
  opened: number
  clicked: number
  bounced: number
  complaints: number
  unsubscribed: number
  deliveryRate: number
  openRate: number
  clickRate: number
  bounceRate: number
  complaintRate: number
  messagesTotal?: number
  messagesPage?: number
  messagesPageSize?: number
  messagesPages?: number
  messages: CampaignReportMessage[]
}

export type AutomationNodeReport = {
  nodeId: string
  label: string
  subject: string
  sent: number
  delivered: number
  opened: number
  clicked: number
  bounced: number
  complaints: number
  deliveryRate: number
  openRate: number
  clickRate: number
  bounceRate: number
}

export type AutomationReportMessage = {
  id: string
  nodeId: string | null
  nodeLabel: string
  toEmail: string
  status: string
  sentAt: string | null
  deliveredAt: string | null
  openedAt: string | null
  clickedAt: string | null
  bouncedAt: string | null
  complainedAt: string | null
  error: string | null
}

export type AutomationReport = {
  id: string
  name: string
  status: string
  enrolledCount: number
  completedCount: number
  selectedNodeId?: string | null
  sent: number
  delivered: number
  opened: number
  clicked: number
  bounced: number
  complaints: number
  deliveryRate: number
  openRate: number
  clickRate: number
  bounceRate: number
  nodeBreakdown: AutomationNodeReport[]
  messages: AutomationReportMessage[]
}

export type AutomationStatus = 'Draft' | 'Active' | 'Paused' | 'Archived'

export type FlowNode = {
  id: string
  kind: string
  label: string
  config: Record<string, unknown>
  position: { x: number; y: number }
}

export type FlowEdge = {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
}

export type Automation = {
  id: string
  name: string
  description: string
  trigger: string
  triggerType: string
  triggerConfig: Record<string, unknown>
  audience: string
  status: AutomationStatus
  updated: string
  nodes: FlowNode[]
  edges: FlowEdge[]
  enrolledCount: number
  completedCount: number
  emailsSent: number
  openRate?: number | null
  clickRate?: number | null
  createdAt: string
}

export type AutomationEnrollment = {
  id: string
  contactId: string
  contactName: string
  contactEmail: string
  status: string
  currentNodeId: string | null
  nextRunAt: string | null
  completedAt: string | null
  createdAt: string
}

export type AutomationStep = {
  id: string
  enrollmentId: string
  nodeId: string
  action: string
  result: string
  createdAt: string
}

export type NodeExecutionState = {
  isCurrent: boolean
  isCompleted: boolean
  isSkipped: boolean
  activeCount: number
  completedCount: number
  lastAction?: string | null
  lastResult?: string | null
  nextRunAt?: string | null
  conditionOutcome?: 'true' | 'false' | null
  /** How many subscribers went down the Yes (true) branch */
  trueCount: number
  /** How many subscribers went down the No (false) branch */
  falseCount: number
}

export type ExecutionFlow = {
  status: string
  nodeStates: Record<string, NodeExecutionState>
  activeCount: number
  completedCount: number
  enrolledCount: number
  latestMessage?: {
    id: string
    toEmail: string
    subject: string
    sentAt: string | null
    firstOpenedAt: string | null
    lastOpenedAt: string | null
    firstClickedAt: string | null
    botScanAt: string | null
    isBotSuspected: boolean
    isOpened: boolean
    openCount: number
  } | null
}

export type FormField = {
  name: string
  label: string
  type: 'text' | 'email' | 'tel' | 'number' | 'textarea' | 'checkbox' | 'select' | 'radio' | 'date'
  required: boolean
  placeholder?: string | null
  helpText?: string | null
  options?: string[] | null
}

export type FormDesign = {
  buttonText: string
  buttonColor: string
  textColor: string
  backgroundColor: string
  radius: 'none' | 'sm' | 'md' | 'lg'
  layout: 'stacked' | 'inline'
  showName: boolean
  nameRequired: boolean
  showConsent: boolean
  consentText: string
  popupDelaySeconds: number
  popupFrequency: 'once' | 'session' | 'always'
}

export const DEFAULT_FORM_DESIGN: FormDesign = {
  buttonText: 'Subscribe',
  buttonColor: '#0d5c4d',
  textColor: '#1f2937',
  backgroundColor: '#ffffff',
  radius: 'md',
  layout: 'stacked',
  showName: true,
  nameRequired: false,
  showConsent: true,
  consentText: 'I agree to receive marketing emails. Unsubscribe anytime.',
  popupDelaySeconds: 3,
  popupFrequency: 'once',
}

export type LeadForm = {
  id: string
  name: string
  slug: string
  kind: 'Signup Forms' | 'Landing Pages' | 'Embedded Forms' | 'Popup Forms'
  status: 'Live' | 'Draft' | 'Paused'
  title: string
  description: string
  successMessage: string
  redirectUrl?: string | null
  fields: FormField[]
  design: FormDesign
  allowedDomains: string[]
  tags: string[]
  doubleOptIn: boolean
  views: number
  subs: number
  conversionRate: number | null
  publicUrl: string
}

export type PublicForm = {
  slug: string
  kind: LeadForm['kind']
  title: string
  description: string
  fields: FormField[]
  design: FormDesign
  successMessage: string
  redirectUrl?: string | null
  doubleOptIn: boolean
}

export type FormSubmission = {
  id: string
  formId: string
  contactId: string | null
  email: string
  name: string
  data: Record<string, any>
  ipAddress?: string | null
  createdAt: string
}

export type WorkspaceSettings = {
  id: string
  name: string
  website: string | null
  timezone: string
  mailingAddress: string
  brandColor: string
  font: string
  logoUrl: string | null
  fromName: string
  fromEmail: string | null
  replyTo: string | null
  trackOpens: boolean
  trackClicks: boolean
  hasAwsAccessKey: boolean
  hasAwsSecretKey: boolean
  awsRegion: string
  awsEncryptionDisabled: boolean
  awsResourcePrefix?: string | null
  sesCloudwatchDimensionValue?: string
  sesConfigurationSet: string | null
  sqsQueueUrl: string | null
  s3BucketName?: string | null
  awsS3MediaEnabled: boolean
  awsProvisioningWarnings?: string[]
  ownerName: string
  ownerEmail: string
}

export type WorkspaceSesQuota = {
  configured: boolean
  available: boolean
  max24HourSend: number
  sentLast24Hours: number
  remaining24Hours: number
  maxSendRate: number
  productionAccessEnabled: boolean | null
  region: string
  error: string | null
}

const resolveApiBase = (): string => {
  const raw = process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || 'http://localhost:8000/api/v1'
  const trimmed = raw.trim().replace(/\/+$/, '')
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`
}

export const API_BASE = resolveApiBase()

/** Single-object response envelope: { success, data: T } */
type Envelope<T> = { success: boolean; data?: T; error?: string }

/** List response envelope: { success, data: T[], total, page, pageSize, pages } */
type ListEnvelope<T> = { success: boolean; data: T[]; total: number; page: number; pageSize: number; pages: number; error?: string }

export const PAGE_SIZE = 25
export const GRID_PAGE_SIZE = 12

export type PagedResult<T> = {
  data: T[]
  total: number
  page: number
  pageSize: number
  pages: number
}

function queryString(params: Record<string, string | number | boolean | undefined | null>) {
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    qs.set(key, String(value))
  }
  return qs.toString()
}

export async function refreshAccessToken() {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return false
  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  })
  const body = (await response.json().catch(() => null)) as Envelope<AuthSession> | null
  if (!response.ok || !body?.success || !body.data) return false
  saveSession(body.data)
  return true
}

const inflightGets = new Map<string, Promise<unknown>>()
let authConfigCache: { data: AuthConfig; expiresAt: number } | null = null
let authConfigInflight: Promise<AuthConfig> | null = null
const AUTH_CONFIG_TTL_MS = 15_000

function dedupeGet<T>(key: string, init: RequestInit | undefined, fn: () => Promise<T>): Promise<T> {
  const method = (init?.method ?? 'GET').toUpperCase()
  if (method !== 'GET' || init?.signal) return fn()
  const existing = inflightGets.get(key)
  if (existing) return existing as Promise<T>
  const promise = fn().finally(() => {
    if (inflightGets.get(key) === promise) inflightGets.delete(key)
  })
  inflightGets.set(key, promise)
  return promise
}

async function request<T>(path: string, init?: RequestInit, retry = true): Promise<T> {
  const token = getAccessToken()
  return dedupeGet(`req:${token ? token.slice(-12) : 'anon'}:${path}`, init, async () => {
    let response: Response
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
          ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...init?.headers,
        },
      })
    } catch {
      throw new Error('Unable to connect to the server. Please check your connection and try again.')
    }
    if (response.status === 401 && retry && !path.startsWith('/auth/')) {
      if (await refreshAccessToken()) return request(path, init, false)
      clearSession()
      if (typeof window !== 'undefined') {
        if (window.location.pathname.startsWith('/admin')) {
          if (!window.location.pathname.startsWith('/admin/login')) window.location.assign('/admin/login')
        } else if (!window.location.pathname.startsWith('/login')) {
          window.location.assign('/login')
        }
      }
    }
    const body = (await response.json().catch(() => null)) as Envelope<T> | null
    if (!response.ok || !body?.success) {
      throw new Error(body?.error || `Request failed (HTTP ${response.status}). Please try again.`)
    }
    return body.data as T
  })
}

/**
 * For list endpoints that return { success, data: T[], total, page, ... }.
 * Correctly extracts the inner `data` array from the ListResponse envelope.
 */
async function listRequest<T>(path: string, init?: RequestInit, retry = true): Promise<T[]> {
  const token = getAccessToken()
  return dedupeGet(`list:${token ? token.slice(-12) : 'anon'}:${path}`, init, async () => {
    let response: Response
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
          ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...init?.headers,
        },
      })
    } catch {
      throw new Error('Unable to connect to the server. Please check your connection and try again.')
    }
    if (response.status === 401 && retry && !path.startsWith('/auth/')) {
      if (await refreshAccessToken()) return listRequest(path, init, false)
      clearSession()
      if (typeof window !== 'undefined') {
        if (window.location.pathname.startsWith('/admin')) {
          if (!window.location.pathname.startsWith('/admin/login')) window.location.assign('/admin/login')
        } else if (!window.location.pathname.startsWith('/login')) {
          window.location.assign('/login')
        }
      }
    }
    const body = (await response.json().catch(() => null)) as ListEnvelope<T> | null
    if (!response.ok || !body?.success) {
      throw new Error(body?.error || 'Something went wrong. Please try again.')
    }
    return body.data ?? []
  })
}

async function listPage<T>(path: string, init?: RequestInit, retry = true): Promise<PagedResult<T>> {
  const token = getAccessToken()
  return dedupeGet(`page:${token ? token.slice(-12) : 'anon'}:${path}`, init, async () => {
    let response: Response
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
          ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...init?.headers,
        },
      })
    } catch {
      throw new Error('Unable to connect to the server. Please check your connection and try again.')
    }
    if (response.status === 401 && retry && !path.startsWith('/auth/')) {
      if (await refreshAccessToken()) return listPage(path, init, false)
      clearSession()
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
        window.location.assign('/login')
      }
    }
    const body = (await response.json().catch(() => null)) as ListEnvelope<T> | null
    if (!response.ok || !body?.success) {
      throw new Error(body?.error || 'Something went wrong. Please try again.')
    }
    return {
      data: body.data ?? [],
      total: body.total ?? 0,
      page: body.page ?? 1,
      pageSize: body.pageSize ?? 0,
      pages: body.pages ?? 0,
    }
  })
}

async function paginatedRequest<T>(
  path: string,
  init?: RequestInit,
  retry = true,
): Promise<{ data: T[]; total: number; page: number; pageSize: number; pages: number }> {
  const token = getAccessToken()
  return dedupeGet(`pag:${token ? token.slice(-12) : 'anon'}:${path}`, init, async () => {
    let response: Response
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
          ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...init?.headers,
        },
      })
    } catch {
      throw new Error('Unable to connect to the server. Please check your connection and try again.')
    }
    if (response.status === 401 && retry && !path.startsWith('/auth/')) {
      if (await refreshAccessToken()) return paginatedRequest(path, init, false)
      clearSession()
      if (typeof window !== 'undefined') {
        if (window.location.pathname.startsWith('/admin')) {
          if (!window.location.pathname.startsWith('/admin/login')) window.location.assign('/admin/login')
        } else if (!window.location.pathname.startsWith('/login')) {
          window.location.assign('/login')
        }
      }
    }
    const body = (await response.json().catch(() => null)) as ListEnvelope<T> | null
    if (!response.ok || !body?.success) {
      throw new Error(body?.error || 'Something went wrong. Please try again.')
    }
    return {
      data: body.data ?? [],
      total: body.total ?? 0,
      page: body.page ?? 1,
      pageSize: body.pageSize ?? 25,
      pages: body.pages ?? 1,
    }
  })
}

async function publicRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    })
  } catch {
    throw new Error('Unable to connect to the server. Please check your connection and try again.')
  }
  const body = (await response.json().catch(() => null)) as Envelope<T> | null
  if (!response.ok || !body?.success) {
    throw new Error(body?.error || `Request failed (HTTP ${response.status}). Please try again.`)
  }
  return body.data as T
}

const page = 'pageSize=200'

function asForm(row: LeadForm | null | undefined): LeadForm {
  if (!row || typeof row !== 'object' || !row.id) {
    throw new Error('Invalid form payload received from API.')
  }
  return {
    ...row,
    slug: row.slug ?? '',
    title: row.title ?? '',
    description: row.description ?? '',
    successMessage: row.successMessage ?? '',
    redirectUrl: row.redirectUrl ?? null,
    fields: row.fields ?? [],
    design: { ...DEFAULT_FORM_DESIGN, ...(row.design ?? {}) },
    allowedDomains: row.allowedDomains ?? [],
    tags: row.tags ?? [],
    doubleOptIn: row.doubleOptIn ?? false,
    publicUrl: row.publicUrl ?? '',
  }
}

/** Dynamic year calendar range (defaults to current year) within backend MAX_RANGE_DAYS. */
function calendarYearRange(targetYear?: number) {
  const year = targetYear ?? new Date().getFullYear()
  return `start=${year}-01-01&end=${year}-12-31`
}

export const api = {
  auth: {
    config: (force = false) => {
      const now = Date.now()
      if (!force && authConfigCache && now < authConfigCache.expiresAt) {
        return Promise.resolve(authConfigCache.data)
      }
      if (!force && authConfigInflight) return authConfigInflight
      const promise = publicRequest<AuthConfig>('/auth/config')
        .then((data) => {
          authConfigCache = { data, expiresAt: Date.now() + AUTH_CONFIG_TTL_MS }
          return data
        })
        .finally(() => {
          if (authConfigInflight === promise) authConfigInflight = null
        })
      authConfigInflight = promise
      return promise
    },
    signup: (data: {
      name: string
      email: string
      password: string
      workspaceName: string
      website?: string
      timezone: string
      mailingAddress: string
      fromName: string
      fromEmail: string
      replyTo?: string
      captchaToken?: string
    }) =>
      request<AuthSession>('/auth/signup', { method: 'POST', body: JSON.stringify(data) }),
    login: (data: { email: string; password: string; portal?: 'user' | 'admin'; captchaToken?: string }) =>
      request<AuthSession>('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
    me: () => request<SessionUser>('/auth/me'),
    updateProfile: (data: { name?: string; workspaceName?: string; currentPassword?: string; newPassword?: string }) =>
      request<SessionUser>('/auth/me', { method: 'PATCH', body: JSON.stringify(data) }),
    uploadAvatar: (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return request<SessionUser>('/auth/me/avatar', { method: 'POST', body: form })
    },
    removeAvatar: () => request<SessionUser>('/auth/me/avatar', { method: 'DELETE' }),
    deleteAccount: (password: string) =>
      request<unknown>('/auth/me', { method: 'DELETE', body: JSON.stringify({ password }) }).then(() => ({ success: true })),
  },

  workspace: {
    get: () => request<WorkspaceSettings>('/workspace'),
    update: (data: Partial<WorkspaceSettings>) =>
      request<WorkspaceSettings>('/workspace', { method: 'PATCH', body: JSON.stringify(data) }),
    updateAws: (data: {
      awsAccessKeyId?: string
      awsSecretAccessKey?: string
      awsRegion?: string
      awsEncryptionDisabled?: boolean
      awsS3MediaEnabled?: boolean
    }) =>
      request<WorkspaceSettings>('/workspace/aws', { method: 'PATCH', body: JSON.stringify(data) }),
    uploadLogo: (file: File) => {
      const body = new FormData()
      body.append('file', file)
      return request<WorkspaceSettings>('/workspace/logo', { method: 'POST', body })
    },
    sesQuota: () => request<WorkspaceSesQuota>('/workspace/ses-quota'),
  },

  dashboard: {
    getKPIs: (windowDays?: number, refresh = false, source: MailSource = 'all') => {
      const qs = new URLSearchParams()
      if (windowDays) qs.set('windowDays', String(windowDays))
      if (source && source !== 'all') qs.set('source', source)
      if (refresh) qs.set('refresh', 'true')
      const q = qs.toString()
      return request<DashboardKPIs>(`/dashboard/kpis${q ? `?${q}` : ''}`)
    },
  },

  campaigns: {
    /** Returns all campaigns (up to 200). Uses listRequest to unwrap the ListResponse envelope. */
    list: () => listRequest<EmailCampaign>(`/campaigns?${page}`),
    listPage: (params?: {
      page?: number
      pageSize?: number
      q?: string
      status?: string
      type?: string
      from?: string
      to?: string
    }) =>
      listPage<EmailCampaign>(
        `/campaigns?${queryString({
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? PAGE_SIZE,
          q: params?.q,
          status: params?.status,
          type: params?.type,
          from: params?.from,
          to: params?.to,
        })}`,
      ),
    get: (id: string) => request<CampaignDraft>(`/campaigns/${id}`),
    report: (id: string, params?: { page?: number; pageSize?: number; status?: string; q?: string }) =>
      request<CampaignReport>(
        `/campaigns/${id}/report?${queryString({
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? PAGE_SIZE,
          status: params?.status,
          q: params?.q,
        })}`,
      ),
    create: (data: {
      name: string
      audience?: string
      audienceTags?: string[]
      segmentId?: string | null
      type?: EmailCampaign['type']
      subject?: string
      preheader?: string
      fromName?: string
      fromEmail?: string | null
      replyTo?: string | null
      templateId?: string
      design?: EmailBlock[]
      globalStyle?: Partial<TemplateGlobalStyle>
      html?: string
    }) => request<CampaignDraft>('/campaigns', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, updates: {
      name?: string
      audience?: string
      audienceTags?: string[]
      segmentId?: string | null
      type?: EmailCampaign['type']
      subject?: string
      preheader?: string
      fromName?: string
      fromEmail?: string | null
      replyTo?: string | null
      design?: EmailBlock[]
      globalStyle?: Partial<TemplateGlobalStyle>
      html?: string
    }) => request<CampaignDraft>(`/campaigns/${id}`, { method: 'PATCH', body: JSON.stringify(updates) }),
    estimate: (tags: string[], segmentId?: string | null) => {
      const qs = new URLSearchParams()
      tags.forEach((tag) => qs.append('tags', tag))
      if (segmentId) qs.set('segmentId', segmentId)
      const query = qs.toString()
      return request<{ recipients: number; audienceTags: string[]; segmentId?: string | null }>(
        `/campaigns/estimate${query ? `?${query}` : ''}`,
      )
    },
    delete: (id: string) =>
      request<unknown>(`/campaigns/${id}`, { method: 'DELETE' }).then(() => {
        invalidateCache(['dashboard:', 'analytics:'])
        return { success: true }
      }),
    duplicate: (id: string) =>
      request<EmailCampaign>(`/campaigns/${id}/duplicate`, { method: 'POST' }).then((res) => {
        invalidateCache(['dashboard:', 'analytics:'])
        return res
      }),
    test: (id: string, emails: string[]) =>
      request<{ affected: number }>(`/campaigns/${id}/test`, { method: 'POST', body: JSON.stringify({ emails }) }),
    schedule: (id: string, scheduledAt: string) =>
      request<CampaignDraft>(`/campaigns/${id}/schedule`, { method: 'POST', body: JSON.stringify({ scheduledAt }) }).then((res) => {
        invalidateCache(['dashboard:', 'analytics:'])
        return res
      }),
    unschedule: (id: string) =>
      request<EmailCampaign>(`/campaigns/${id}/unschedule`, { method: 'POST' }).then((res) => {
        invalidateCache(['dashboard:', 'analytics:'])
        return res
      }),
    send: (id: string) =>
      request<EmailCampaign>(`/campaigns/${id}/send`, { method: 'POST' }).then((res) => {
        invalidateCache(['dashboard:', 'analytics:'])
        return res
      }),
  },

  contacts: {
    /** Returns all contacts (up to 200). Uses listRequest to unwrap the ListResponse envelope. */
    list: () => listRequest<Contact>(`/contacts?${page}`).then((rows) => rows.map((row) => ({ ...row, tags: row.tags ?? [], attributes: row.attributes ?? {} }))),
    listPage: (params?: {
      page?: number
      pageSize?: number
      q?: string
      status?: string
      tag?: string
      source?: string
      attribute?: string
      attributeValue?: string
      sort?: string
    }) =>
      listPage<Contact>(
        `/contacts?${queryString({
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? PAGE_SIZE,
          q: params?.q,
          status: params?.status,
          tag: params?.tag,
          source: params?.source,
          attribute: params?.attribute,
          attributeValue: params?.attributeValue,
          sort: params?.sort,
        })}`,
      ).then((res) => ({
        ...res,
        data: res.data.map((row) => ({ ...row, tags: row.tags ?? [], attributes: row.attributes ?? {} })),
      })),
    tags: () => request<{ name: string; count: number }[]>('/contacts/tags').then((rows) => rows ?? []),
    stats: () => request<{ total: number; subscribed: number; unsubscribed: number; pending: number }>('/contacts/stats'),
    get: (id: string) => request<Contact>(`/contacts/${id}`),
    create: (data: Pick<Contact, 'name' | 'email' | 'tags' | 'source' | 'status'>) =>
      request<Contact>('/contacts', { method: 'POST', body: JSON.stringify(data) }).then((res) => {
        invalidateCache('dashboard:')
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('zozo-approvals'))
        return res
      }),
    update: (id: string, updates: Partial<Pick<Contact, 'name' | 'email' | 'tags' | 'source' | 'status'>>) =>
      request<Contact>(`/contacts/${id}`, { method: 'PATCH', body: JSON.stringify(updates) }).then((res) => {
        invalidateCache('dashboard:')
        return res
      }),
    delete: (id: string) =>
      request<unknown>(`/contacts/${id}`, { method: 'DELETE' }).then(() => {
        invalidateCache('dashboard:')
        return { success: true }
      }),
    bulkDelete: (ids: string[]) =>
      request<unknown>('/contacts/bulk-delete', { method: 'POST', body: JSON.stringify({ ids }) }).then(() => {
        invalidateCache('dashboard:')
        return { success: true }
      }),
    bulkAddTag: (ids: string[], tag: string) =>
      request<unknown>('/contacts/bulk-tag', { method: 'POST', body: JSON.stringify({ ids, tag }) }).then(() => ({ success: true })),
    importCsv: async (
      file: File,
      options?: {
        mapping?: Record<string, string>
        tags?: string[]
        updateExisting?: boolean
      },
    ) => {
      const body = new FormData()
      body.append('file', file)
      if (options?.tags?.length) {
        body.append('tags', options.tags.join(','))
      }
      if (options?.updateExisting !== undefined) {
        body.append('updateExisting', String(options.updateExisting))
      }
      if (options?.mapping) {
        body.append('mapping', JSON.stringify(options.mapping))
      }
      const res = await request<{
        created: number
        updated: number
        skipped: number
        errors?: Array<{ line: number; email: string; error: string }>
      }>('/contacts/import', { method: 'POST', body })
      invalidateCache('dashboard:')
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('zozo-approvals'))
      return res
    },
  },

  tags: {
    list: () => request<WorkspaceTag[]>('/tags').then((rows) => rows ?? []),
    create: (data: { name: string; color?: string; description?: string }) =>
      request<WorkspaceTag>('/tags', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: { name?: string; color?: string; description?: string }) =>
      request<WorkspaceTag>(`/tags/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<unknown>(`/tags/${id}`, { method: 'DELETE' }).then(() => ({ success: true })),
  },

  segments: {
    list: () =>
      request<Array<Record<string, unknown>>>('/segments').then((rows) =>
        (rows ?? []).map((r) => ({
          id: String(r.id),
          name: String(r.name),
          description: String(r.description || ''),
          tags: Array.isArray(r.tags) ? (r.tags as string[]) : [],
          matchType: (r.match_type || r.matchType || 'any') as 'any' | 'all',
          status: (r.status as 'Subscribed' | 'Unsubscribed' | 'Pending' | null) ?? null,
          source: (r.source as string | null) ?? null,
          contactCount: Number(r.contact_count ?? r.contactCount ?? 0),
          createdAt: String(r.created_at ?? r.createdAt ?? ''),
          updatedAt: String(r.updated_at ?? r.updatedAt ?? ''),
        }))
      ),
    get: (id: string) => request<Segment>(`/segments/${id}`),
    create: (data: {
      name: string
      description?: string
      tags?: string[]
      matchType?: 'any' | 'all'
      status?: string | null
      source?: string | null
    }) =>
      request<Segment>('/segments', {
        method: 'POST',
        body: JSON.stringify({
          name: data.name,
          description: data.description ?? '',
          tags: data.tags ?? [],
          match_type: data.matchType ?? 'any',
          status: data.status || null,
          source: data.source || null,
        }),
      }),
    update: (
      id: string,
      updates: {
        name?: string
        description?: string
        tags?: string[]
        matchType?: 'any' | 'all'
        status?: string | null
        source?: string | null
      }
    ) =>
      request<Segment>(`/segments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(updates.name !== undefined ? { name: updates.name } : {}),
          ...(updates.description !== undefined ? { description: updates.description } : {}),
          ...(updates.tags !== undefined ? { tags: updates.tags } : {}),
          ...(updates.matchType !== undefined ? { match_type: updates.matchType } : {}),
          ...(updates.status !== undefined ? { status: updates.status || null } : {}),
          ...(updates.source !== undefined ? { source: updates.source || null } : {}),
        }),
      }),
    delete: (id: string) => request<unknown>(`/segments/${id}`, { method: 'DELETE' }).then(() => ({ success: true })),
    preview: (data: { tags?: string[]; matchType?: 'any' | 'all'; status?: string | null; source?: string | null }) =>
      request<{ count: number }>('/segments/preview', {
        method: 'POST',
        body: JSON.stringify({
          tags: data.tags ?? [],
          match_type: data.matchType ?? 'any',
          status: data.status || null,
          source: data.source || null,
        }),
      }),
    contacts: (id: string) => listRequest<Contact>(`/segments/${id}/contacts?${page}`),
    contactsPage: (id: string, params?: { page?: number; pageSize?: number }) =>
      listPage<Contact>(
        `/segments/${id}/contacts?${queryString({
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? PAGE_SIZE,
        })}`,
      ),
  },

  calendar: {
    /** Uses the requested year (or current year by default) so multi-year navigation works cleanly. */
    list: (year?: number) => listRequest<CalendarEvent>(`/calendar?${calendarYearRange(year)}`),
  },

  analytics: {
    getOverview: (start?: string, end?: string, refresh = false, source: MailSource = 'all') => {
      const qs = new URLSearchParams()
      if (start) qs.set('start', start)
      if (end) qs.set('end', end)
      if (source && source !== 'all') qs.set('source', source)
      if (refresh) qs.set('refresh', 'true')
      const q = qs.toString()
      return request<AnalyticsOverview>(`/analytics/overview${q ? `?${q}` : ''}`)
    },
    getEmailPerformance: (
      interval: 'day' | 'week' | 'month' = 'week',
      start?: string,
      end?: string,
      campaignId?: string,
      refresh = false,
      source: MailSource = 'all',
    ) => {
      const qs = new URLSearchParams({ interval })
      if (start) qs.set('start', start)
      if (end) qs.set('end', end)
      if (campaignId && campaignId !== 'all') qs.set('campaignId', campaignId)
      if (source && source !== 'all') qs.set('source', source)
      if (refresh) qs.set('refresh', 'true')
      return request<EmailPerformancePoint[]>(`/analytics/performance?${qs.toString()}`)
    },
    getCampaigns: (limit = 50, start?: string, end?: string, refresh = false) => {
      const qs = new URLSearchParams({ limit: String(limit) })
      if (start) qs.set('start', start)
      if (end) qs.set('end', end)
      if (refresh) qs.set('refresh', 'true')
      return request<AnalyticsCampaign[]>(`/analytics/campaigns?${qs.toString()}`)
    },
    getSesMetrics: (campaign: string = 'all', timeframe: string = '30d', refresh = false) => {
      const qs = new URLSearchParams({ campaign, timeframe })
      if (refresh) qs.set('refresh', 'true')
      return request<SesAnalyticsResponse>(`/analytics/ses?${qs.toString()}`)
    },
    getSesCampaigns: (refresh = false) =>
      request<string[]>(`/analytics/ses/campaigns${refresh ? '?refresh=true' : ''}`),
  },

  templates: {
    /** Returns all templates (up to 200). Uses listRequest to unwrap the ListResponse envelope. */
    list: () =>
      listRequest<Template>(`/templates?${page}`).then((rows) =>
        rows.map((t) => ({ ...t, image: t.image ?? '' })),
      ),
    listPage: (params?: { page?: number; pageSize?: number; q?: string; category?: string }) =>
      listPage<Template>(
        `/templates?${queryString({
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? GRID_PAGE_SIZE,
          q: params?.q,
          category: params?.category,
        })}`,
      ).then((res) => ({
        ...res,
        data: res.data.map((t) => ({ ...t, image: t.image ?? '' })),
      })),
    get: (id: string) => request<TemplateDetail>(`/templates/${id}`),
    create: (data: { name: string; category?: string; subject?: string; preheader?: string; design?: EmailBlock[]; globalStyle?: Partial<TemplateGlobalStyle>; html?: string }) =>
      request<TemplateDetail>('/templates', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: { name?: string; category?: string; subject?: string; preheader?: string; design?: EmailBlock[]; globalStyle?: Partial<TemplateGlobalStyle>; html?: string }) =>
      request<TemplateDetail>(`/templates/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    render: (data: { design: EmailBlock[]; preheader?: string; globalStyle?: Partial<TemplateGlobalStyle>; variables?: Record<string, string>; substituteTags?: boolean }) =>
      request<{ html: string; text: string }>('/templates/render', { method: 'POST', body: JSON.stringify(data) }),
    previewHtml: async (id: string) => {
      const token = getAccessToken()
      const response = await fetch(`${API_BASE}/templates/${id}/preview.html`, {
        cache: 'no-store',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!response.ok) throw new Error('Could not preview this template')
      return response.text()
    },
    test: (id: string, emails: string[]) =>
      request<{ affected: number }>(`/templates/${id}/test`, {
        method: 'POST',
        body: JSON.stringify({ emails }),
      }),
    delete: (id: string) => request<unknown>(`/templates/${id}`, { method: 'DELETE' }).then(() => ({ success: true })),
  },

  media: {
    /** Returns all media assets (up to 200). Uses listRequest to unwrap the ListResponse envelope. */
    list: () => listRequest<MediaAsset>(`/media?${page}`),
    listPage: (params?: { page?: number; pageSize?: number; q?: string; type?: string }) =>
      listPage<MediaAsset>(
        `/media?${queryString({
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? GRID_PAGE_SIZE,
          q: params?.q,
          type: params?.type,
        })}`,
      ),
    upload: async (file: File) => {
      const body = new FormData()
      body.append('files', file)
      const created = await request<MediaAsset[]>('/media', { method: 'POST', body })
      return created[0]
    },
    delete: (id: string) => request<unknown>(`/media/${id}`, { method: 'DELETE' }).then(() => ({ success: true })),
    rename: (id: string, name: string) =>
      request<MediaAsset>(`/media/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  },

  forms: {
    /** Returns all forms (up to 200). Uses listRequest to unwrap the ListResponse envelope. */
    list: () =>
      listRequest<LeadForm>(`/forms?${page}`).then((rows) =>
        (rows ?? []).filter((r): r is LeadForm => Boolean(r && typeof r === 'object' && r.id)).map(asForm),
      ),
    listPage: (params?: { page?: number; pageSize?: number; q?: string; kind?: string; status?: string }) =>
      listPage<LeadForm>(
        `/forms?${queryString({
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? PAGE_SIZE,
          q: params?.q,
          kind: params?.kind,
          status: params?.status,
        })}`,
      ).then((res) => ({
        ...res,
        data: (res.data ?? [])
          .filter((r): r is LeadForm => Boolean(r && typeof r === 'object' && r.id))
          .map(asForm),
      })),
    get: (id: string) => request<LeadForm>(`/forms/${id}`).then(asForm),
    create: (data: {
      name: string
      kind: LeadForm['kind']
      slug?: string
      tags?: string[]
      title?: string
      successMessage?: string
      design?: Partial<FormDesign>
      allowedDomains?: string[]
    }) => request<LeadForm>('/forms', { method: 'POST', body: JSON.stringify(data) }).then(asForm),
    update: (
      id: string,
      data: Partial<
        Pick<
          LeadForm,
          | 'name'
          | 'slug'
          | 'kind'
          | 'title'
          | 'description'
          | 'successMessage'
          | 'redirectUrl'
          | 'tags'
          | 'fields'
          | 'design'
          | 'allowedDomains'
          | 'status'
          | 'doubleOptIn'
        >
      >
    ) => request<LeadForm>(`/forms/${id}`, { method: 'PATCH', body: JSON.stringify(data) }).then(asForm),
    delete: (id: string) => request<unknown>(`/forms/${id}`, { method: 'DELETE' }).then(() => ({ success: true })),
    public: (slug: string) =>
      publicRequest<PublicForm>(`/public/forms/${slug}`).then((f) => ({
        ...f,
        design: { ...DEFAULT_FORM_DESIGN, ...(f.design ?? {}) },
      })),
    view: (slug: string) => publicRequest<unknown>(`/public/forms/${slug}/view`, { method: 'POST', body: '{}' }),
    submit: (slug: string, data: { name: string; email: string; consent: boolean; fields?: Record<string, string> }) =>
      publicRequest<{ message: string; redirectUrl: string | null; requiresConfirmation: boolean }>(`/public/forms/${slug}/submit`, { method: 'POST', body: JSON.stringify(data) }),
    submissions: (formId: string, limit = 100) =>
      listRequest<FormSubmission>(`/forms/${formId}/submissions?pageSize=${limit}`),
    submissionsPage: (formId: string, params?: { page?: number; pageSize?: number }) =>
      listPage<FormSubmission>(
        `/forms/${formId}/submissions?${queryString({
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? PAGE_SIZE,
        })}`,
      ),
    exportCsvUrl: (formId: string) => `${API_BASE}/forms/${formId}/export`,
    exportCsv: async (formId: string, formName?: string) => {
      const token = getAccessToken()
      const response = await fetch(`${API_BASE}/forms/${formId}/export`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!response.ok) throw new Error('Could not export submissions')
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${(formName || 'submissions').replace(/[^a-zA-Z0-9_-]/g, '_')}_submissions.csv`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
    },
  },

  automations: {
    approvals: {
      listPending: () => request<PendingAutomationApproval[]>('/automations/approvals/pending'),
      approve: (id: string) =>
        request<{ ok: boolean }>(`/automations/approvals/${id}/approve`, { method: 'POST' }).then((res) => {
          invalidateCache(['dashboard:', 'analytics:'])
          return res
        }),
      reject: (id: string) =>
        request<{ ok: boolean }>(`/automations/approvals/${id}/reject`, { method: 'POST' }),
      bulkDecide: (ids: string[], decision: 'approve' | 'reject') =>
        request<{ affected: number }>('/automations/approvals/bulk', {
          method: 'POST',
          body: JSON.stringify({ ids, decision }),
        }).then((res) => {
          if (decision === 'approve') invalidateCache(['dashboard:', 'analytics:'])
          return res
        }),
    },
    /** Returns all automations (up to 200). Uses listRequest to unwrap the ListResponse envelope. */
    list: () => listRequest<Automation>(`/automations?${page}`),
    listPage: (params?: { page?: number; pageSize?: number; q?: string; status?: string }) =>
      listPage<Automation>(
        `/automations?${queryString({
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? PAGE_SIZE,
          q: params?.q,
          status: params?.status,
        })}`,
      ),
    get: (id: string) => request<Automation>(`/automations/${id}`),
    create: (data: { name: string; description?: string; trigger?: string; triggerType?: string; triggerConfig?: Record<string, unknown>; nodes?: Omit<FlowNode, 'id'>[]; edges?: Omit<FlowEdge, 'id'>[] }) =>
      request<Automation>('/automations', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<Pick<Automation, 'name' | 'description' | 'trigger' | 'triggerType' | 'triggerConfig' | 'audience' | 'nodes' | 'edges'>>) =>
      request<Automation>(`/automations/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    activate: (id: string, enrollExisting = true) => request<Automation>(`/automations/${id}/activate?enroll_existing=${enrollExisting}`, { method: 'POST' }),
    enrollSubscribers: (id: string, restart = false) => request<{ enrolled: number }>(`/automations/${id}/enroll-subscribers?restart=${restart}`, { method: 'POST' }),
    executionFlow: (id: string) => request<ExecutionFlow>(`/automations/${id}/execution-flow`),
    syncSes: (id: string) => request<{
      checked: number
      openedCount: number
      clickedCount: number
      results: Array<{
        messageId: string
        toEmail: string
        sentAt: string | null
        firstOpenedAt: string | null
        openCount: number
        isOpened: boolean
        newlyDetected: boolean
      }>
    }>(`/automations/${id}/sync-ses`, { method: 'POST' }),
    pollSqs: (id: string) => request<Record<string, unknown>>(`/automations/${id}/poll-sqs`, { method: 'POST' }),
    advanceDelay: (id: string) => request<{ advanced: number }>(`/automations/${id}/advance-delay`, { method: 'POST' }),
    simulateEvent: (id: string, event: 'open' | 'click' = 'open') => request<{ success: boolean }>(`/automations/${id}/simulate-event?event=${event}`, { method: 'POST' }),
    pause: (id: string) => request<Automation>(`/automations/${id}/pause`, { method: 'POST' }),
    archive: (id: string) => request<Automation>(`/automations/${id}/archive`, { method: 'POST' }),
    duplicate: (id: string) => request<Automation>(`/automations/${id}/duplicate`, { method: 'POST' }),
    remove: (id: string) => request<unknown>(`/automations/${id}`, { method: 'DELETE' }).then(() => ({ success: true })),
    validate: (id: string) => request<{ ok: boolean; problems: { nodeId: string | null; message: string }[] }>(`/automations/${id}/validate`, { method: 'POST' }),
    test: (id: string, email: string, nodeId?: string) =>
      request<{ enrolled: number }>(`/automations/${id}/test`, { method: 'POST', body: JSON.stringify({ email, ...(nodeId ? { nodeId } : {}) }) }),
    stats: (id: string) => request<Record<string, number>>(`/automations/${id}/stats`),
    report: (id: string, nodeId?: string | null) =>
      request<AutomationReport>(
        `/automations/${id}/report${nodeId ? `?nodeId=${encodeURIComponent(nodeId)}` : ''}`,
      ),
    enrollments: (id: string) => listRequest<AutomationEnrollment>(`/automations/${id}/enrollments?${page}`),
    enrollmentsPage: (id: string, params?: { page?: number; pageSize?: number; status?: string; q?: string }) =>
      listPage<AutomationEnrollment>(
        `/automations/${id}/enrollments?${queryString({
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? PAGE_SIZE,
          status: params?.status,
          q: params?.q,
        })}`,
      ),
    steps: (id: string) => listRequest<AutomationStep>(`/automations/${id}/steps?${page}`),
    stepsPage: (id: string, params?: { page?: number; pageSize?: number; action?: string; q?: string }) =>
      listPage<AutomationStep>(
        `/automations/${id}/steps?${queryString({
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? PAGE_SIZE,
          action: params?.action,
          q: params?.q,
        })}`,
      ),
  },

  admin: {
    overview: () => request<AdminOverview>('/admin/overview'),
    health: () => request<AdminHealth>('/admin/health'),
    users: (params?: { q?: string; role?: string; isActive?: boolean; page?: number; pageSize?: number }) => {
      const qs = new URLSearchParams()
      if (params?.q) qs.set('q', params.q)
      if (params?.role) qs.set('role', params.role)
      if (typeof params?.isActive === 'boolean') qs.set('isActive', String(params.isActive))
      if (params?.page) qs.set('page', String(params.page))
      if (params?.pageSize) qs.set('pageSize', String(params.pageSize))
      const qStr = qs.toString()
      return paginatedRequest<AdminUser>(`/admin/users${qStr ? `?${qStr}` : ''}`)
    },
    updateUser: (id: string, data: { name?: string; isActive?: boolean; role?: 'user' | 'super_admin'; newPassword?: string }) =>
      request<AdminUser>(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteUser: (id: string) =>
      request<{ ok: boolean }>(`/admin/users/${id}`, { method: 'DELETE' }),
    workspaces: (params?: { q?: string; page?: number; pageSize?: number }) => {
      const qs = new URLSearchParams()
      if (params?.q) qs.set('q', params.q)
      if (params?.page) qs.set('page', String(params.page))
      if (params?.pageSize) qs.set('pageSize', String(params.pageSize))
      const qStr = qs.toString()
      return paginatedRequest<AdminWorkspace>(`/admin/workspaces${qStr ? `?${qStr}` : ''}`)
    },
    updateWorkspace: (id: string, data: { isSuspended?: boolean; dailySendLimit?: number }) =>
      request<AdminWorkspace>(`/admin/workspaces/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    messages: (params?: { q?: string; status?: string; page?: number; pageSize?: number }) => {
      const qs = new URLSearchParams()
      if (params?.q) qs.set('q', params.q)
      if (params?.status) qs.set('status', params.status)
      if (params?.page) qs.set('page', String(params.page))
      if (params?.pageSize) qs.set('pageSize', String(params.pageSize))
      const qStr = qs.toString()
      return paginatedRequest<AdminMessage>(`/admin/messages${qStr ? `?${qStr}` : ''}`)
    },
    settings: () => request<AdminPlatformSettings>('/admin/settings'),
    updateSettings: (data: { signupEnabled?: boolean; maintenanceMode?: boolean; defaultDailySendLimit?: number; announcement?: string }) =>
      request<AdminPlatformSettings>('/admin/settings', { method: 'PATCH', body: JSON.stringify(data) }).then((res) => {
        authConfigCache = null
        return res
      }),
    auditLogs: (params?: { action?: string; page?: number; pageSize?: number }) => {
      const qs = new URLSearchParams()
      if (params?.action) qs.set('action', params.action)
      if (params?.page) qs.set('page', String(params.page))
      if (params?.pageSize) qs.set('pageSize', String(params.pageSize))
      const qStr = qs.toString()
      return paginatedRequest<AdminAuditLog>(`/admin/audit-logs${qStr ? `?${qStr}` : ''}`)
    },
    ai: {
      overview: (days = 30) => request<AdminAIOverview>(`/admin/ai/overview?days=${days}`),
      usageSeries: (granularity: 'daily' | 'weekly' | 'monthly' = 'daily') =>
        request<AdminAIUsagePoint[]>(`/admin/ai/usage-series?granularity=${granularity}`),
      users: (params?: { q?: string; days?: number; page?: number; pageSize?: number }) => {
        const qs = new URLSearchParams()
        if (params?.q) qs.set('q', params.q)
        if (params?.days) qs.set('days', String(params.days))
        if (params?.page) qs.set('page', String(params.page))
        if (params?.pageSize) qs.set('pageSize', String(params.pageSize))
        const qStr = qs.toString()
        return paginatedRequest<AdminAIUserUsage>(`/admin/ai/users${qStr ? `?${qStr}` : ''}`)
      },
      logs: (params?: {
        q?: string
        status?: string
        errorsOnly?: boolean
        provider?: string
        feature?: string
        page?: number
        pageSize?: number
      }) => {
        const qs = new URLSearchParams()
        if (params?.q) qs.set('q', params.q)
        if (params?.status) qs.set('status', params.status)
        if (params?.errorsOnly) qs.set('errorsOnly', 'true')
        if (params?.provider) qs.set('provider', params.provider)
        if (params?.feature) qs.set('feature', params.feature)
        if (params?.page) qs.set('page', String(params.page))
        if (params?.pageSize) qs.set('pageSize', String(params.pageSize))
        const qStr = qs.toString()
        return paginatedRequest<AdminAIUsageLog>(`/admin/ai/logs${qStr ? `?${qStr}` : ''}`)
      },
      settings: () => request<AdminAISettings>('/admin/ai/settings'),
      updateSettings: (data: {
        aiEnabled?: boolean
        provider?: string
        modelName?: string
        embeddingModel?: string
        temperature?: number
        maxOutputTokens?: number
        rateLimitPerMinute?: number
        defaultDailyTokenLimit?: number
        creditResetPeriod?: 'monthly' | 'daily' | 'total'
      }) => request<AdminAISettings>('/admin/ai/settings', { method: 'PATCH', body: JSON.stringify(data) }),
      updateUserLimit: (userId: string, tokenLimit: number | null) =>
        request<AdminAIUserUsage>(`/admin/ai/users/${userId}/limit`, {
          method: 'PATCH',
          body: JSON.stringify({ tokenLimit }),
        }),
      reindexKnowledge: (force = false) =>
        request<AdminKBReindexResult>(`/admin/ai/knowledge/reindex?force=${force ? 'true' : 'false'}`, {
          method: 'POST',
        }),
    },
  },
  ai: {
    usageMe: () => request<UserAIUsageSummary>('/ai/usage/me'),
    settings: () => request<UserAISettings>('/ai/settings'),
    updateSettings: (data: {
      keySource?: 'platform' | 'byok'
      customProvider?: string | null
      customModelName?: string | null
      customApiKey?: string | null
      clearApiKey?: boolean
    }) => request<UserAISettings>('/ai/settings', { method: 'PATCH', body: JSON.stringify(data) }),
    testKey: (data: { provider?: string; modelName?: string; apiKey?: string }) =>
      request<UserAIKeyTestResult>('/ai/settings/test', { method: 'POST', body: JSON.stringify(data) }),
    conversations: (params?: { page?: number; pageSize?: number }) => {
      const qs = new URLSearchParams()
      if (params?.page) qs.set('page', String(params.page))
      if (params?.pageSize) qs.set('pageSize', String(params.pageSize))
      const qStr = qs.toString()
      return paginatedRequest<AIConversationSummary>(`/ai/assistant/conversations${qStr ? `?${qStr}` : ''}`)
    },
    conversation: (id: string) => request<AIConversationDetail>(`/ai/assistant/conversations/${id}`),
    deleteConversation: (id: string) =>
      request<unknown>(`/ai/assistant/conversations/${id}`, { method: 'DELETE' }),
    feedback: (messageId: string, feedback: 'up' | 'down' | null) =>
      request<AIMessageRecord>(`/ai/assistant/messages/${messageId}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ feedback }),
      }),
    emailBuilderFeedback: (data: {
      outcome: 'kept' | 'discarded' | 'retried'
      theme?: string
      tone?: string
      targetKind?: 'visual' | 'html'
      summary?: string
      prompt?: string
    }) =>
      request<WorkspaceAIMemory>('/ai/email-builder/feedback', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    memories: () => request<WorkspaceAIMemory[]>('/ai/memory'),
    createMemory: (data: {
      memoryType: 'brand_rule' | 'audience_profile'
      title: string
      content: string
    }) =>
      request<WorkspaceAIMemory>('/ai/memory', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    deleteMemory: (id: string) =>
      request<unknown>(`/ai/memory/${id}`, { method: 'DELETE' }),
  },
}

export type AdminOverview = {
  totalUsers: number
  activeUsers: number
  totalWorkspaces: number
  suspendedWorkspaces: number
  awsConfiguredWorkspaces: number
  totalContacts: number
  totalCampaigns: number
  activeAutomations: number
  emailsSent: number
  emailsDelivered: number
  emailsOpened: number
  emailsClicked: number
  emailsBounced: number
  emailsComplained: number
  deliveryRate: number
  openRate: number
  bounceRate: number
}

export type AdminHealth = {
  databaseOk: boolean
  environment: string
  taskBackend: string
  schedulerEnabled: boolean
  sqsWorkerEnabled: boolean
  emailProvider: string
  totalAuditLogs: number
  failedMessages24h: number
}

export type AdminUser = {
  id: string
  email: string
  name: string
  role: 'user' | 'super_admin'
  isActive: boolean
  workspaceId: string
  workspaceName: string
  workspaceSuspended: boolean
  awsConfigured: boolean
  lastLoginAt: string | null
  createdAt: string
}

export type AdminWorkspace = {
  id: string
  name: string
  ownerEmail: string | null
  ownerName: string | null
  timezone: string
  fromEmail: string | null
  awsRegion: string
  awsConfigured: boolean
  isSuspended: boolean
  dailySendLimit: number
  contactsCount: number
  campaignsCount: number
  automationsCount: number
  emailsSent: number
  createdAt: string
}

export type AdminMessage = {
  id: string
  workspaceId: string
  workspaceName: string
  campaignId: string | null
  automationId: string | null
  toEmail: string
  subject: string
  status: string
  bounceType: string | null
  error: string | null
  sentAt: string | null
  openedAt: string | null
  clickedAt: string | null
  bouncedAt: string | null
  complainedAt: string | null
  createdAt: string
}

export type AdminPlatformSettings = {
  signupEnabled: boolean
  maintenanceMode: boolean
  defaultDailySendLimit: number
  announcement: string
}

export type AdminAuditLog = {
  id: string
  adminUserId: string | null
  adminEmail: string | null
  action: string
  targetType: string
  targetId: string | null
  details: Record<string, unknown>
  ipAddress?: string | null
  createdAt: string
}

export type UserAIUsageSummary = {
  aiEnabled: boolean
  provider: string
  modelName: string
  keySource: 'platform' | 'byok'
  hasOwnKey: boolean
  tokensUsedToday: number
  dailyTokenLimit: number
  requestsToday: number
  platformTokensUsed: number
  platformTokenLimit: number
  remainingPlatformTokens: number | null
  creditsExhausted: boolean
  creditResetPeriod: 'monthly' | 'daily' | 'total'
}

export type UserAISettings = {
  aiEnabled: boolean
  keySource: 'platform' | 'byok'
  hasOwnKey: boolean
  customProvider: string | null
  customModelName: string | null
  platformProvider: string
  platformModelName: string
  platformTokensUsed: number
  platformTokenLimit: number
  remainingPlatformTokens: number | null
  creditsExhausted: boolean
  creditResetPeriod: 'monthly' | 'daily' | 'total'
  supportedProviders: string[]
  defaultModelsByProvider: Record<string, string>
}

export type UserAIKeyTestResult = {
  ok: boolean
  provider: string
  modelName: string
  message: string
}

export type WorkspaceAIMemory = {
  id: string
  memoryType: 'brand_rule' | 'audience_profile' | 'kept_design' | 'discarded_design'
  title: string
  content: string
  metadataJson: Record<string, unknown>
  weight: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type AIMessageRecord = {
  id: string
  conversationId: string
  role: 'user' | 'assistant'
  content: string
  citations: { label: string; href: string; external?: boolean }[]
  actions: { label: string; href: string }[]
  feedback: 'up' | 'down' | null
  status: 'complete' | 'stopped' | 'error' | 'streaming'
  pageLabel?: string | null
  createdAt: string
}

export type AIConversationSummary = {
  id: string
  title: string
  agentType: string
  lastPageKey?: string | null
  messageCount: number
  createdAt: string
  updatedAt: string
}

export type AIConversationDetail = {
  id: string
  title: string
  agentType: string
  lastPageKey?: string | null
  createdAt: string
  updatedAt: string
  messages: AIMessageRecord[]
}

export type AdminAIOverview = {
  totalInputTokens: number
  totalOutputTokens: number
  totalTokens: number
  totalRequests: number
  successfulRequests: number
  failedRequests: number
  successRate: number
  avgLatencyMs: number
  activeProvider: string
  activeModel: string
  aiEnabled: boolean
  apiKeyConfigured: boolean
  kbDocuments: number
  kbChunks: number
}

export type AdminAIUsagePoint = {
  bucket: string
  inputTokens: number
  outputTokens: number
  totalTokens: number
  requests: number
  failedRequests: number
}

export type AdminAIUserUsage = {
  userId: string | null
  userName: string
  userEmail: string
  workspaceId: string
  workspaceName: string
  totalRequests: number
  failedRequests: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  platformTokensUsed: number
  byokTokensUsed: number
  tokenLimit: number | null
  effectiveTokenLimit: number
  keySource: 'platform' | 'byok'
  hasOwnKey: boolean
  lastUsedAt: string | null
}

export type AdminAIUsageLog = {
  id: string
  workspaceId: string
  workspaceName: string
  userId: string | null
  userEmail: string
  conversationId: string | null
  feature: string
  keySource: 'platform' | 'byok'
  provider: string
  modelName: string
  inputTokens: number
  outputTokens: number
  cachedTokens: number
  totalTokens: number
  providerRequests: number
  latencyMs: number
  status: string
  errorCode: string | null
  errorMessage: string | null
  pageContext: string | null
  promptPreview: string | null
  toolCalls: string[]
  requestId: string | null
  createdAt: string
}

export type AdminAISettings = {
  aiEnabled: boolean
  provider: string
  modelName: string
  embeddingModel: string
  temperature: number
  maxOutputTokens: number
  rateLimitPerMinute: number
  defaultDailyTokenLimit: number
  creditResetPeriod: 'monthly' | 'daily' | 'total'
  apiKeyConfigured: boolean
  supportedProviders: string[]
  kbDocuments: number
  kbChunks: number
  kbEmbeddedChunks: number
  kbLastIndexedAt: string | null
}

export type AdminKBReindexResult = {
  documentsScanned: number
  documentsUpdated: number
  chunksCreated: number
  embeddedChunks: number
}
