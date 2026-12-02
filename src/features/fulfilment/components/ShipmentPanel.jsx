import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getErrorMessage } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'
import { cancelShipment, checkShipment, createShipment, fetchShipmentLabel, fetchShipments, refreshShipmentTracking, requestPickup } from '../api'
import { Btn, Card, Pill, branchLabel, formatDate } from './ui'

const inputClass =
  'w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none'

const SHIPMENT_STATUS = {
  pending: { label: 'Booking…', tone: 'warn' },
  created: { label: 'Booked', tone: 'success' },
  needs_check: { label: 'Needs check', tone: 'danger' },
  failed: { label: 'Not booked', tone: 'muted' },
  cancelled: { label: 'Cancelled', tone: 'muted' },
}

const TRACKING_STATUS = {
  booked: { label: 'Booked', tone: 'muted' },
  picked_up: { label: 'Picked up', tone: 'success' },
  in_transit: { label: 'In transit', tone: 'success' },
  out_for_delivery: { label: 'Out for delivery', tone: 'success' },
  delivered: { label: 'Delivered', tone: 'success' },
  rto: { label: 'RTO', tone: 'danger' },
  undelivered: { label: 'Delivery attempted', tone: 'warn' },
}

function formatWhen(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

const toInt = (v) => {
  const n = Number.parseInt(v, 10)
  return Number.isFinite(n) && n > 0 ? n : null
}
const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

function Modal({ title, onClose, busy, onSubmit, children, error, submitLabel }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" aria-hidden onClick={() => !busy && onClose()} />
      <form
        role="dialog"
        aria-modal="true"
        onSubmit={onSubmit}
        className="relative w-full max-w-lg rounded-lg border border-border bg-surface p-5 shadow-lg sm:p-6"
      >
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {children}
        {error ? (
          <div className="mt-4">
            <Alert tone="error">{error}</Alert>
          </div>
        ) : null}
        <div className="mt-6 flex justify-end gap-2">
          <Btn variant="outline" onClick={onClose} disabled={busy}>
            Close
          </Btn>
          <Btn type="submit" disabled={busy}>
            {busy ? 'Working…' : submitLabel}
          </Btn>
        </div>
      </form>
    </div>
  )
}

function CreateDialog({ invoiceId, onClose, onDone }) {
  const [mode, setMode] = useState('surface')
  const [grams, setGrams] = useState('')
  const [dims, setDims] = useState(['', '', ''])
  const [formError, setFormError] = useState('')
  const mutation = useMutation({ mutationFn: createShipment, onSuccess: onDone })

  function submit(e) {
    e.preventDefault()
    const weight = toInt(grams)
    const sides = dims.map(toInt)
    const anyDim = dims.some((d) => d !== '')
    if (!weight || weight > 50000) return setFormError('Enter the packed weight in grams (1 to 50,000).')
    if (anyDim && sides.some((s) => !s || s > 300)) return setFormError('Fill all three box sides in cm (1 to 300), or leave all empty.')
    setFormError('')
    mutation.mutate({
      invoiceId,
      mode,
      weight_grams: weight,
      ...(anyDim ? { length_cm: sides[0], breadth_cm: sides[1], height_cm: sides[2] } : {}),
    })
  }

  return (
    <Modal
      title="Create Delhivery shipment"
      onClose={onClose}
      busy={mutation.isPending}
      onSubmit={submit}
      submitLabel="Book shipment"
      error={formError || (mutation.isError ? getErrorMessage(mutation.error) : '')}
    >
      <p className="mt-1 text-sm text-ink-muted">
        Books one box for this invoice with Delhivery. The order is marked shipped when Delhivery reports a pickup scan.
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Mode</span>
          <select className={inputClass} value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="surface">Surface</option>
            <option value="express">Express</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Packed weight (grams)</span>
          <input className={inputClass} inputMode="numeric" value={grams} onChange={(e) => setGrams(e.target.value)} autoFocus />
        </label>
      </div>
      <fieldset className="mt-4">
        <legend className="mb-1 text-sm font-medium text-ink">Box size in cm (optional)</legend>
        <div className="grid grid-cols-3 gap-2">
          {['Length', 'Breadth', 'Height'].map((label, i) => (
            <input
              key={label}
              aria-label={label}
              placeholder={label}
              inputMode="numeric"
              className={inputClass}
              value={dims[i]}
              onChange={(e) => setDims(dims.map((d, j) => (j === i ? e.target.value : d)))}
            />
          ))}
        </div>
      </fieldset>
    </Modal>
  )
}

