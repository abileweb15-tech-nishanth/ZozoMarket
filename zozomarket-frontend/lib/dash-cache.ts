/**
 * Lightweight sessionStorage stale-while-revalidate (SWR) cache helper.
 * Allows dashboard widgets to render cached content immediately while
 * fresh data loads independently in the background.
 */

const PREFIX = 'zm_swr:'

interface CacheEntry<T> {
  data: T
  ts: number
}

export function readCache<T>(key: string): T | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(`${PREFIX}${key}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CacheEntry<T>
    return parsed?.data ?? null
  } catch {
    return null
  }
}

export function writeCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return
  try {
    const entry: CacheEntry<T> = { data, ts: Date.now() }
    window.sessionStorage.setItem(`${PREFIX}${key}`, JSON.stringify(entry))
  } catch {
    // Ignore storage quota / private mode errors
  }
}
