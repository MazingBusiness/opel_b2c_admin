import { STATUSES } from './labels'

const tones = {
  draft: 'border-border bg-surface-muted text-ink-muted',
  scheduled: 'border-brand/30 bg-brand/5 text-brand-dark',
  live: 'border-success/30 bg-success/10 text-success',
  paused: 'border-amber-200 bg-amber-50 text-amber-700',
  ended: 'border-red-200 bg-red-50 text-red-700',
}

export function OfferStatusBadge({ status }) {
  return (
    <span className={['inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium', tones[status] ?? tones.draft].join(' ')}>
      {STATUSES.find((s) => s.value === status)?.label ?? status}
    </span>
  )
}