function PickupDialog({ branch, onClose }) {
  const today = new Date().toLocaleDateString('en-CA')
  const [date, setDate] = useState(today)
  const [time, setTime] = useState('14:00')
  const [count, setCount] = useState('1')
  const mutation = useMutation({ mutationFn: requestPickup })

  function submit(e) {
    e.preventDefault()
    mutation.mutate({ branch, pickup_date: date, pickup_time: time, package_count: toInt(count) ?? 1 })
  }

  return (
    <Modal
      title={`Request pickup · ${branchLabel(branch)}`}
      onClose={onClose}
      busy={mutation.isPending}
      onSubmit={submit}
      submitLabel={mutation.isSuccess ? 'Request again' : 'Request pickup'}
      error={mutation.isError ? getErrorMessage(mutation.error) : ''}
    >
      <p className="mt-1 text-sm text-ink-muted">Asks Delhivery to collect today&apos;s booked parcels from this warehouse.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Date</span>
          <input type="date" min={today} className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Time</span>
          <input type="time" className={inputClass} value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Parcels</span>
          <input inputMode="numeric" className={inputClass} value={count} onChange={(e) => setCount(e.target.value)} />
        </label>
      </div>
      {mutation.isSuccess ? (
        <div className="mt-4">
          <Alert tone="success">Pickup requested. Delhivery pickup id {mutation.data.delhivery_pickup_id}.</Alert>
        </div>
      ) : null}
    </Modal>
  )
}

function ShipmentRow({ s, onChanged }) {
  const [error, setError] = useState('')
  const opts = { onSuccess: onChanged, onError: (e) => setError(getErrorMessage(e)), onMutate: () => setError('') }
  const check = useMutation({ mutationFn: () => checkShipment(s.id), ...opts })
  const cancel = useMutation({ mutationFn: () => cancelShipment(s.id), ...opts })
  const label = useMutation({ mutationFn: () => fetchShipmentLabel(s.id), onError: opts.onError, onMutate: opts.onMutate })
  const refresh = useMutation({ mutationFn: () => refreshShipmentTracking(s.id), ...opts })
  const status = SHIPMENT_STATUS[s.status] ?? { label: s.status, tone: 'muted' }
  const tracking = s.tracking_status ? (TRACKING_STATUS[s.tracking_status] ?? { label: s.tracking_status, tone: 'muted' }) : null
  const canCancel = s.status === 'created' && (s.tracking_status ?? 'booked') === 'booked'
  const busy = check.isPending || cancel.isPending || label.isPending || refresh.isPending

  async function openLabel() {
    const tab = window.open('', '_blank')
    try {
      const url = await label.mutateAsync()
      if (tab) tab.location.href = url
      else window.location.href = url
    } catch {
      tab?.close()
    }
  }

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Pill tone={status.tone}>{status.label}</Pill>
          {tracking && s.status === 'created' ? <Pill tone={tracking.tone}>{tracking.label}</Pill> : null}
          <span className="font-semibold text-ink">{s.waybill ? `AWB ${s.waybill}` : s.reference}</span>
          <span className="text-ink-muted">
            · {s.payment_mode === 'COD' ? `COD ${rupees(s.cod_amount)}` : 'Prepaid'} · <span className="capitalize">{s.mode}</span> ·{' '}
            {(s.weight_grams / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 })} kg
            {s.box ? ` · ${s.box.length_cm}×${s.box.breadth_cm}×${s.box.height_cm} cm` : ''}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {s.status === 'created' && s.waybill ? (
            <>
              <Btn variant="outline" onClick={() => refresh.mutate()} disabled={busy}>
                {refresh.isPending ? 'Refreshing…' : 'Refresh tracking'}
              </Btn>
              <Btn variant="outline" onClick={openLabel} disabled={busy}>
                {label.isPending ? 'Fetching…' : 'Label'}
              </Btn>
              {canCancel ? (
                <Btn
                  variant="danger"
                  disabled={busy}
                  onClick={() => window.confirm(`Cancel AWB ${s.waybill} with Delhivery?`) && cancel.mutate()}
                >
                  {cancel.isPending ? 'Cancelling…' : 'Cancel'}
                </Btn>
              ) : null}
            </>
          ) : null}
          {s.status === 'pending' || s.status === 'needs_check' ? (
            <Btn variant="outline" onClick={() => check.mutate()} disabled={busy}>
              {check.isPending ? 'Checking…' : 'Check with Delhivery'}
            </Btn>
          ) : null}
        </div>
      </div>
      <p className="mt-1 text-xs text-ink-muted">
        {s.created_by ?? 'Admin'} · {formatDate(s.created_at)}
        {s.cancelled_at ? ` · cancelled by ${s.cancelled_by ?? 'admin'} ${formatDate(s.cancelled_at)}` : ''}
        {s.error ? ` · ${s.error}` : ''}
        {s.location ? ` · ${s.location}` : ''}
        {s.expected_delivery_date ? ` · expected ${s.expected_delivery_date}` : ''}
        {s.last_checked_at ? ` · last checked ${formatWhen(s.last_checked_at)}` : ''}
        {s.tracking_stale ? ' · polling stopped (no scan in 30 days)' : ''}
        {s.tracking_error ? ` · ${s.tracking_error}` : ''}
        {s.tracking_url ? (
          <>
            {' · '}
            <a href={s.tracking_url} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">
              Track on Delhivery
            </a>
          </>
        ) : null}
      </p>
      {Array.isArray(s.events) && s.events.length > 0 ? (
        <ol className="mt-2 space-y-1 border-l border-border pl-3">
          {s.events.map((event, i) => (
            <li key={`${event.scanned_at ?? ''}-${event.scan}-${i}`} className="text-xs text-ink-muted">
              <span className="font-medium text-ink">{event.scan || event.scan_type}</span>
              {event.location ? ` · ${event.location}` : ''}
              {event.scanned_at ? ` · ${formatWhen(event.scanned_at)}` : ''}
              {event.instructions ? ` · ${event.instructions}` : ''}
            </li>
          ))}
        </ol>
      ) : null}
      {s.status === 'needs_check' ? (
        <p className="mt-1 text-xs text-red-700">Delhivery didn&apos;t answer clearly. Check before booking again.</p>
      ) : null}
      {error ? (
        <div className="mt-2">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
    </li>
  )
}

