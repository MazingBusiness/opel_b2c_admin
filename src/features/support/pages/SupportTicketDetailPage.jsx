import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getErrorMessage } from '../../../shared/api/client'
import {
  fetchAdminSupportTicket,
  replyAdminSupportTicket,
  updateAdminSupportTicketStatus,
} from '../api/api'
import {
  TICKET_STATUS_OPTIONS,
  TicketStatusBadge,
  formatTicketDate,
} from '../components/TicketStatusBadge'

export function SupportTicketDetailPage() {
  const { id } = useParams()
  const [ticket, setTicket] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusBusy, setStatusBusy] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [replyBusy, setReplyBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    if (!id) return
    let active = true
    setLoading(true)
    setError('')
    fetchAdminSupportTicket(id)
      .then((data) => {
        if (active) setTicket(data)
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, 'Ticket not found.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  async function handleStatusChange(nextStatus) {
    if (!ticket || statusBusy || nextStatus === ticket.status) return
    setStatusBusy(true)
    setActionError('')
    try {
      const updated = await updateAdminSupportTicketStatus(ticket.id, nextStatus)
      setTicket(updated)
    } catch (err) {
      setActionError(getErrorMessage(err, 'Could not update status.'))
    } finally {
      setStatusBusy(false)
    }
  }

  async function submitReply(nextStatus) {
    if (!ticket || replyBusy) return
    const trimmed = replyText.trim()
    if (!trimmed) {
      setActionError('Write a reply before sending.')
      return
    }
    setReplyBusy(true)
    setActionError('')
    try {
      const payload = nextStatus ? { body: trimmed, status: nextStatus } : { body: trimmed }
      const updated = await replyAdminSupportTicket(ticket.id, payload)
      setTicket(updated)
      setReplyText('')
    } catch (err) {
      setActionError(getErrorMessage(err, 'Could not send reply.'))
    } finally {
      setReplyBusy(false)
    }
  }

  if (loading) {
    return <p className="text-sm text-ink-muted">Loading ticket…</p>
  }

  if (error || !ticket) {
    return (
      <div className="space-y-3">
        <Link to="/support" className="text-sm font-medium text-brand hover:underline">
          ← Back to Support Tickets
        </Link>
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          {error || 'Ticket not found.'}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/support" className="text-xs font-medium text-brand hover:underline">
            ← Back to Support Tickets
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-ink">{ticket.number}</span>
            <TicketStatusBadge status={ticket.status} />
          </div>
          <h1 className="mt-1 text-xl font-bold text-ink">{ticket.subject}</h1>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
          Status
          <select
            value={ticket.status}
            disabled={statusBusy}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink outline-none focus:border-brand disabled:opacity-60"
          >
            {TICKET_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {actionError ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
          {actionError}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="space-y-3">
            {(ticket.messages || []).map((msg) => {
              const isAdmin = msg.sender_type === 'admin'
              return (
                <div
                  key={msg.id}
                  className={`rounded-lg border p-4 ${
                    isAdmin ? 'border-brand/30 bg-brand/5' : 'border-border bg-surface'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={`font-semibold ${isAdmin ? 'text-brand' : 'text-ink'}`}>
                      {msg.sender_name || (isAdmin ? 'Support' : ticket.name)}
                      <span className="ml-1.5 font-normal text-ink-muted">
                        ({isAdmin ? 'Admin' : 'Customer'})
                      </span>
                    </span>
                    <span className="text-ink-muted">{formatTicketDate(msg.created_at)}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                    {msg.body}
                  </p>
                </div>
              )
            })}
          </div>

          <div className="rounded-lg border border-border bg-surface p-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Reply to customer
              </span>
              <textarea
                rows={4}
                maxLength={4000}
                value={replyText}
                disabled={replyBusy}
                onChange={(e) => {
                  setReplyText(e.target.value)
                  if (actionError) setActionError('')
                }}
                placeholder="Write a reply…"
                className="w-full resize-y rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand disabled:opacity-60"
              />
            </label>
            {!ticket.user_id ? (
              <p className="mt-1.5 text-xs text-ink-muted">
                Guest ticket (no storefront account linked). Replies are stored here; contact them directly via email or phone if needed.
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={replyBusy}
                onClick={() => submitReply()}
                className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-ink-inverse hover:opacity-90 disabled:opacity-60"
              >
                {replyBusy ? 'Sending…' : 'Send reply'}
              </button>
              <button
                type="button"
                disabled={replyBusy}
                onClick={() => submitReply('resolved')}
                className="rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
              >
                Reply & mark resolved
              </button>
            </div>
          </div>
        </div>

        <aside className="space-y-3 rounded-lg border border-border bg-surface p-4 text-sm lg:self-start">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Ticket details
          </h2>
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-xs text-ink-muted">Customer</dt>
              <dd className="font-medium text-ink">{ticket.name}</dd>
            </div>
            {ticket.email ? (
              <div>
                <dt className="text-xs text-ink-muted">Email</dt>
                <dd className="break-all text-ink">{ticket.email}</dd>
              </div>
            ) : null}
            {ticket.phone ? (
              <div>
                <dt className="text-xs text-ink-muted">Phone</dt>
                <dd className="text-ink">{ticket.phone}</dd>
              </div>
            ) : null}
            {ticket.order_number ? (
              <div>
                <dt className="text-xs text-ink-muted">Order number</dt>
                <dd className="font-mono text-xs text-ink">{ticket.order_number}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs text-ink-muted">Account</dt>
              <dd>
                {ticket.user_id ? (
                  <Link
                    to={`/users/${ticket.user_id}`}
                    className="font-medium text-brand hover:underline"
                  >
                    User #{ticket.user_id}
                  </Link>
                ) : (
                  <span className="text-xs text-ink-muted">Guest submission</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Created</dt>
              <dd className="text-xs text-ink">{formatTicketDate(ticket.created_at)}</dd>
            </div>
            {ticket.resolved_at ? (
              <div>
                <dt className="text-xs text-ink-muted">Resolved</dt>
                <dd className="text-xs text-ink">{formatTicketDate(ticket.resolved_at)}</dd>
              </div>
            ) : null}
            {ticket.closed_at ? (
              <div>
                <dt className="text-xs text-ink-muted">Closed</dt>
                <dd className="text-xs text-ink">{formatTicketDate(ticket.closed_at)}</dd>
              </div>
            ) : null}
          </dl>
        </aside>
      </div>
    </div>
  )
}
