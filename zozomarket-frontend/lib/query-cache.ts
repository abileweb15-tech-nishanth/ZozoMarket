/**
 * Lightweight in-memory Stale-While-Revalidate (SWR) cache for single-server
 * frontend views (Dashboard & Analytics), strictly namespaced by active workspaceId
 * so data from one signed-in user can never leak to another user in the same tab.
 */

import { loadUser } from '@/lib/session'

type CacheEntry<T> = {
  data: T
  updatedAt: number
}

const store = new Map<string, CacheEntry<unknown>>()
const inflight = new Map<string, Promise<unknown>>()

export const DEFAULT_FRESH_MS = 60_000 // 1 minute fresh window
export const DEFAULT_STALE_MS = 300_000 // 5 minutes max stale reuse

function activeNamespace(): string {
  const user = loadUser()
  return user?.workspaceId ? `ws:${user.workspaceId}` : 'ws:anon'
}

function scopedKey(key: string): string {
  return `${activeNamespace()}::${key}`
}

export function peekCache<T>(key: string, maxAgeMs = DEFAULT_STALE_MS): T | null {
  const fullKey = scopedKey(key)
  const entry = store.get(fullKey)
  if (!entry) return null
  if (Date.now() - entry.updatedAt > maxAgeMs) {
    store.delete(fullKey)
    return null
  }
  return entry.data as T
}

export function isCacheFresh(key: string, freshMs = DEFAULT_FRESH_MS): boolean {
  const entry = store.get(scopedKey(key))
  if (!entry) return false
  return Date.now() - entry.updatedAt < freshMs
}

export async function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: { freshMs?: number; force?: boolean } = {},
): Promise<T> {
  const { freshMs = DEFAULT_FRESH_MS, force = false } = options
  const fullKey = scopedKey(key)
  const nsAtStart = activeNamespace()

  if (!force && isCacheFresh(key, freshMs)) {
    const hit = store.get(fullKey)
    if (hit) return hit.data as T
  }

  if (!force) {
    const existing = inflight.get(fullKey)
    if (existing) return existing as Promise<T>
  }

  const promise = fetcher()
    .then((data) => {
      // Only commit to cache if the signed-in workspace did not switch mid-flight
      if (activeNamespace() === nsAtStart) {
        store.set(fullKey, { data, updatedAt: Date.now() })
      }
      return data
    })
    .finally(() => {
      if (inflight.get(fullKey) === promise) {
        inflight.delete(fullKey)
      }
    })

  inflight.set(fullKey, promise)
  return promise
}

export function invalidateCache(prefixes?: string | string[]): void {
  if (!prefixes) {
    store.clear()
    inflight.clear()
    return
  }
  const nsPrefix = `${activeNamespace()}::`
  const list = Array.isArray(prefixes) ? prefixes : [prefixes]
  for (const key of Array.from(store.keys())) {
    if (list.some((p) => key.startsWith(`${nsPrefix}${p}`) || key.startsWith(p))) {
      store.delete(key)
    }
  }
}
