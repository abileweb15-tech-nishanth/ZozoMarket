/**
 * Lightweight in-memory Stale-While-Revalidate (SWR) cache for single-server
 * frontend views (Dashboard & Analytics).
 *
 * - Instant 0ms renders when navigating back to cached pages.
 * - Deduplicates concurrent in-flight fetches for the same key.
 * - Prefix-based invalidation when campaigns/contacts/settings mutate.
 */

type CacheEntry<T> = {
  data: T
  updatedAt: number
}

const store = new Map<string, CacheEntry<unknown>>()
const inflight = new Map<string, Promise<unknown>>()

export const DEFAULT_FRESH_MS = 60_000 // 1 minute fresh window
export const DEFAULT_STALE_MS = 300_000 // 5 minutes max stale reuse

export function peekCache<T>(key: string, maxAgeMs = DEFAULT_STALE_MS): T | null {
  const entry = store.get(key)
  if (!entry) return null
  if (Date.now() - entry.updatedAt > maxAgeMs) {
    store.delete(key)
    return null
  }
  return entry.data as T
}

export function isCacheFresh(key: string, freshMs = DEFAULT_FRESH_MS): boolean {
  const entry = store.get(key)
  if (!entry) return false
  return Date.now() - entry.updatedAt < freshMs
}

export async function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: { freshMs?: number; force?: boolean } = {},
): Promise<T> {
  const { freshMs = DEFAULT_FRESH_MS, force = false } = options
  if (!force && isCacheFresh(key, freshMs)) {
    const hit = store.get(key)
    if (hit) return hit.data as T
  }

  if (!force) {
    const existing = inflight.get(key)
    if (existing) return existing as Promise<T>
  }

  const promise = fetcher()
    .then((data) => {
      store.set(key, { data, updatedAt: Date.now() })
      return data
    })
    .finally(() => {
      if (inflight.get(key) === promise) {
        inflight.delete(key)
      }
    })

  inflight.set(key, promise)
  return promise
}

export function invalidateCache(prefixes?: string | string[]): void {
  if (!prefixes) {
    store.clear()
    return
  }
  const list = Array.isArray(prefixes) ? prefixes : [prefixes]
  for (const key of Array.from(store.keys())) {
    if (list.some((p) => key.startsWith(p))) {
      store.delete(key)
    }
  }
}
