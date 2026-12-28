import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchOffers, offerAction } from '../api/api'
import { ACTIONS_BY_STATUS, ACTION_LABELS, STATUSES, bxgyRuleLabel, comboRuleLabel, discountLabel, formatIst } from '../components/labels'
import { OfferStatusBadge } from '../components/OfferStatusBadge'
import { getErrorMessage } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog'

const PAST = { duplicate: 'Duplicated', activate: 'Activated', pause: 'Paused', resume: 'Resumed', end: 'Ended' }
const selectClass = 'rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand'
const actionClass = 'rounded-md border border-border px-2 py-1 text-xs font-medium text-ink hover:border-brand hover:text-brand disabled:opacity-50'

export function OffersListPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const [ending, setEnding] = useState(null)
  const [notice, setNotice] = useState('')

  const filters = { q: q.trim(), status, type, page }
  const query = useQuery({
    queryKey: ['admin-offers', filters],
    queryFn: () => fetchOffers(filters),
    placeholderData: keepPreviousData,
  })
  const rows = query.data?.data ?? []
  const meta = query.data?.meta
  const types = meta?.types ?? []
  const typeLabel = (value) => types.find((t) => t.value === value)?.label ?? value

  const act = useMutation({
    mutationFn: ({ id, action }) => offerAction(id, action),
    onMutate: () => setNotice(''),
    onSuccess: (offer, { action }) => {
      setEnding(null)
      queryClient.invalidateQueries({ queryKey: ['admin-offers'] })
      queryClient.invalidateQueries({ queryKey: ['admin-offer', String(offer.id)] })
      if (action === 'duplicate') navigate(`/offers/${offer.id}`)
      else setNotice(`${PAST[action]}: ${offer.name}.`)
    },
    onError: () => setEnding(null),
  })

  const run = (offer, action) => (action === 'end' ? setEnding(offer) : act.mutate({ id: offer.id, action }))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Offers</h1>
          <p className="mt-1 text-sm text-ink-muted">Product discounts and category / brand sales. New offers are saved as drafts until activated. Times are IST.</p>
        </div>
        <Link to="/offers/new" className="rounded-md bg-cta px-4 py-2.5 text-sm font-semibold text-cta-foreground hover:bg-highlight-dark">
          New offer
        </Link>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-sm sm:flex-row sm:items-center">
        <input
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1) }}
          placeholder="Search offer name"
          maxLength={100}
          aria-label="Search offers"
          className={`${selectClass} w-full sm:max-w-sm`}
        />
        <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className={selectClass}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select aria-label="Type" value={type} onChange={(e) => { setType(e.target.value); setPage(1) }} className={selectClass}>
          <option value="">All types</option>
          {types.filter((t) => t.available).map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      {query.isError ? <Alert tone="error">{getErrorMessage(query.error)}</Alert> : null}
      {act.isError ? <Alert tone="error">{getErrorMessage(act.error)}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <div className="overflow-x-auto rounded-lg border border-border bg-surface shadow-sm">
        <table className="min-w-full divide-y divide-border text-sm">
          <thead className="bg-surface-muted text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <tr>
              <th className="px-4 py-3">Offer</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Starts (IST)</th>
              <th className="px-4 py-3">Ends (IST)</th>
              <th className="px-4 py-3 text-right">Targets</th>
              <th className="px-4 py-3 text-right">Orders</th>
              <th className="px-4 py-3 text-right">Priority</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {query.isPending ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-ink-muted">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-ink-muted">{q || status || type ? 'No offers match.' : 'No offers yet.'}</td></tr>
            ) : (
              rows.map((o) => (
                <tr key={o.id} className="hover:bg-brand/5">
                  <td className="px-4 py-3">
                    <Link to={`/offers/${o.id}`} className="font-medium text-ink hover:text-brand hover:underline">{o.name}</Link>
                    <p className="text-xs text-ink-muted">{typeLabel(o.type)} · {o.type === 'bulk_pricing' && o.bulk_tiers?.length ? o.bulk_tiers.length + (o.bulk_tiers.length === 1 ? ' tier from ' : ' tiers from ') + o.bulk_tiers[0].min_quantity + '+ units' : o.type === 'buy_x_get_y' ? bxgyRuleLabel(o.bxgy_rule) : o.type === 'combo' ? comboRuleLabel(o.combo_rule) : discountLabel(o)} · {o.applies_to === 'all' ? 'All products' : 'Selected targets'}{o.stock_cap != null ? ` · ${o.claimed_qty ?? 0}/${o.stock_cap} claimed (${o.claimed_percent ?? 0}%)` : ''}</p>
                  </td>
                  <td className="px-4 py-3"><OfferStatusBadge status={o.status} /></td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{o.starts_at ? formatIst(o.starts_at) : 'On activation'}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{o.ends_at ? formatIst(o.ends_at) : 'No end'}</td>
                  <td className="px-4 py-3 text-right text-ink-muted">{o.targets_count}</td>
                  <td className="px-4 py-3 text-right text-ink-muted">{o.orders_count}</td>
                  <td className="px-4 py-3 text-right text-ink-muted">{o.priority}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Link to={`/offers/${o.id}`} className={actionClass}>{o.status === 'ended' ? 'View' : 'Edit'}</Link>
                      <button type="button" disabled={act.isPending} onClick={() => run(o, 'duplicate')} className={actionClass}>Duplicate</button>
                      {ACTIONS_BY_STATUS[o.status]?.map((a) => (
                        <button
                          key={a}
                          type="button"
                          disabled={act.isPending}
                          onClick={() => run(o, a)}
                          className={a === 'end' ? `${actionClass} text-red-700 hover:border-red-400 hover:text-red-700` : actionClass}
                        >
                          {ACTION_LABELS[a]}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {meta ? (
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm text-ink-muted">
            <span>{meta.total} offers · page {meta.current_page} of {Math.max(meta.last_page, 1)}</span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-md border border-border px-3 py-1 disabled:opacity-50">Previous</button>
              <button type="button" disabled={page >= meta.last_page} onClick={() => setPage(page + 1)} className="rounded-md border border-border px-3 py-1 disabled:opacity-50">Next</button>
            </div>
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={Boolean(ending)}
        title="End this offer?"
        confirmLabel="End offer"
        tone="danger"
        busy={act.isPending}
        onConfirm={() => act.mutate({ id: ending.id, action: 'end' })}
        onCancel={() => setEnding(null)}
      >
        “{ending?.name}” stops applying and can’t be edited or restarted. You can duplicate it to make a new offer.
      </ConfirmDialog>
    </div>
  )
}
