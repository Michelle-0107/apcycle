import { REPORT_STATUS } from '@/shared/components/formatLabels'
import { useEffect, useState } from 'react'
import { ChartColumn, ChevronLeft, ChevronRight, Printer, RefreshCw, Search } from 'lucide-react'
import { api } from '@/services'
import type { ReportExportRecord } from '@/types'
import { formatMytTimestamp } from './reportUtils'

const control =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-blue-50 disabled:opacity-50 h-10 px-3 text-sm font-semibold'
const pageSize = 4

export function ReportExportHistory({
  onView,
  onPrint,
}: {
  onView: (record: ReportExportRecord) => void
  onPrint: (record: ReportExportRecord) => void
}) {
  const [records, setRecords] = useState<ReportExportRecord[]>([])
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api.admin
      .listReportExports()
      .then(
        (rows) => {
          if (active) setRecords(rows)
        },
        (err: Error) => {
          if (active) setError(err.message)
        },
      )
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [revision])

  const search = query.trim().toLowerCase()
  const filtered = records.filter(({ id, periodLabel, requestedBy, generatedAt }) =>
    [
      id,
      periodLabel,
      requestedBy.name,
      requestedBy.id,
      formatMytTimestamp(Date.parse(generatedAt)),
    ].some((field) => field.toLowerCase().includes(search)),
  )
  const count = filtered.length
  const pages = Math.max(1, Math.ceil(count / pageSize))
  const current = Math.min(page, pages)
  const offset = (current - 1) * pageSize
  const firstPage = Math.max(1, Math.min(current - 1, pages - 2))
  const refresh = () => setRevision((v) => v + 1)

  return (
    <section
      className="max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:space-y-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800"
      aria-busy={loading}
    >
      <div className="max-lg:p-0 flex flex-wrap items-center justify-between gap-3 p-4">
        <h2 className="m-0 text-base font-bold">Export History ({records.length} total)</h2>
        <div className="flex gap-2 max-lg:w-full">
          <label className="max-lg:bg-white flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 focus-within:border-blue-600 max-lg:flex-1 min-w-0">
            <Search size={17} className="text-slate-500" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search export history"
              placeholder="Search"
              value={query}
              className="min-w-0 w-full bg-transparent border-0 outline-none"
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
            />
          </label>
          <button
            className={control}
            aria-label="Refresh export history"
            disabled={loading}
            onClick={refresh}
          >
            <RefreshCw size={17} />
          </button>
        </div>
      </div>
      {error && (
        <div role="alert" className="flex items-center gap-3 px-4 py-3 text-rose-700">
          Failed to load history. {error}{' '}
          <button className={control} onClick={refresh}>
            Retry
          </button>
        </div>
      )}
      <div className="lg:overflow-x-auto">
        <table className="max-lg:min-w-0 max-lg:[&_td]:h-auto max-lg:[&_td]:border-0 w-full border-collapse text-left max-lg:block">
          <thead className="bg-slate-50 text-xs text-slate-500 max-lg:sr-only">
            <tr>
              {['Export ID', 'Report Period', 'Requested By', 'Status', 'Action'].map((title) => (
                <th key={title} scope="col" className="px-4 py-3 font-semibold last:text-right">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="max-lg:space-y-2.5 max-lg:block">
            {filtered.slice(offset, offset + pageSize).map((row) => (
              <tr
                key={row.id}
                className="lg:border-t lg:border-slate-100 max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.03)] max-lg:[overflow-wrap:anywhere] max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:gap-y-1.5 [&>td]:p-4 max-lg:[&>td]:p-0"
              >
                <td className="font-bold whitespace-nowrap">{row.id}</td>
                <td className="max-lg:col-span-full">{row.periodLabel}</td>
                <td className="max-lg:col-span-full">
                  {row.requestedBy.name} ·{' '}
                  <time className="text-slate-500" dateTime={row.generatedAt}>
                    {formatMytTimestamp(Date.parse(row.generatedAt))}
                  </time>
                </td>
                <td className="max-lg:row-start-1 max-lg:col-start-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 px-2 py-1 text-xs font-semibold">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    {REPORT_STATUS[row.status]}
                  </span>
                </td>
                <td className="max-lg:col-span-full">
                  <div className="flex justify-end gap-2 max-lg:justify-start">
                    <button className={control + ' whitespace-nowrap'} onClick={() => onView(row)}>
                      <ChartColumn size={16} />
                      View Charts
                    </button>
                    <button
                      className={control}
                      onClick={() => onPrint(row)}
                      aria-label="Print PDF report"
                    >
                      <Printer size={17} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!count && !error && (
              <tr className="max-lg:block">
                <td colSpan={5} className="text-center text-slate-500 p-8 max-lg:block">
                  {loading
                    ? 'Loading export history…'
                    : search
                      ? 'No matching exports.'
                      : 'No PDF exports yet. Exporting saves a snapshot to history. Previewing doesn’t.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <footer className="max-lg:justify-start max-lg:pr-14 max-lg:p-0 max-lg:border-0 flex flex-wrap justify-between items-center gap-3 p-4 border-t border-slate-100">
        <span>
          Showing {count ? offset + 1 : 0}–{Math.min(offset + pageSize, count)} of {count} exports
        </span>
        <nav aria-label="Export history pages" className="flex gap-1 max-[460px]:[&>button]:px-2">
          <button
            aria-label="Previous page"
            className={control}
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          {Array.from({ length: Math.min(3, pages) }, (_, i) => firstPage + i).map((n) => (
            <button
              key={n}
              aria-current={n === current ? 'page' : undefined}
              className={
                control + ' aria-[current=page]:bg-[#214DDB] aria-[current=page]:text-white'
              }
              onClick={() => setPage(n)}
            >
              {n}
            </button>
          ))}
          <button
            aria-label="Next page"
            className={control}
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </nav>
      </footer>
    </section>
  )
}
