import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { couponAction, createCoupon, fetchCoupon, lookupCouponTargets, updateCoupon } from '../api/api'
import { ACTIONS_BY_STATUS, ACTION_LABELS, TARGET_TYPES, discountLabel, formatIst, istInputToApi, keyOfTarget, utcToIstInput } from '../../offers/components/labels'
import { OfferStatusBadge } from '../../offers/components/OfferStatusBadge'
import { TargetList, TargetPicker } from '../../offers/components/TargetPicker'
import { getErrorMessage, getFieldErrors } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'
import { Button } from '../../../shared/components/Button'
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog'
import { TextField } from '../../../shared/components/TextField'

export const COUPON_TARGET_TYPES = TARGET_TYPES.filter((t) => t.value === 'product' || t.value === 'category')
const STEPS = ['Basics', 'Discount', 'Targets', 'Limits', 'Schedule', 'Review']
const STEP_FIELDS = [
  ['code', 'name', 'batch_name', 'quantity', 'prefix', 'code_length'],
  ['discount_type', 'discount_value', 'discount_cap'],
  ['applies_to', 'targets'],
  ['min_order_value', 'total_usage_limit', 'per_customer_limit', 'new_customers_only', 'allow_below_b2b', 'show_in_wallet'],
  ['starts_at', 'ends_at'],
  [],
]
const stepOfField = (field) => {
  const i = STEP_FIELDS.findIndex((fs) => fs.some((f) => field === f || field.startsWith(f + '.')))
  return i === -1 ? STEPS.length - 1 : i
}

const EMPTY = {
  code: '', name: '', discount_type: 'percentage', discount_value: '', discount_cap: '',
  applies_to: 'all', targets: [], min_order_value: '', total_usage_limit: '', per_customer_limit: '',
  new_customers_only: false, allow_below_b2b: false, show_in_wallet: false, starts_at: '', ends_at: '',
}

export const inputClass = 'mt-1 w-full rounded-md border bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-muted'
export const secondaryButton = 'rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-50'

const num = (v) => (v === '' || v == null ? null : Number(v))

/** The public wallet never lists batch codes or codes with a total limit of 1 (the API refuses them too). */
export const walletBlocked = (form, { singleUse = false, batch = false } = {}) =>
  singleUse || batch || String(form.total_usage_limit).trim() === '1'

function fromCoupon(c) {
  return {
    code: c.code ?? '', name: c.name ?? '', discount_type: c.discount_type,
    discount_value: c.discount_value ?? '', discount_cap: c.discount_cap ?? '',
    applies_to: c.applies_to, targets: c.targets ?? [],
    min_order_value: c.min_order_value ?? '',
    total_usage_limit: c.total_usage_limit == null ? '' : String(c.total_usage_limit),
    per_customer_limit: c.per_customer_limit == null ? '' : String(c.per_customer_limit),
    new_customers_only: Boolean(c.new_customers_only), allow_below_b2b: Boolean(c.allow_below_b2b),
    show_in_wallet: Boolean(c.show_in_wallet),
    starts_at: utcToIstInput(c.starts_at), ends_at: utcToIstInput(c.ends_at),
  }
}

/** Settings shared by a single coupon and a batch. Times carry an explicit +05:30. */
export function settingsPayload(form) {
  const percentage = form.discount_type === 'percentage'
  return {
    discount_type: form.discount_type,
    discount_value: num(form.discount_value),
    discount_cap: percentage ? num(form.discount_cap) : null,
    applies_to: form.applies_to,
    targets: form.targets.map((t) => ({ target_type: t.target_type, target_id: t.target_id, excluded: Boolean(t.excluded) })),
    min_order_value: num(form.min_order_value),
    total_usage_limit: num(form.total_usage_limit),
    per_customer_limit: num(form.per_customer_limit),
    new_customers_only: Boolean(form.new_customers_only),
    allow_below_b2b: Boolean(form.allow_below_b2b),
    starts_at: istInputToApi(form.starts_at),
    ends_at: istInputToApi(form.ends_at),
  }
}

