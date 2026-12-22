import { useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { activateCouponBatch, couponAction, downloadCouponBatch, fetchCouponBatches, fetchCoupons } from '../api/api'
import { ACTIONS_BY_STATUS, ACTION_LABELS, STATUSES, discountLabel, formatIst } from '../../offers/components/labels'
import { OfferStatusBadge } from '../../offers/components/OfferStatusBadge'
import { CouponBatchGenerator } from './CouponBatchGenerator'
import { getErrorMessage } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog'

const PAST = { activate: 'Activated', pause: 'Paused', resume: 'Resumed', end: 'Ended' }
const selectClass = 'rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand'
const actionClass = 'rounded-md border border-border px-2 py-1 text-xs font-medium text-ink hover:border-brand hover:text-brand disabled:opacity-50'
const tabClass = (on) => ['rounded-md px-3 py-1.5 text-sm font-medium', on ? 'bg-brand text-ink-inverse' : 'border border-border text-ink-muted hover:text-brand'].join(' ')

export function CouponsPage() {
  const [tab, setTab] = useState('coupons')
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Coupons</h1>
          <p className="mt-1 text-sm text-ink-muted">Coupon codes and batches of single-use codes. New coupons are saved as drafts until activated. Times are IST.</p>
        </div>
        {tab === 'coupons' ? (
          <Link to="/coupons/new" className="rounded-md bg-cta px-4 py-2.5 text-sm font-semibold text-cta-foreground hover:bg-highlight-dark">New coupon</Link>
        ) : null}
      </div>
      <div className="flex gap-2" role="tablist">
        {[['coupons', 'Coupons'], ['batches', 'Batches'], ['usage', 'Usage']].map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={tabClass(tab === k)}>{label}</button>
        ))}
      </div>
      {tab === 'coupons' ? <CouponList /> : null}
      {tab === 'batches' ? <BatchesTab /> : null}
      {tab === 'usage' ? (
        <div className="rounded-lg border border-dashed border-border bg-surface p-10 text-center text-sm text-ink-muted">
          Coupon usage will appear here once coupons can be applied at checkout.
        </div>
      ) : null}
    </div>
  )
}

