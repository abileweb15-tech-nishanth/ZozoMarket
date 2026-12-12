'use client'

import { useCallback, useEffect, useState } from 'react'
import type { PagedResult } from '@/lib/api'

export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}

export function usePagedList<T>(
  loadPage: (page: number) => Promise<PagedResult<T>>,
  deps: unknown[],
) {
  const [rows, setRows] = useState<T[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    loadPage(1)
      .then((res) => {
        if (!active) return
        setRows(res.data)
        setTotal(res.total)
        setPage(1)
      })
      .catch((err: Error) => {
        if (!active) return
        setRows([])
        setTotal(0)
        setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  const loadMore = useCallback(async () => {
    setLoadingMore(true)
    setError(null)
    try {
      const next = page + 1
      const res = await loadPage(next)
      setRows((prev) => {
        const seen = new Set(prev.map((row) => (row as { id?: string }).id))
        const extra = res.data.filter((row) => {
          const id = (row as { id?: string }).id
          return !id || !seen.has(id)
        })
        return [...prev, ...extra]
      })
      setTotal(res.total)
      setPage(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load more')
    } finally {
      setLoadingMore(false)
    }
  }, [loadPage, page])

  return {
    rows,
    setRows,
    total,
    page,
    loading,
    loadingMore,
    error,
    hasMore: rows.length < total,
    loadMore,
  }
}