export function Section({ title, children }) {
  return (
    <section className="rounded-lg border border-border bg-surface p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

export function FieldError({ error }) {
  return error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null
}

export function Select({ id, label, value, onChange, error, disabled, children }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">{label}</label>
      <select id={id} value={value} disabled={disabled} onChange={onChange} className={[inputClass, error ? 'border-red-500' : 'border-border'].join(' ')}>
        {children}
      </select>
      <FieldError error={error} />
    </div>
  )
}

/** Steps 2-5 of the coupon form, shared with the batch generator. */
export function CouponSettingsSteps({ step, form, set, errors, disabled, singleUse, batchTargets = false }) {
  const noWallet = walletBlocked(form, { singleUse, batch: batchTargets })
  const includes = form.targets.filter((t) => !t.excluded)
  const excludes = form.targets.filter((t) => t.excluded)
  const addTarget = (type, row, excluded) => {
    const t = { target_type: type, target_id: row.id, excluded, label: row }
    if (form.targets.some((x) => keyOfTarget(x) === keyOfTarget(t))) return
    set({ targets: [...form.targets, t] })
  }
  const removeTarget = (t) => set({ targets: form.targets.filter((x) => keyOfTarget(x) !== keyOfTarget(t)) })
  const targetErrors = Object.entries(errors).filter(([k]) => k === 'targets' || k.startsWith('targets.')).map(([, v]) => v)

  return (
    <>
      {step === 1 ? (
        <Section title="Discount">
          <div className="grid gap-4 sm:grid-cols-3">
            <Select id="coupon-discount-type" label="Discount type" value={form.discount_type} error={errors.discount_type}
              onChange={(e) => set({ discount_type: e.target.value, ...(e.target.value !== 'percentage' ? { discount_cap: '' } : {}) })}>
              <option value="percentage">Percentage</option>
              <option value="flat">Flat amount (₹)</option>
            </Select>
            <TextField id="coupon-discount-value" label={form.discount_type === 'percentage' ? 'Percentage' : 'Amount off (₹)'} type="number" min="0.01" step="0.01"
              max={form.discount_type === 'percentage' ? 100 : undefined} value={form.discount_value} onChange={(e) => set({ discount_value: e.target.value })} error={errors.discount_value}
              hint={form.discount_type === 'flat' ? 'Cannot be more than the minimum order value, if one is set.' : undefined} />
            {form.discount_type === 'percentage' ? (
              <TextField id="coupon-discount-cap" label="Maximum discount (₹, optional)" type="number" min="0.01" step="0.01" value={form.discount_cap} onChange={(e) => set({ discount_cap: e.target.value })} error={errors.discount_cap}
                hint="Set it to make a percentage coupon with a cap." />
            ) : null}
          </div>
          <p className="mt-3 text-xs text-ink-muted">Lines that already have an offer are skipped. Prices never go below ₹1.</p>
        </Section>
      ) : null}

      {step === 2 ? (
        <Section title="Targets">
          <div className="space-y-4">
            {batchTargets ? <p className="text-xs text-ink-muted">These targets belong to the batch. They can’t be edited on a single code.</p> : null}
            <div className="flex flex-wrap gap-4 text-sm text-ink">
              <label className="flex items-center gap-2">
                <input type="radio" name="coupon_applies_to" disabled={batchTargets} checked={form.applies_to === 'all'} onChange={() => set({ applies_to: 'all', targets: excludes })} className="accent-brand" />
                All products
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="coupon_applies_to" disabled={batchTargets} checked={form.applies_to === 'targeted'} onChange={() => set({ applies_to: 'targeted' })} className="accent-brand" />
                Selected products or categories
              </label>
            </div>
            <FieldError error={errors.applies_to} />
            {!disabled && !batchTargets ? <TargetPicker targets={form.targets} onAdd={addTarget} allowInclude={form.applies_to === 'targeted'} lookup={lookupCouponTargets} types={COUPON_TARGET_TYPES} /> : null}
            {targetErrors.map((e, i) => <FieldError key={i} error={e} />)}
            {form.applies_to === 'targeted' ? <TargetList title="Included" items={includes} onRemove={removeTarget} empty="Nothing included yet." disabled={disabled || batchTargets} /> : null}
            <TargetList title="Excluded" items={excludes} onRemove={removeTarget} empty="No exclusions." disabled={disabled || batchTargets} />
            <p className="text-xs text-ink-muted">Categories include their subcategories. An exclusion always wins. Up to 500 targets.</p>
          </div>
        </Section>
      ) : null}

      {step === 3 ? (
        <Section title="Limits">
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField id="coupon-min-order" label="Minimum order value (₹, optional)" type="number" min="0.01" step="0.01" value={form.min_order_value} onChange={(e) => set({ min_order_value: e.target.value })} error={errors.min_order_value} hint="Checked against the whole cart." />
            {singleUse ? null : (
              <TextField id="coupon-total-limit" label="Total usage limit (optional)" type="number" min="1" step="1" value={form.total_usage_limit} onChange={(e) => set({ total_usage_limit: e.target.value })} error={errors.total_usage_limit} />
            )}
            <TextField id="coupon-per-customer" label="Per-customer limit (optional)" type="number" min="1" step="1" value={form.per_customer_limit} onChange={(e) => set({ per_customer_limit: e.target.value })} error={errors.per_customer_limit} />
          </div>
          {singleUse ? <p className="mt-2 text-xs text-ink-muted">Batch codes are single-use.</p> : null}
          <div className="mt-4 space-y-3">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={form.new_customers_only} onChange={(e) => set({ new_customers_only: e.target.checked })} className="accent-brand" />
              New customers only
            </label>
            <div className="border-t border-border pt-3">
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={form.allow_below_b2b} onChange={(e) => set({ allow_below_b2b: e.target.checked })} className="accent-brand" />
                Allow below B2B price
              </label>
              <p className="mt-1 text-xs text-amber-700">
                {form.allow_below_b2b ? 'Warning: this coupon can sell below the B2B price. Prices still never go below ₹1.' : 'Off: the price is capped at the B2B price.'}
              </p>
            </div>
            <div className="border-t border-border pt-3">
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" disabled={disabled || noWallet} checked={form.show_in_wallet && !noWallet} onChange={(e) => set({ show_in_wallet: e.target.checked })} className="accent-brand" />
                Show in the coupon wallet on /offers
              </label>
              <p className="mt-1 text-xs text-ink-muted">
                {noWallet
                  ? 'Not available for batch codes or codes with a total usage limit of 1.'
                  : 'Anyone visiting the Offers page can see and copy this code once it is live.'}
              </p>
              <FieldError error={errors.show_in_wallet} />
            </div>
          </div>
        </Section>
      ) : null}

      {step === 4 ? (
        <Section title="Schedule">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="coupon-starts" label="Starts (IST)" type="datetime-local" value={form.starts_at} onChange={(e) => set({ starts_at: e.target.value })} error={errors.starts_at} hint="Empty: starts when activated." />
            <TextField id="coupon-ends" label="Ends (IST)" type="datetime-local" value={form.ends_at} onChange={(e) => set({ ends_at: e.target.value })} error={errors.ends_at} hint="Empty: no end." />
          </div>
        </Section>
      ) : null}
    </>
  )
}

export function ReviewRows({ form }) {
  const includes = form.targets.filter((t) => !t.excluded).length
  const excludes = form.targets.filter((t) => t.excluded).length
  const rows = [
    ['Discount', discountLabel({ ...form, discount_value: form.discount_value || 0 })],
    ['Applies to', (form.applies_to === 'all' ? 'All products' : includes + ' included') + (excludes ? ', ' + excludes + ' excluded' : '')],
    ['Minimum order value', form.min_order_value === '' ? 'None' : '₹' + form.min_order_value],
    ['Usage limits', 'Total ' + (form.total_usage_limit || 'unlimited') + ', per customer ' + (form.per_customer_limit || 'unlimited')],
    ['New customers only', form.new_customers_only ? 'Yes' : 'No'],
    ['Below B2B price', form.allow_below_b2b ? 'Allowed' : 'Capped at B2B price'],
    ['Coupon wallet', form.show_in_wallet && !walletBlocked(form) ? 'Shown on /offers' : 'Not shown'],
    ['Starts', form.starts_at ? form.starts_at.replace('T', ' ') + ' IST' : 'On activation'],
    ['Ends', form.ends_at ? form.ends_at.replace('T', ' ') + ' IST' : 'No end'],
  ]
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      {rows.map(([k, v]) => <div key={k}><dt className="text-xs text-ink-muted">{k}</dt><dd className="text-ink">{v}</dd></div>)}
    </dl>
  )
}

