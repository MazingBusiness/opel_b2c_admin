import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getErrorMessage } from '../../../shared/api/client'
import { createShippingQuote, fetchShippingQuotes } from '../api/api'
import { formatDateTime, formatMoney } from '../utils'

const inputClass =
  'w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none'

/** @param {number | null | undefined} grams */
function formatKg(grams) {
  if (grams == null) return '—'
  return `${(grams / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 })} kg`
}

/** @param {string} value */
function toInt(value) {
  const n = Number.parseInt(value, 10)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** @param {{ quote: import('../api/api').ShippingQuote, latest?: boolean }} props */
function QuoteRow({ quote, latest = false }) {
  const box = quote.length_cm ? ` · box ${quote.length_cm}×${quote.breadth_cm}×${quote.height_cm} cm` : ''
  return (
    <div className={latest ? 'rounded-md border border-border p-3' : 'py-2'}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className={latest ? 'text-sm font-semibold text-ink' : 'text-sm text-ink'}>
          {quote.branch_name} → {quote.destination_pincode}
          <span className="ml-2 text-xs font-normal capitalize text-ink-muted">
            {quote.mode} · {quote.payment_type === 'cod' ? `COD ${formatMoney(quote.cod_amount)}` : 'Prepaid'}
          </span>
        </p>
        <p className={latest ? 'text-base font-semibold text-ink' : 'text-sm font-medium text-ink'}>
          {formatMoney(quote.total_amount)}
        </p>
      </div>
      <p className="mt-1 text-xs text-ink-muted">
        {formatKg(quote.weight_grams)}
        {box}
        {quote.chargeable_grams > quote.weight_grams ? ` · billed as ${formatKg(quote.chargeable_grams)} (volumetric)` : ''}
        {` · ${formatMoney(quote.gross_amount)} + GST ${formatMoney(quote.gst_amount)}`}
        {quote.zone ? ` · zone ${quote.zone}` : ''}
      </p>
      <p className="mt-0.5 text-[11px] text-ink-muted">
        From {quote.origin_pincode} · {quote.admin ?? 'Unknown'} · {formatDateTime(quote.created_at)}
      </p>
    </div>
  )
}

/**
 * @param {{
 *   open: boolean,
 *   number: string,
 *   branches: import('../api/api').ShippingQuoteBranch[],
 *   paymentMethod: string,
 *   pincode: string,
 *   onClose: () => void,
 * }} props
 */
function QuoteDialog({ open, number, branches, paymentMethod, pincode, onClose }) {
  const queryClient = useQueryClient()
  const [branch, setBranch] = useState('')
  const [grams, setGrams] = useState('')
  const [mode, setMode] = useState(/** @type {'surface' | 'express'} */ ('surface'))
  const [box, setBox] = useState({ length: '', breadth: '', height: '' })
  const [result, setResult] = useState(/** @type {import('../api/api').ShippingQuote | null} */ (null))

  const mutation = useMutation({
    mutationFn: (/** @type {Parameters<typeof createShippingQuote>[1]} */ body) => createShippingQuote(number, body),
    onSuccess: (res) => {
      setResult(res.data)
      queryClient.invalidateQueries({ queryKey: ['admin-order-shipping-quotes', number] })
    },
  })

  useEffect(() => {
    if (!open) return
    setBranch(branches[0]?.code ?? '')
    setResult(null)
    mutation.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    function onKey(event) {
      if (event.key === 'Escape' && !mutation.isPending) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, mutation.isPending, onClose])

  if (!open) return null

  const selected = branches.find((b) => b.code === branch)
  const weight = toInt(grams)
  const dims = [toInt(box.length), toInt(box.breadth), toInt(box.height)]
  const anyDim = Object.values(box).some((v) => v !== '')
  const boxOk = !anyDim || dims.every((d) => d !== null && d <= 300)
  const canSubmit = !!selected && weight !== null && weight <= 50000 && boxOk && !mutation.isPending

  function submit(event) {
    event.preventDefault()
    if (!canSubmit) return
    setResult(null)
    mutation.mutate({
      branch,
      weight_grams: /** @type {number} */ (weight),
      mode,
      ...(anyDim ? { length_cm: dims[0], breadth_cm: dims[1], height_cm: dims[2] } : {}),
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" aria-hidden onClick={() => !mutation.isPending && onClose()} />
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="shipping-quote-title"
        onSubmit={submit}
        className="relative w-full max-w-lg rounded-lg border border-border bg-surface p-5 shadow-lg sm:p-6"
      >
        <h2 id="shipping-quote-title" className="text-base font-semibold text-ink">
          Calculate shipping cost
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Delhivery quote to {pincode}, {paymentMethod === 'cod' ? 'cash on delivery' : 'prepaid'}. Internal only — the
          order total does not change.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">Warehouse</span>
            <select className={inputClass} value={branch} onChange={(e) => setBranch(e.target.value)}>
              {branches.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name} ({b.pincode}{b.pincode_placeholder ? ', placeholder' : ''})
                </option>
              ))}
            </select>
            {selected?.pincode_placeholder ? (
              <span className="mt-1 block text-[11px] font-medium text-amber-700">
                Placeholder pincode — real warehouse pincode not set yet
              </span>
            ) : null}
            {selected && paymentMethod === 'cod' ? (
              <span className="mt-1 block text-[11px] text-ink-muted">COD to collect {formatMoney(selected.value)}</span>
            ) : null}
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">Mode</span>
            <select className={inputClass} value={mode} onChange={(e) => setMode(/** @type {any} */ (e.target.value))}>
              <option value="surface">Surface</option>
              <option value="express">Express</option>
            </select>
          </label>
          <label className="block text-sm sm:col-span-2">
            <span className="mb-1 block font-medium text-ink">Weight (grams)</span>
            <input
              className={inputClass}
              inputMode="numeric"
              placeholder="e.g. 2500"
              value={grams}
              onChange={(e) => setGrams(e.target.value.replace(/\D/g, ''))}
              autoFocus
            />
          </label>
          <div className="sm:col-span-2">
            <span className="mb-1 block text-sm font-medium text-ink">
              Box size (cm) <span className="font-normal text-ink-muted">— optional, for volumetric weight</span>
            </span>
            <div className="grid grid-cols-3 gap-2">
              {/** @type {const} */ (['length', 'breadth', 'height']).map((k) => (
                <input
                  key={k}
                  className={inputClass}
                  inputMode="numeric"
                  placeholder={k[0].toUpperCase() + k.slice(1)}
                  value={box[k]}
                  onChange={(e) => setBox((prev) => ({ ...prev, [k]: e.target.value.replace(/\D/g, '') }))}
                />
              ))}
            </div>
            {!boxOk ? <p className="mt-1 text-xs text-red-700">Fill all three sides (1–300 cm) or leave them empty.</p> : null}
          </div>
        </div>

        {mutation.isError ? (
          <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {getErrorMessage(mutation.error)}
          </p>
        ) : null}
        {result ? (
          <div className="mt-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-muted">Saved quote</p>
            <QuoteRow quote={result} latest />
          </div>
        ) : null}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            className="inline-flex items-center rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-brand hover:text-brand disabled:opacity-50"
          >
            {result ? 'Done' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex items-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending ? 'Calculating…' : result ? 'Calculate again' : 'Calculate'}
          </button>
        </div>
      </form>
    </div>
  )
}

/** @param {{ number: string, paymentMethod: string, pincode: string }} props */
export function ShippingCostPanel({ number, paymentMethod, pincode }) {
  const [open, setOpen] = useState(false)
  const query = useQuery({
    queryKey: ['admin-order-shipping-quotes', number],
    queryFn: () => fetchShippingQuotes(number),
  })
  const quotes = query.data?.data ?? []
  const branches = query.data?.branches ?? []

  /** @type {Map<string, import('../api/api').ShippingQuote>} */
  const latestByBranch = new Map()
  for (const q of quotes) if (!latestByBranch.has(q.branch)) latestByBranch.set(q.branch, q)
  const latestIds = new Set([...latestByBranch.values()].map((q) => q.id))
  const older = quotes.filter((q) => !latestIds.has(q.id))

  return (
    <section className="rounded-lg border border-border bg-surface p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-ink">Shipping cost</h2>
          <p className="mt-1 text-sm text-ink-muted">Delhivery quotes per warehouse. Internal — not added to the order.</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={!branches.length}
          className="shrink-0 rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-dark disabled:opacity-50"
        >
          Calculate shipping
        </button>
      </div>
      <div className="mt-5 space-y-3">
        {query.isLoading ? <p className="text-sm text-ink-muted">Loading…</p> : null}
        {query.isError ? <p className="text-sm text-red-700">{getErrorMessage(query.error)}</p> : null}
        {!query.isLoading && !query.isError && !quotes.length ? (
          <p className="text-sm text-ink-muted">No quotes yet.</p>
        ) : null}
        {[...latestByBranch.values()].map((q) => (
          <QuoteRow key={q.id} quote={q} latest />
        ))}
        {older.length ? (
          <details className="text-sm">
            <summary className="cursor-pointer text-ink-muted">Earlier quotes ({older.length})</summary>
            <div className="mt-2 divide-y divide-border">
              {older.map((q) => (
                <QuoteRow key={q.id} quote={q} />
              ))}
            </div>
          </details>
        ) : null}
      </div>
      <QuoteDialog
        open={open}
        number={number}
        branches={branches}
        paymentMethod={paymentMethod}
        pincode={pincode}
        onClose={() => setOpen(false)}
      />
    </section>
  )
}
