import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getErrorMessage } from '../../../shared/api/client'
import { fetchAdminSupportTickets } from '../api/api'
import { TicketStatusBadge, formatTicketDate } from '../components/TicketStatusBadge'

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'awaiting_reply', label: 'Needs reply' },
  { key: 'open', label: 'Open' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'closed', label: 'Closed' },
]

export function SupportTicketsListPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') || 'all'
  const urlQuery = searchParams.get('q') || ''
  const page = Math.max(1, Number(searchParams.get('page') || 1))

  const [searchInput, setSearchInput] = useState(urlQuery)
  const [tickets, setTickets] = useState([])
  const [counts, setCounts] = useState({
    all: 0,
    awaiting_reply: 0,
    open: 0,
    in_progress: 0,
    resolved: 0,
    closed: 0,
  })
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setSearchInput(urlQuery)
  }, [urlQuery])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')

    const params = { page, q: urlQuery }
    if (activeTab === 'awaiting_reply') {
      params.awaiting_reply = true
    } else if (activeTab !== 'all') {
      params.status = activeTab
    }

    fetchAdminSupportTickets(params)
      .then((res) => {
        if (!active) return
        setTickets(res.data || [])
        if (res.counts) setCounts(res.counts)
        if (res.meta) setMeta(res.meta)
      })
      .catch((err) => {
        if (!active) return
        setError(getErrorMessage(err, 'Could not load support tickets.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [activeTab, urlQuery, page])

  function updateParams(patch) {
    const next = new URLSearchParams(searchParams)
    Object.entries(patch).forEach(([k, v]) => {
      if (v === '' || v == null || (k === 'tab' && v === 'all') || (k === 'page' && v === 1)) {
        next.delete(k)
      } else {
        next.set(k, String(v))
      }
    })
    setSearchParams(next)
  }

  function handleSearchSubmit(event) {
    event.preventDefault()
    updateParams({ q: searchInput.trim(), page: 1 })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">Support Tickets</h1>
          <p className="text-sm text-ink-muted">
            Contact form submissions and customer support threads.
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search ticket #, name, email, order…"
            className="w-64 rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-ink outline-none focus:border-brand"
          />
          <button
            type="submit"
            className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-ink-inverse hover:opacity-90"
          >
            Search
          </button>
          {urlQuery ? (
            <button
              type="button"
              onClick={() => updateParams({ q: '', page: 1 })}
              className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
            >
              Clear
            </button>
          ) : null}
        </form>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const isSelected = activeTab === tab.key
          const count = counts[tab.key] ?? 0
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => updateParams({ tab: tab.key, page: 1 })}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                isSelected
                  ? 'bg-brand text-ink-inverse'
                  : 'border border-border bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {tab.label} ({count})
            </button>
          )
        })}
      </div>

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
          {error}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-left text-sm">
            <thead className="bg-surface-muted text-xs font-semibold uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3">Ticket</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-ink-muted">
                    Loading tickets…
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-ink-muted">
                    No tickets match this filter.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => {
                  const needsReply =
                    t.last_reply_by === 'customer' &&
                    (t.status === 'open' || t.status === 'in_progress')
                  return (
                    <tr key={t.id} className="hover:bg-surface-muted/40">
                      <td className="whitespace-nowrap px-4 py-3">
                        <Link
                          to={`/support/${t.id}`}
                          className="font-mono text-xs font-bold text-brand hover:underline"
                        >
                          {t.number}
                        </Link>
                        {t.messages_count != null ? (
                          <p className="text-[11px] text-ink-muted">
                            {t.messages_count} {t.messages_count === 1 ? 'msg' : 'msgs'}
                          </p>
                        ) : null}
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <Link
                          to={`/support/${t.id}`}
                          className="block truncate font-medium text-ink hover:text-brand"
                        >
                          {t.subject}
                        </Link>
                        {t.order_number ? (
                          <p className="text-xs text-ink-muted">Order: {t.order_number}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{t.name}</p>
                        <p className="text-xs text-ink-muted">{t.email || t.phone || '—'}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <TicketStatusBadge status={t.status} />
                          {needsReply ? (
                            <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                              Needs reply
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-muted">
                        {formatTicketDate(t.last_reply_at || t.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <Link
                          to={`/support/${t.id}`}
                          className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-ink hover:border-brand hover:text-brand"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {meta.last_page > 1 ? (
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>
            Page {meta.current_page} of {meta.last_page} ({meta.total} total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => updateParams({ page: page - 1 })}
              className="rounded border border-border bg-surface px-3 py-1 font-semibold text-ink disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= meta.last_page}
              onClick={() => updateParams({ page: page + 1 })}
              className="rounded border border-border bg-surface px-3 py-1 font-semibold text-ink disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
