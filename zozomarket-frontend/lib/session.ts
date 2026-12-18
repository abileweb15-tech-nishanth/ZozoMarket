export type SessionUser = {
  id: string
  email: string
  name: string
  role?: 'user' | 'super_admin'
  avatarUrl?: string | null
  workspaceId: string
  workspaceName: string
}

export type AuthSession = {
  accessToken: string
  refreshToken: string
  tokenType: string
  expiresIn: number
  user: SessionUser
}

const ACCESS = 'zozo.accessToken'
const REFRESH = 'zozo.refreshToken'
const USER = 'zozo.user'
const LAST_ACTIVE = 'zozo.lastActive'

const COOKIE_ACCESS = 'zozo_access_token'
const COOKIE_REFRESH = 'zozo_refresh_token'
const COOKIE_USER = 'zozo_user'
const COOKIE_LAST_ACTIVE = 'zozo_last_active'

/** 7 days, matching backend REFRESH_TOKEN_DAYS default. */
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const prefix = `${name}=`
  const parts = document.cookie ? document.cookie.split('; ') : []
  for (const part of parts) {
    if (part.startsWith(prefix)) {
      try {
        return decodeURIComponent(part.slice(prefix.length))
      } catch {
        return part.slice(prefix.length)
      }
    }
  }
  return null
}

function writeCookie(name: string, value: string, maxAgeSeconds = SESSION_MAX_AGE_SECONDS) {
  if (typeof document === 'undefined') return
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`
}

function deleteCookie(name: string) {
  if (typeof document === 'undefined') return
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax${secure}`
}

function safeGetStorage(key: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSetStorage(key: string, value: string) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, value)
    window.sessionStorage.removeItem(key)
  } catch {
    // Ignore storage access restrictions
  }
}

function safeRemoveStorage(key: string) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(key)
    window.sessionStorage.removeItem(key)
  } catch {
    // Ignore storage access restrictions
  }
}

/** One-time transparent migration if a tab still had tokens only in sessionStorage. */
function migrateTabSessionIfNeeded() {
  if (typeof window === 'undefined') return
  if (!readCookie(COOKIE_ACCESS)) {
    try {
      const legacyAccess = window.sessionStorage.getItem(ACCESS)
      const legacyRefresh = window.sessionStorage.getItem(REFRESH)
      const legacyUser = window.sessionStorage.getItem(USER)
      const legacyActive = window.sessionStorage.getItem(LAST_ACTIVE)
      if (legacyAccess) writeCookie(COOKIE_ACCESS, legacyAccess)
      if (legacyRefresh) writeCookie(COOKIE_REFRESH, legacyRefresh)
      if (legacyUser) {
        writeCookie(COOKIE_USER, legacyUser)
        safeSetStorage(USER, legacyUser)
      }
      if (legacyActive) {
        writeCookie(COOKIE_LAST_ACTIVE, legacyActive)
        safeSetStorage(LAST_ACTIVE, legacyActive)
      }
      window.sessionStorage.removeItem(ACCESS)
      window.sessionStorage.removeItem(REFRESH)
    } catch {
      // Ignore storage access restrictions
    }
  }
}

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null
  migrateTabSessionIfNeeded()
  return readCookie(COOKIE_ACCESS)
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null
  migrateTabSessionIfNeeded()
  return readCookie(COOKIE_REFRESH)
}

export function loadUser(): SessionUser | null {
  if (typeof window === 'undefined') return null
  migrateTabSessionIfNeeded()
  const raw = readCookie(COOKIE_USER) ?? safeGetStorage(USER)
  if (!raw) return null
  try {
    return JSON.parse(raw) as SessionUser
  } catch {
    return null
  }
}

export function touchSessionActivity() {
  if (typeof window === 'undefined') return
  const now = String(Date.now())
  writeCookie(COOKIE_LAST_ACTIVE, now)
  safeSetStorage(LAST_ACTIVE, now)
}

export function isSessionExpired(idleMinutes: number): boolean {
  if (typeof window === 'undefined' || idleMinutes <= 0) return false
  const raw = safeGetStorage(LAST_ACTIVE) ?? readCookie(COOKIE_LAST_ACTIVE)
  if (!raw) return false
  const last = Number(raw)
  if (!Number.isFinite(last)) return false
  return Date.now() - last > idleMinutes * 60_000
}

export function saveSession(session: AuthSession) {
  if (typeof window === 'undefined') return
  const prev = loadUser()
  const userJson = JSON.stringify(session.user)
  const now = String(Date.now())

  writeCookie(COOKIE_ACCESS, session.accessToken)
  writeCookie(COOKIE_REFRESH, session.refreshToken)
  writeCookie(COOKIE_USER, userJson)
  writeCookie(COOKIE_LAST_ACTIVE, now)

  safeRemoveStorage(ACCESS)
  safeRemoveStorage(REFRESH)
  safeSetStorage(USER, userJson)
  safeSetStorage(LAST_ACTIVE, now)

  if (prev?.workspaceId !== session.user.workspaceId) {
    import('@/lib/query-cache').then((m) => m.invalidateCache()).catch(() => undefined)
  }
  window.dispatchEvent(new Event('zozo-session'))
}

export function updateSessionUser(user: SessionUser) {
  if (typeof window === 'undefined') return
  const userJson = JSON.stringify(user)
  const now = String(Date.now())
  writeCookie(COOKIE_USER, userJson)
  writeCookie(COOKIE_LAST_ACTIVE, now)
  safeSetStorage(USER, userJson)
  safeSetStorage(LAST_ACTIVE, now)
  window.dispatchEvent(new Event('zozo-session'))
}

export function clearSession() {
  if (typeof window === 'undefined') return
  deleteCookie(COOKIE_ACCESS)
  deleteCookie(COOKIE_REFRESH)
  deleteCookie(COOKIE_USER)
  deleteCookie(COOKIE_LAST_ACTIVE)
  safeRemoveStorage(ACCESS)
  safeRemoveStorage(REFRESH)
  safeRemoveStorage(USER)
  safeRemoveStorage(LAST_ACTIVE)
  import('@/lib/query-cache').then((m) => m.invalidateCache()).catch(() => undefined)
  window.dispatchEvent(new Event('zozo-session'))
}
