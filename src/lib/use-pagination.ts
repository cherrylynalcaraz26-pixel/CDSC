'use client'

import { useEffect, useState } from 'react'

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 200] as const
/** 0 means "show all rows". */
export const DEFAULT_PAGE_SIZE = 25

/**
 * Client-side pagination for a list that is already filtered and sorted.
 *
 *   const pg = usePagination(sortedRows, 'dr-logs:by-dr', [search, statusFilter])
 *   pg.pageItems.map((row, i) => … pg.start + i + 1 …)
 *   <TablePager {...pg} />
 *
 * The rows-per-page choice is remembered in localStorage under `${key}:pageSize`.
 * The page goes back to 1 whenever a value in `resetOn` (search, filters, sort) changes,
 * and is kept in range when rows are removed.
 */
export function usePagination<T>(items: T[], key: string, resetOn: unknown[] = []) {
  const storageKey = `${key}:pageSize`
  const [pageSize, setPageSizeState] = useState<number>(() => {
    if (typeof window === 'undefined') return DEFAULT_PAGE_SIZE
    const n = Number(window.localStorage.getItem(storageKey))
    return Number.isFinite(n) && window.localStorage.getItem(storageKey) !== null && n >= 0 ? n : DEFAULT_PAGE_SIZE
  })
  const [page, setPage] = useState(1)

  useEffect(() => {
    try { window.localStorage.setItem(storageKey, String(pageSize)) } catch { /* ignore */ }
  }, [storageKey, pageSize])

  // Back to page 1 when the filters / search / sort change.
  const resetSig = JSON.stringify(resetOn)
  const [lastSig, setLastSig] = useState(resetSig)
  if (lastSig !== resetSig) {
    setLastSig(resetSig)
    setPage(1)
  }

  const total = items.length
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1
  const current = Math.min(page, totalPages)
  const start = pageSize > 0 ? (current - 1) * pageSize : 0
  const pageItems = pageSize > 0 ? items.slice(start, start + pageSize) : items

  return {
    page: current,
    setPage,
    pageSize,
    setPageSize: (n: number) => { setPageSizeState(n); setPage(1) },
    totalPages,
    total,
    start,
    pageItems,
  }
}
