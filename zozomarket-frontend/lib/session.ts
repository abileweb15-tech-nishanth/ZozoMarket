export type SessionUser = {
  id: string
  email: string
  name: string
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

function clearLegacyLocalStorage() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(ACCESS)
    window.localStorage.removeItem(REFRESH)
    window.localStorage.removeItem(USER)
    window.localStorage.removeItem(LAST_ACTIVE)
  } catch {
    // Ignore storage access restrictions
  }
}

export function getAccessToken() {
  if (typeof window === 'undefined') return null
  clearLegacyLocalStorage()
  return window.sessionStorage.getItem(ACCESS)
}

export function getRefreshToken() {
  if (typeof window === 'undefined') return null
  return window.sessionStorage.getItem(REFRESH)
}

export function loadUser(): SessionUser | null {
  if (typeof window === 'undefined') return null
  const raw = window.sessionStorage.getItem(USER)
  if (!raw) return null
  try {
    return JSON.parse(raw) as SessionUser
  } catch {
    return null
  }
}

export function touchSessionActivity() {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(LAST_ACTIVE, String(Date.now()))
  } catch {
    // Ignore storage access restrictions
  }
}

export function isSessionExpired(idleMinutes: number): boolean {
  if (typeof window === 'undefined' || idleMinutes <= 0) return false
  const raw = window.sessionStorage.getItem(LAST_ACTIVE)
  if (!raw) return false
  const last = Number(raw)
  if (!Number.isFinite(last)) return false
  return Date.now() - last > idleMinutes * 60_000
}

export function saveSession(session: AuthSession) {
  if (typeof window === 'undefined') return
  const prev = loadUser()
  clearLegacyLocalStorage()
  window.sessionStorage.setItem(ACCESS, session.accessToken)
  window.sessionStorage.setItem(REFRESH, session.refreshToken)
  window.sessionStorage.setItem(USER, JSON.stringify(session.user))
  window.sessionStorage.setItem(LAST_ACTIVE, String(Date.now()))
  if (prev?.workspaceId !== session.user.workspaceId) {
    import('@/lib/query-cache').then((m) => m.invalidateCache()).catch(() => undefined)
  }
  window.dispatchEvent(new Event('zozo-session'))
}

export function updateSessionUser(user: SessionUser) {
  if (typeof window === 'undefined') return
  window.sessionStorage.setItem(USER, JSON.stringify(user))
  window.sessionStorage.setItem(LAST_ACTIVE, String(Date.now()))
  window.dispatchEvent(new Event('zozo-session'))
}

export function clearSession() {
  if (typeof window === 'undefined') return
  clearLegacyLocalStorage()
  window.sessionStorage.removeItem(ACCESS)
  window.sessionStorage.removeItem(REFRESH)
  window.sessionStorage.removeItem(USER)
  window.sessionStorage.removeItem(LAST_ACTIVE)
  import('@/lib/query-cache').then((m) => m.invalidateCache()).catch(() => undefined)
  window.dispatchEvent(new Event('zozo-session'))
}