export function StepNav({ step, setStep, errors }) {
  return (
    <ol className="flex flex-wrap gap-1.5" aria-label="Editor steps">
      {STEPS.map((label, i) => {
        const hasError = STEP_FIELDS[i].some((f) => Object.keys(errors).some((k) => k === f || k.startsWith(f + '.')))
        return (
          <li key={label}>
            <button type="button" onClick={() => setStep(i)} aria-current={step === i ? 'step' : undefined}
              className={['rounded-md border px-3 py-1.5 text-sm font-medium', step === i ? 'border-brand bg-brand text-ink-inverse' : hasError ? 'border-red-400 text-red-700' : 'border-border text-ink-muted hover:border-brand hover:text-brand'].join(' ')}>
              {i + 1}. {label}
            </button>
          </li>
        )
      })}
    </ol>
  )
}

export { EMPTY as EMPTY_COUPON, STEPS as COUPON_STEPS, stepOfField as couponStepOfField }

export function CouponEditorPage() {
  const { id } = useParams()
  const isNew = !id
  const detail = useQuery({ queryKey: ['admin-coupon', id], queryFn: () => fetchCoupon(id), enabled: !isNew, refetchOnWindowFocus: false })
  if (!isNew && detail.isPending) return <p className="text-sm text-ink-muted">Loading…</p>
  if (!isNew && detail.isError) return <Alert tone="error">{getErrorMessage(detail.error)}</Alert>
  return <CouponEditor key={id ?? 'new'} id={id} coupon={isNew ? null : detail.data} />
}

