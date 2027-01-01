export const TICKET_STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
]

const STATUS_META = {
  open: { label: 'Open', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  in_progress: { label: 'In progress', className: 'border-blue-200 bg-blue-50 text-blue-800' },
  resolved: { label: 'Resolved', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  closed: { label: 'Closed', className: 'border-border bg-surface-muted text-ink-muted' },
}

export function formatTicketDate(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return '—'
  }
}

export function TicketStatusBadge({ status }) {
  const meta = STATUS_META[status] ?? {
    label: status || 'Open',
    className: 'border-border bg-surface-muted text-ink-muted',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.className}`}
    >
      {meta.label}
    </span>
  )
}
