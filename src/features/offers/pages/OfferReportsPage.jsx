import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchOfferReports } from '../api/api'
import { OfferStatusBadge } from '../components/OfferStatusBadge'
import { getErrorMessage } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'

const inputClass = 'rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand'

const OFFER_TYPES = [
  ['', 'All offer types'],
  ['product_discount', 'Product discount'],
  ['category_brand_sale', 'Category / brand sale'],
  ['deal_of_the_day', 'Deal of the Day'],
  ['bulk_pricing', 'Bulk pricing'],
  ['cart_value', 'Cart value'],
  ['buy_x_get_y', 'Buy X Get Y'],
  ['combo', 'Combo'],
]

const TYPE_LABELS = Object.fromEntries(OFFER_TYPES.filter(([k]) => k))
const typeLabel = (t) => TYPE_LABELS[t] ?? (t === 'product' ? 'Product offer' : t)

const SCOPES = [
  ['valid', 'Confirmed orders (excl. cancelled / unpaid link)'],
  ['paid', 'Paid orders only'],
  ['delivered', 'Delivered orders only'],
]

function istDateOffset(daysAgo = 0) {
  const d = new Date(Date.now() - daysAgo * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

function formatInr(amount) {
  return `₹${Number(amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function KpiCard({ label, value, hint }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  )
}

export function OfferReportsPage() {
  const [from, setFrom] = useState(() => istDateOffset(29))
  const [to, setTo] = useState(() => istDateOffset(0))
  const [type, setType] = useState('')
  const [scope, setScope] = useState('valid')
  const [sortBy, setSortBy] = useState('revenue')

  const filters = { from, to, type, scope }
  const { data, isPending, isFetching, error } = useQuery({
    queryKey: ['admin', 'offers', 'reports', filters],
    queryFn: () => fetchOfferReports(filters),
    placeholderData: keepPreviousData,
  })

  const sortedOffers = useMemo(() => {
    const list = [...(data?.offers ?? [])]
    if (sortBy === 'orders') list.sort((a, b) => b.orders_count - a.orders_count || b.revenue - a.revenue)
    else if (sortBy === 'discount') list.sort((a, b) => b.total_discount - a.total_discount || b.revenue - a.revenue)
    else list.sort((a, b) => b.revenue - a.revenue || b.total_discount - a.total_discount)
    return list
  }, [data?.offers, sortBy])

  const setPreset = (days) => {
    setFrom(istDateOffset(days - 1))
    setTo(istDateOffset(0))
  }

  const summary = data?.summary
  const couponSummary = data?.coupon_summary
  const coupons = data?.coupons ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Offer Reports</h1>
          <p className="mt-1 text-sm text-ink-muted">Performance computed from recorded order discounts. Top-level order and revenue totals deduplicate multi-offer orders.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setPreset(7)} className="rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-ink hover:border-brand hover:text-brand">7d</button>
          <button type="button" onClick={() => setPreset(30)} className="rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-ink hover:border-brand hover:text-brand">30d</button>
          <button type="button" onClick={() => setPreset(90)} className="rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-ink hover:border-brand hover:text-brand">90d</button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4 shadow-sm">
        <div>
          <label htmlFor="rep-from" className="block text-xs font-medium text-ink-muted">From (IST)</label>
          <input id="rep-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={`mt-1 ${inputClass}`} />
        </div>
        <div>
          <label htmlFor="rep-to" className="block text-xs font-medium text-ink-muted">To (IST)</label>
          <input id="rep-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={`mt-1 ${inputClass}`} />
        </div>
        <div>
          <label htmlFor="rep-type" className="block text-xs font-medium text-ink-muted">Offer type</label>
          <select id="rep-type" value={type} onChange={(e) => setType(e.target.value)} className={`mt-1 ${inputClass}`}>
            {OFFER_TYPES.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="rep-scope" className="block text-xs font-medium text-ink-muted">Order scope</label>
          <select id="rep-scope" value={scope} onChange={(e) => setScope(e.target.value)} className={`mt-1 ${inputClass}`}>
            {SCOPES.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="rep-sort" className="block text-xs font-medium text-ink-muted">Sort offers by</label>
          <select id="rep-sort" value={sortBy} onChange={(e) => setSortBy(e.target.value)} className={`mt-1 ${inputClass}`}>
            <option value="revenue">Revenue</option>
            <option value="orders">Orders</option>
            <option value="discount">Total discount</option>
          </select>
        </div>
        {isFetching ? <span className="pb-2 text-xs text-ink-muted">Updating…</span> : null}
      </div>

      {error ? <Alert tone="error">{getErrorMessage(error)}</Alert> : null}

      {isPending && !data ? (
        <p className="text-sm text-ink-muted">Loading report…</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Orders with offers" value={summary?.orders_count ?? 0} hint={`${summary?.offers_count ?? 0} offers with orders`} />
            <KpiCard label="Offer order revenue" value={formatInr(summary?.revenue)} hint="Distinct order grand totals" />
            <KpiCard label="Total offer discount" value={formatInr(summary?.total_discount)} hint="Product + cart + BXGY + combo" />
            <KpiCard label="Avg discount / order" value={formatInr(summary?.avg_discount)} />
          </div>

          <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
            <div className="border-b border-border px-4 py-3">
              <h2 className="text-base font-semibold text-ink">Offer performance</h2>
            </div>
            {sortedOffers.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted">No orders with matching offers in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-border text-sm">
                  <thead className="bg-surface-muted/50 text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    <tr>
                      <th className="px-4 py-3">Offer</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Orders</th>
                      <th className="px-4 py-3 text-right">Order revenue</th>
                      <th className="px-4 py-3 text-right">Total discount</th>
                      <th className="px-4 py-3 text-right">Avg / order</th>
                      <th className="px-4 py-3 text-right">Stock cap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sortedOffers.map((row, i) => (
                      <tr key={row.offer_id ?? `deleted-${row.type}-${row.name}-${i}`} className="hover:bg-surface-muted/30">
                        <td className="px-4 py-3">
                          {row.offer_id ? (
                            <Link to={`/offers/${row.offer_id}`} className="font-medium text-ink hover:text-brand">{row.name}</Link>
                          ) : (
                            <span className="font-medium text-ink-muted">{row.name} <span className="text-xs">(Deleted)</span></span>
                          )}
                          {row.item_revenue != null ? (
                            <p className="text-xs text-ink-muted">Item revenue: {formatInr(row.item_revenue)} · {row.units} units</p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-ink-muted">{typeLabel(row.type)}</td>
                        <td className="px-4 py-3">
                          {row.deleted ? (
                            <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-medium text-ink-muted">Deleted</span>
                          ) : (
                            <OfferStatusBadge status={row.status} />
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-ink">{row.orders_count}</td>
                        <td className="px-4 py-3 text-right font-medium text-ink">{formatInr(row.revenue)}</td>
                        <td className="px-4 py-3 text-right font-medium text-ink">{formatInr(row.total_discount)}</td>
                        <td className="px-4 py-3 text-right text-ink-muted">{formatInr(row.avg_discount)}</td>
                        <td className="px-4 py-3 text-right text-xs text-ink-muted">
                          {row.stock_cap != null ? `${row.claimed_qty}/${row.stock_cap} (${row.claimed_percent}%)` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <h2 className="text-base font-semibold text-ink">Coupon performance</h2>
              <p className="text-xs text-ink-muted">
                {couponSummary?.orders_count ?? 0} orders · {formatInr(couponSummary?.revenue)} revenue · {formatInr(couponSummary?.total_discount)} discount
              </p>
            </div>
            {coupons.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted">No orders with coupons in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-border text-sm">
                  <thead className="bg-surface-muted/50 text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3 text-right">Orders</th>
                      <th className="px-4 py-3 text-right">Order revenue</th>
                      <th className="px-4 py-3 text-right">Total discount</th>
                      <th className="px-4 py-3 text-right">Avg / order</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {coupons.map((c, i) => (
                      <tr key={c.coupon_id ?? `deleted-coupon-${c.code}-${i}`} className="hover:bg-surface-muted/30">
                        <td className="px-4 py-3 font-mono font-medium text-ink">
                          {c.coupon_id ? (
                            <Link to={`/coupons/${c.coupon_id}`} className="hover:text-brand">{c.code}</Link>
                          ) : (
                            <span className="text-ink-muted">{c.code} <span className="font-sans text-xs">(Deleted)</span></span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-ink">{c.orders_count}</td>
                        <td className="px-4 py-3 text-right font-medium text-ink">{formatInr(c.revenue)}</td>
                        <td className="px-4 py-3 text-right font-medium text-ink">{formatInr(c.total_discount)}</td>
                        <td className="px-4 py-3 text-right text-ink-muted">{formatInr(c.avg_discount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