function CouponEditor({ id, coupon }) {
  const isNew = !id
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const [base, setBase] = useState(coupon)
  const readOnly = base?.status === 'ended'
  const [form, setForm] = useState(() => (coupon ? fromCoupon(coupon) : EMPTY))
  const [step, setStep] = useState(0)
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(location.state?.saved ?? '')
  const [conflict, setConflict] = useState(false)
  const [ending, setEnding] = useState(false)
  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setSaved('') }

  const adopt = (data) => {
    setBase(data)
    setForm(fromCoupon(data))
    queryClient.setQueryData(['admin-coupon', String(data.id)], data)
    queryClient.invalidateQueries({ queryKey: ['admin-coupons'] })
  }

  const handleError = (err) => {
    const res = err?.response
    if (res?.status === 409 && res.data?.reason === 'version_conflict') {
      setConflict(true)
      setError(res.data.message)
      return
    }
    const fields = getFieldErrors(err)
    setFieldErrors(fields)
    const keys = Object.keys(fields)
    if (keys.length) setStep(Math.min(...keys.map(stepOfField)))
    else setError(getErrorMessage(err))
  }

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        ...settingsPayload(form),
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        show_in_wallet: Boolean(form.show_in_wallet) && !walletBlocked(form, { singleUse: Boolean(base?.single_use), batch: Boolean(base?.batch_id) }),
      }
      if (!isNew && base.batch_id) { delete payload.targets; delete payload.applies_to }
      return isNew ? createCoupon(payload) : updateCoupon(id, { ...payload, expected_version: base.version })
    },
    onMutate: () => { setError(''); setFieldErrors({}); setSaved(''); setConflict(false) },
    onSuccess: (data) => {
      adopt(data)
      if (isNew) navigate('/coupons/' + data.id, { replace: true, state: { saved: 'Saved as a draft. Activate it to make it scheduled or live.' } })
      else setSaved('Saved.')
    },
    onError: handleError,
  })

  const reload = useMutation({
    mutationFn: () => fetchCoupon(id),
    onSuccess: (data) => { adopt(data); setConflict(false); setError(''); setFieldErrors({}) },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const act = useMutation({
    mutationFn: (action) => couponAction(id, action),
    onMutate: () => { setError(''); setSaved('') },
    onSuccess: (data) => { setEnding(false); adopt(data) },
    onError: (err) => { setEnding(false); setError(getErrorMessage(err)) },
  })

  const errors = fieldErrors
  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <Link to="/coupons" className="text-sm text-ink-muted hover:text-brand">← Coupons</Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-2xl font-semibold text-ink">{isNew ? 'New coupon' : base.code}</h1>
          {base ? <OfferStatusBadge status={base.status} /> : null}
        </div>
        {base ? (
          <p className="mt-1 text-sm text-ink-muted">{base.name}{base.batch_id ? ' · batch #' + base.batch_id + ' (single use)' : ''} · version {base.version} · updated {formatIst(base.updated_at)}</p>
        ) : (
          <p className="mt-1 text-sm text-ink-muted">Saved as a draft. Activate it from here or the list when it is ready.</p>
        )}
      </div>

      {readOnly ? <Alert tone="info">This coupon has ended and can’t be edited.</Alert> : null}

      {base && !readOnly ? (
        <div className="flex flex-wrap items-center gap-2">
          {ACTIONS_BY_STATUS[base.status]?.filter((a) => a !== 'duplicate').map((a) => (
            <button key={a} type="button" disabled={act.isPending} onClick={() => (a === 'end' ? setEnding(true) : act.mutate(a))} className={a === 'end' ? secondaryButton + ' text-red-700' : secondaryButton}>
              {ACTION_LABELS[a]}
            </button>
          ))}
        </div>
      ) : null}

      <StepNav step={step} setStep={setStep} errors={errors} />

      <fieldset disabled={readOnly} className="space-y-5">
        {step === 0 ? (
          <Section title="Basics">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="coupon-code" label="Coupon code" required maxLength={40} value={form.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} error={errors.code} hint="Letters, digits, hyphen or underscore. Stored in capitals; customers can type any case." />
              <TextField id="coupon-name" label="Name" required maxLength={120} value={form.name} onChange={(e) => set({ name: e.target.value })} error={errors.name} hint="Internal name." />
            </div>
          </Section>
        ) : null}
        <CouponSettingsSteps step={step} form={form} set={set} errors={errors} disabled={readOnly} singleUse={Boolean(base?.single_use)} batchTargets={Boolean(base?.batch_id)} />
      </fieldset>

      {step === 5 ? (
        <Section title="Review">
          <p className="mb-3 text-sm text-ink"><span className="font-mono font-semibold">{form.code || '—'}</span> · {form.name || '—'}</p>
          <ReviewRows form={form} />
        </Section>
      ) : null}

      {conflict ? (
        <Alert tone="error">
          {error}{' '}
          <button type="button" disabled={reload.isPending} className="font-semibold underline disabled:opacity-50" onClick={() => reload.mutate()}>{reload.isPending ? 'Reloading…' : 'Reload'}</button>
        </Alert>
      ) : error ? <Alert tone="error">{error}</Alert> : null}
      {Object.keys(errors).length ? <Alert tone="error">{Object.values(errors).join(' ')}</Alert> : null}
      {saved ? <Alert tone="success">{saved}</Alert> : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {step === STEPS.length - 1 || !readOnly ? (
          <div className="flex gap-2">
            {step === STEPS.length - 1 ? (
              <button type="button" onClick={() => setStep(step - 1)} className={secondaryButton}>Back</button>
            ) : (
              <button type="button" onClick={() => save.mutate()} disabled={save.isPending} className={secondaryButton}>
                {save.isPending ? 'Saving…' : isNew ? 'Save draft' : 'Save changes'}
              </button>
            )}
          </div>
        ) : null}
        <div className="flex gap-2 sm:ml-auto sm:justify-end">
          {step === STEPS.length - 1 ? (
            !readOnly ? (
              <Button onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? 'Saving…' : isNew ? 'Save draft' : 'Save changes'}</Button>
            ) : (
              <button type="button" disabled className={secondaryButton}>Next</button>
            )
          ) : (
            <>
              <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className={secondaryButton}>Back</button>
              <Button onClick={() => setStep(step + 1)}>Next</Button>
            </>
          )}
        </div>
      </div>

      {base?.audit?.length ? (
        <Section title="History">
          <ul className="divide-y divide-border text-sm">
            {base.audit.map((entry, i) => (
              <li key={i} className="py-2 text-ink-muted">
                <span className="font-medium text-ink">{entry.action}</span> · {entry.actor ?? 'System'} · {formatIst(entry.at)}
                {entry.changes ? <span> · {Object.keys(entry.changes).join(', ')}</span> : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <ConfirmDialog open={ending} title="End this coupon?" confirmLabel="End coupon" tone="danger" busy={act.isPending} onConfirm={() => act.mutate('end')} onCancel={() => setEnding(false)}>
        It stops working and can’t be edited or restarted.
      </ConfirmDialog>
    </div>
  )
}