/** Delhivery shipment for one invoice: book, label, cancel, settle unclear bookings, request pickup. */
export function ShipmentPanel({ invoiceId, branch }) {
  const queryClient = useQueryClient()
  const key = ['admin-invoice-shipments', String(invoiceId)]
  const query = useQuery({ queryKey: key, queryFn: () => fetchShipments(invoiceId) })
  const [dialog, setDialog] = useState(/** @type {null | 'create' | 'pickup'} */ (null))
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })

  const shipments = query.data?.data ?? []
  const ready = query.data?.ready ?? false
  const active = shipments.find((s) => ['pending', 'created', 'needs_check'].includes(s.status))

  return (
    <Card
      title="Shipment"
      action={
        <div className="flex gap-2">
          {active?.status === 'created' ? (
            <Btn variant="outline" onClick={() => setDialog('pickup')}>
              Request pickup
            </Btn>
          ) : null}
          {!active ? (
            <Btn onClick={() => setDialog('create')} disabled={!ready || query.isLoading}>
              Create shipment
            </Btn>
          ) : null}
        </div>
      }
    >
      {query.isLoading ? <p className="text-sm text-ink-muted">Loading…</p> : null}
      {query.isError ? <Alert tone="error">{getErrorMessage(query.error)}</Alert> : null}
      {query.isSuccess && !ready ? (
        <Alert tone="info">
          {branchLabel(branch)} warehouse isn&apos;t set up for Delhivery yet (real pincode and pickup name missing in the backend
          settings).
        </Alert>
      ) : null}
      {query.isSuccess && shipments.length === 0 && ready ? (
        <p className="text-sm text-ink-muted">No shipment yet.</p>
      ) : null}
      {shipments.length > 0 ? (
        <ul className="divide-y divide-border">
          {shipments.map((s) => (
            <ShipmentRow key={s.id} s={s} onChanged={refresh} />
          ))}
        </ul>
      ) : null}

      {dialog === 'create' ? (
        <CreateDialog
          invoiceId={invoiceId}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null)
            refresh()
          }}
        />
      ) : null}
      {dialog === 'pickup' ? <PickupDialog branch={branch} onClose={() => setDialog(null)} /> : null}
    </Card>
  )
}
