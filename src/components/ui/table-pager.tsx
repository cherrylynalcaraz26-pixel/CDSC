'use client'

import { PaginationBar } from '@/components/ui/pagination-bar'
import { PAGE_SIZE_OPTIONS } from '@/lib/use-pagination'
import { cn } from '@/lib/utils'

interface TablePagerProps {
  page: number
  setPage: (page: number) => void
  pageSize: number
  setPageSize: (n: number) => void
  totalPages: number
  total: number
  start: number
  /** Word used in "Showing 1–25 of 230 records". */
  noun?: string
  className?: string
}

/** Footer under a table: "Showing X–Y of N", a Rows-per-page picker and the page buttons. */
export function TablePager({ page, setPage, pageSize, setPageSize, totalPages, total, start, noun = 'records', className }: TablePagerProps) {
  if (total === 0) return null
  const end = pageSize > 0 ? Math.min(start + pageSize, total) : total
  const options: number[] = [...PAGE_SIZE_OPTIONS]
  if (pageSize > 0 && !options.includes(pageSize)) options.push(pageSize)
  options.sort((a, b) => a - b)

  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 border-t px-3 py-3 print:hidden', className)}>
      <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
        <span>
          Showing <span className="font-medium text-foreground">{start + 1}–{end}</span> of{' '}
          <span className="font-medium text-foreground">{total.toLocaleString()}</span> {noun}
        </span>
        <label className="flex items-center gap-2">
          Rows per page
          <select
            value={pageSize}
            onChange={e => setPageSize(Number(e.target.value))}
            className="h-8 rounded-md border bg-background px-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50"
          >
            {options.map(n => <option key={n} value={n}>{n}</option>)}
            <option value={0}>All</option>
          </select>
        </label>
      </div>
      <PaginationBar page={page} totalPages={totalPages} onPageChange={setPage} />
    </div>
  )
}