function CouponList() {
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [ending, setEnding] = useState(null)
  const [notice, setNotice] = useState('')
  const filters = { q: q.trim(), status, page }
  const query = useQuery({ queryKey: ['admin-coupons', filters], queryFn: () => fetchCoupons(filters), placeholderData: keepPreviousData })
  const rows = query.data?.data ?? []
  const meta = query.data?.meta

  const act = useMutation({
    mutationFn: ({ id, action }) => couponAction(id, action),
    onMutate: () => setNotice(''),
    onSuccess: (c, { action }) => {
      setEnding(null)
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] })
      setNotice(PAST[action] + ': ' + c.code + '.')
    },
    onError: () => setEnding(null),
  })
  const run = (c, action) => (action === 'end' ? setEnding(c) : act.mutate({ id: c.id, action }))

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-sm sm:flex-row sm:items-center">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="Search code or name" maxLength={100} aria-label="Search coupons" className={selectClass + ' w-full sm:max-w-sm'} />
        <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className={selectClass}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>
      {query.isError ? <Alert tone="error">{getErrorMessage(query.error)}</Alert> : null}
      {act.isError ? <Alert tone="error">{getErrorMessage(act.error)}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      <div className="overflow-x-auto rounded-lg border border-border bg-surface shadow-sm">
        <table className="min-w-full divide-y divide-border text-sm">
          <thead className="bg-surface-muted text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Starts (IST)</th>
              <th className="px-4 py-3">Ends (IST)</th>
              <th className="px-4 py-3 text-right">Usage limit</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {query.isPending ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-ink-muted">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-ink-muted">{q || status ? 'No coupons match.' : 'No coupons yet.'}</td></tr>
            ) : rows.map((c) => (
              <tr key={c.id} className="hover:bg-brand/5">
                <td className="px-4 py-3">
                  <Link to={'/coupons/' + c.id} className="font-mono font-medium text-ink hover:text-brand hover:underline">{c.code}</Link>
                  <p className="text-xs text-ink-muted">{c.name} · {discountLabel(c)}{c.batch_id ? ' · batch #' + c.batch_id : ''}</p>
                </td>
                <td className="px-4 py-3"><OfferStatusBadge status={c.status} /></td>
                <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{c.starts_at ? formatIst(c.starts_at) : 'On activation'}</td>
                <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{c.ends_at ? formatIst(c.ends_at) : 'No end'}</td>
                <td className="px-4 py-3 text-right text-ink-muted">{c.single_use ? 'Single use' : (c.total_usage_limit ?? 'Unlimited')}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Link to={'/coupons/' + c.id} className={actionClass}>{c.status === 'ended' ? 'View' : 'Edit'}</Link>
                    {ACTIONS_BY_STATUS[c.status]?.filter((a) => a !== 'duplicate').map((a) => (
                      <button key={a} type="button" disabled={act.isPending} onClick={() => run(c, a)} className={a === 'end' ? actionClass + ' text-red-700' : actionClass}>
                        {ACTION_LABELS[a]}
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {meta ? (
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm text-ink-muted">
            <span>{meta.total} coupons · page {meta.current_page} of {Math.max(meta.last_page, 1)}</span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-md border border-border px-3 py-1 disabled:opacity-50">Previous</button>
              <button type="button" disabled={page >= meta.last_page} onClick={() => setPage(page + 1)} className="rounded-md border border-border px-3 py-1 disabled:opacity-50">Next</button>
            </div>
          </div>
        ) : null}
      </div>
      <ConfirmDialog open={Boolean(ending)} title="End this coupon?" confirmLabel="End coupon" tone="danger" busy={act.isPending}
        onConfirm={() => act.mutate({ id: ending.id, action: 'end' })} onCancel={() => setEnding(null)}>
        “{ending?.code}” stops working and can’t be edited or restarted.
      </ConfirmDialog>
    </div>
  )
}

function BatchesTab() {
  const queryClient = useQueryClient()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [activating, setActivating] = useState(null)
  const batches = useQuery({ queryKey: ['admin-coupon-batches'], queryFn: fetchCouponBatches })
  const download = useMutation({
    mutationFn: (id) => downloadCouponBatch(id),
    onMutate: () => setError(''),
    onError: () => setError('Could not download the CSV.'),
  })
  const activate = useMutation({
    mutationFn: (id) => activateCouponBatch(id),
    onMutate: () => { setError(''); setNotice('') },
    onSuccess: (b) => {
      setActivating(null)
      setNotice('Activated ' + b.activated + ' codes in batch #' + b.id + '.')
      queryClient.invalidateQueries({ queryKey: ['admin-coupon-batches'] })
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] })
    },
    onError: (err) => { setActivating(null); setError(getErrorMessage(err)) },
  })
  return (
    <div className="space-y-4">
      <CouponBatchGenerator onCreated={() => {
        queryClient.invalidateQueries({ queryKey: ['admin-coupon-batches'] })
        queryClient.invalidateQueries({ queryKey: ['admin-coupons'] })
      }} />
      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      <div className="overflow-x-auto rounded-lg border border-border bg-surface shadow-sm">
        <table className="min-w-full divide-y divide-border text-sm">
          <thead className="bg-surface-muted text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <tr><th className="px-4 py-3">Batch</th><th className="px-4 py-3 text-right">Codes</th><th className="px-4 py-3">Created (IST)</th><th className="px-4 py-3">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(batches.data ?? []).length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-ink-muted">{batches.isPending ? 'Loading…' : 'No batches yet.'}</td></tr>
            ) : batches.data.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3 text-ink">#{b.id} · {b.name}</td>
                <td className="px-4 py-3 text-right text-ink-muted">{b.quantity}</td>
                <td className="px-4 py-3 text-ink-muted">{formatIst(b.created_at)}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" disabled={download.isPending} onClick={() => download.mutate(b.id)} className={actionClass}>Download CSV</button>
                    {b.drafts > 0 ? <button type="button" disabled={activate.isPending} onClick={() => setActivating(b)} className={actionClass}>Activate {b.drafts} drafts</button> : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ConfirmDialog open={Boolean(activating)} title="Activate the whole batch?" confirmLabel="Activate all" busy={activate.isPending}
        onConfirm={() => activate.mutate(activating.id)} onCancel={() => setActivating(null)}>
        All {activating?.drafts} draft codes in “{activating?.name}” become live (or scheduled, if they have a start date) right away.
      </ConfirmDialog>
    </div>
  )
}
