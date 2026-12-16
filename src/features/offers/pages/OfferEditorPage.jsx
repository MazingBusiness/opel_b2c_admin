import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createOffer, fetchOffer, fetchOffers, offerAction, previewOffer, updateOffer } from '../api/api'
import {
  ACTIONS_BY_STATUS, ACTION_LABELS, AUDIT_LABELS, DISCOUNT_TYPES,
  discountLabel, formatIst, formatUtcStampIst, istInputToApi, keyOfTarget, utcToIstInput,
} from '../components/labels'
import { OfferStatusBadge } from '../components/OfferStatusBadge'
import { PreviewPanel, SampleTable } from '../components/PreviewPanel'
import { TargetList, TargetPicker } from '../components/TargetPicker'
import { getErrorMessage, getFieldErrors } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'
import { Button } from '../../../shared/components/Button'
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog'
import { TextField } from '../../../shared/components/TextField'

const STEPS = ['Basics', 'Discount', 'Targets', 'Conditions', 'Schedule', 'Display', 'Review']
const STEP_FIELDS = [
  ['name', 'type'],
  ['discount_type', 'discount_value', 'discount_cap'],
  ['applies_to', 'targets'],
  ['min_quantity', 'new_customers_only', 'allow_below_b2b'],
  ['starts_at', 'ends_at', 'priority'],
  ['badge_text', 'image_url', 'terms'],
  [],
]
const stepOfField = (field) => {
  const i = STEP_FIELDS.findIndex((fs) => fs.some((f) => field === f || field.startsWith(`${f}.`)))
  return i === -1 ? STEPS.length - 1 : i
}

const FALLBACK_TYPES = [
  { value: 'product_discount', label: 'Product discount', available: true },
  { value: 'category_brand_sale', label: 'Category / brand sale', available: true },
]

const EMPTY = {
  name: '', type: 'product_discount', discount_type: 'percentage', discount_value: '', discount_cap: '',
  applies_to: 'targeted', targets: [], starts_at: '', ends_at: '', priority: '0',
  badge_text: '', image_url: '', terms: '',
  min_quantity: '', new_customers_only: false, allow_below_b2b: false,
}

const inputClass = 'mt-1 w-full rounded-md border bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-muted'
const secondaryButton = 'rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-50'

function fromOffer(o) {
  return {
    name: o.name ?? '',
    type: o.type,
    discount_type: o.discount_type,
    discount_value: o.discount_value ?? '',
    discount_cap: o.discount_cap ?? '',
    applies_to: o.applies_to,
    targets: o.targets ?? [],
    starts_at: utcToIstInput(o.starts_at),
    ends_at: utcToIstInput(o.ends_at),
    priority: String(o.priority ?? 0),
    badge_text: o.badge_text ?? '',
    image_url: o.image_url ?? '',
    terms: o.terms ?? '',
    min_quantity: o.min_quantity == null ? '' : String(o.min_quantity),
    new_customers_only: Boolean(o.new_customers_only),
    allow_below_b2b: Boolean(o.allow_below_b2b),
  }
}

/** The whole record as the API expects it. Times carry an explicit +05:30. */
function toPayload(form) {
  const percentage = form.discount_type === 'percentage'
  return {
    name: form.name.trim(),
    type: form.type,
    discount_type: form.discount_type,
    discount_value: form.discount_value === '' ? null : Number(form.discount_value),
    discount_cap: percentage && form.discount_cap !== '' ? Number(form.discount_cap) : null,
    applies_to: form.applies_to,
    targets: form.targets.map((t) => ({ target_type: t.target_type, target_id: t.target_id, excluded: Boolean(t.excluded) })),
    starts_at: istInputToApi(form.starts_at),
    ends_at: istInputToApi(form.ends_at),
    priority: form.priority === '' ? 0 : Number(form.priority),
    badge_text: form.badge_text.trim() || null,
    image_url: form.image_url.trim() || null,
    terms: form.terms.trim() || null,
    min_quantity: form.min_quantity === '' ? null : Number(form.min_quantity),
    new_customers_only: Boolean(form.new_customers_only),
    allow_below_b2b: Boolean(form.allow_below_b2b),
  }
}

function Section({ title, children }) {
  return (
    <section className="rounded-lg border border-border bg-surface p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function FieldError({ error }) {
  return error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null
}

function Select({ id, label, value, onChange, error, disabled, children, hint }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">{label}</label>
      <select id={id} value={value} disabled={disabled} onChange={onChange} aria-invalid={error ? true : undefined} className={[inputClass, error ? 'border-red-500' : 'border-border'].join(' ')}>
        {children}
      </select>
      {error ? <FieldError error={error} /> : hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  )
}

const CHANGE_LABELS = {
  name: 'Name', type: 'Type', discount_type: 'Discount type', discount_value: 'Discount value', discount_cap: 'Discount cap',
  applies_to: 'Applies to', starts_at: 'Starts', ends_at: 'Ends', priority: 'Priority', badge_text: 'Badge',
  image_url: 'Image URL', terms: 'Terms', targets: 'Targets', state: 'State',
}

function showChange(field, v) {
  if (v === null || v === undefined || v === '') return '—'
  if (field === 'starts_at' || field === 'ends_at') return formatUtcStampIst(v)
  if (Array.isArray(v)) return v.length ? v.join(', ') : 'none'
  return String(v)
}

export function OfferEditorPage() {
  const { id } = useParams()
  const isNew = !id
  const detail = useQuery({ queryKey: ['admin-offer', id], queryFn: () => fetchOffer(id), enabled: !isNew, refetchOnWindowFocus: false })

  if (!isNew && detail.isPending) return <p className="text-sm text-ink-muted">Loading…</p>
  if (!isNew && detail.isError) return <Alert tone="error">{getErrorMessage(detail.error)}</Alert>

  const offer = isNew ? null : detail.data
  return <OfferEditor key={id ?? 'new'} id={id} offer={offer} />
}

function OfferEditor({ id, offer }) {
  const isNew = !id
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  // The offer the form was loaded from. Saves send its version, so a change made elsewhere still gets a 409.
  const [base, setBase] = useState(offer)
  const readOnly = base?.status === 'ended'

  const [form, setForm] = useState(() => (offer ? fromOffer(offer) : EMPTY))
  const [loadedForm, setLoadedForm] = useState(() => (offer ? fromOffer(offer) : EMPTY))
  const dirty = JSON.stringify(form) !== JSON.stringify(loadedForm)
  const [step, setStep] = useState(0)
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(location.state?.saved ?? '')
  const [conflict, setConflict] = useState(false)
  const [liveConfirm, setLiveConfirm] = useState(null)
  const [pendingAction, setPendingAction] = useState(null)
  const [preview, setPreview] = useState(null)

  const typesQuery = useQuery({ queryKey: ['admin-offers', 'types'], queryFn: () => fetchOffers({ page: 1 }), staleTime: 300_000 })
  const types = typesQuery.data?.meta.types ?? FALLBACK_TYPES
  const typeLabel = (v) => types.find((t) => t.value === v)?.label ?? v

  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setSaved('') }
  const specialPrice = form.discount_type === 'special_price'
  const includes = form.targets.filter((t) => !t.excluded)
  const excludes = form.targets.filter((t) => t.excluded)

  const addTarget = (type, row, excluded) => {
    const t = { target_type: type, target_id: row.id, excluded, label: row }
    if (form.targets.some((x) => keyOfTarget(x) === keyOfTarget(t))) return
    set({ targets: [...form.targets, t] })
  }
  const removeTarget = (t) => set({ targets: form.targets.filter((x) => keyOfTarget(x) !== keyOfTarget(t)) })

  const refreshLists = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-offers'], predicate: (q) => q.queryKey[1] !== 'types' })
  }

  /** Take the server's copy as the new baseline, form included. */
  const adopt = (data) => {
    const next = fromOffer(data)
    setBase(data)
    setForm(next)
    setLoadedForm(next)
    queryClient.setQueryData(['admin-offer', String(data.id)], data)
  }

  const reload = useMutation({
    mutationFn: () => fetchOffer(id),
    onSuccess: (data) => { adopt(data); setConflict(false); setError(''); setFieldErrors({}); setSaved('') },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const handleSaveError = (err) => {
    const res = err?.response
    if (res?.status === 409 && res.data?.reason === 'version_conflict') {
      setConflict(true)
      setError(res.data.message)
      return
    }
    if (res?.status === 409 && res.data?.reason === 'confirm_live') {
      setLiveConfirm({ message: res.data.message, changes: res.data.changes ?? {}, preview: res.data.preview })
      return
    }
    const fields = getFieldErrors(err)
    setFieldErrors(fields)
    const keys = Object.keys(fields)
    if (keys.length) setStep(Math.min(...keys.map(stepOfField)))
    else setError(getErrorMessage(err))
  }

  const save = useMutation({
    mutationFn: (confirmLive) => {
      const payload = toPayload(form)
      if (isNew) return createOffer(payload)
      return updateOffer(id, { ...payload, expected_version: base.version, ...(confirmLive ? { confirm_live: true } : {}) })
    },
    onMutate: () => { setError(''); setFieldErrors({}); setSaved(''); setConflict(false) },
    onSuccess: (data) => {
      setLiveConfirm(null)
      refreshLists()
      adopt(data)
      if (isNew) navigate(`/offers/${data.id}`, { replace: true, state: { saved: 'Saved as a draft. Activate it to make it scheduled or live.' } })
      else setSaved('Saved.')
    },
    onError: (err) => { setLiveConfirm(null); handleSaveError(err) },
  })

  const runPreview = useMutation({
    mutationFn: () => previewOffer({ ...toPayload(form), ...(id ? { offer_id: Number(id) } : {}) }),
    onMutate: () => { setError(''); setFieldErrors({}) },
    onSuccess: (data) => setPreview(data),
    onError: (err) => {
      setPreview(null)
      const fields = getFieldErrors(err)
      setFieldErrors(fields)
      if (!Object.keys(fields).length) setError(getErrorMessage(err))
    },
  })

  const act = useMutation({
    mutationFn: (action) => offerAction(id, action),
    onMutate: () => { setError(''); setSaved('') },
    onSuccess: (data, action) => {
      setPendingAction(null)
      refreshLists()
      if (action === 'duplicate') navigate(`/offers/${data.id}`)
      else adopt(data)
    },
    onError: (err) => { setPendingAction(null); setError(getErrorMessage(err)) },
  })

  const goToStep = (i) => {
    setStep(i)
    if (i === STEPS.length - 1) runPreview.mutate()
  }

  const errors = fieldErrors
  const targetErrors = Object.entries(errors).filter(([k]) => k === 'targets' || k.startsWith('targets.')).map(([, v]) => v)

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <Link to="/offers" className="text-sm text-ink-muted hover:text-brand">← Offers</Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-ink">{isNew ? 'New offer' : base.name}</h1>
          {base ? <OfferStatusBadge status={base.status} /> : null}
        </div>
        {base ? (
          <p className="mt-1 text-sm text-ink-muted">
            {typeLabel(base.type)} · {base.orders_count} orders · version {base.version} · updated {formatIst(base.updated_at)}
          </p>
        ) : (
          <p className="mt-1 text-sm text-ink-muted">Saved as a draft. Activate it from here or the list when it is ready.</p>
        )}
      </div>

      {readOnly ? (
        <Alert tone="info">
          This offer has ended and can’t be edited.
          <button type="button" disabled={act.isPending || dirty} onClick={() => act.mutate('duplicate')} className="ml-2 font-semibold underline disabled:cursor-not-allowed disabled:opacity-50">Duplicate it</button> to make a new draft.
        </Alert>
      ) : null}

      {base && !readOnly ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={act.isPending || dirty} onClick={() => act.mutate('duplicate')} className={secondaryButton}>Duplicate</button>
          {ACTIONS_BY_STATUS[base.status]?.map((a) => (
            <button key={a} type="button" disabled={act.isPending || dirty} onClick={() => (a === 'end' ? setPendingAction('end') : act.mutate(a))} className={a === 'end' ? `${secondaryButton} text-red-700` : secondaryButton}>
              {ACTION_LABELS[a]}
            </button>
          ))}
          {dirty ? <span className="text-xs text-ink-muted">Save your changes first, or reload the page to discard them.</span> : null}
        </div>
      ) : null}

      <ol className="flex flex-wrap gap-1.5" aria-label="Editor steps">
        {STEPS.map((label, i) => {
          const hasError = STEP_FIELDS[i].some((f) => Object.keys(errors).some((k) => k === f || k.startsWith(`${f}.`)))
          return (
            <li key={label}>
              <button
                type="button"
                onClick={() => goToStep(i)}
                aria-current={step === i ? 'step' : undefined}
                className={['rounded-md border px-3 py-1.5 text-sm font-medium', step === i ? 'border-brand bg-brand text-ink-inverse' : hasError ? 'border-red-400 text-red-700' : 'border-border text-ink-muted hover:border-brand hover:text-brand'].join(' ')}
              >
                {i + 1}. {label}
              </button>
            </li>
          )
        })}
      </ol>

      <fieldset disabled={readOnly} className="space-y-5">
        {step === 0 ? (
          <Section title="Basics">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="offer-name" label="Offer name" required maxLength={120} value={form.name} onChange={(e) => set({ name: e.target.value })} error={errors.name} hint="Internal name, up to 120 characters." />
              <Select id="offer-type" label="Offer type" value={form.type} onChange={(e) => set({ type: e.target.value })} error={errors.type} hint="Other types come in later steps.">
                {types.map((t) => (
                  <option key={t.value} value={t.value} disabled={!t.available && t.value !== form.type}>
                    {t.label}{t.available ? '' : ' (coming later)'}
                  </option>
                ))}
              </Select>
            </div>
          </Section>
        ) : null}

        {step === 1 ? (
          <Section title="Discount">
            <div className="grid gap-4 sm:grid-cols-3">
              <Select
                id="offer-discount-type"
                label="Discount type"
                value={form.discount_type}
                error={errors.discount_type}
                onChange={(e) => {
                  const discount_type = e.target.value
                  set(discount_type === 'special_price' ? { discount_type, discount_cap: '', applies_to: 'targeted', targets: form.targets.filter((t) => t.target_type === 'product') } : { discount_type, ...(discount_type !== 'percentage' ? { discount_cap: '' } : {}) })
                }}
              >
                {DISCOUNT_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </Select>
              <TextField
                id="offer-discount-value"
                label={form.discount_type === 'percentage' ? 'Percentage' : form.discount_type === 'flat' ? 'Amount off (₹)' : 'Special price (₹)'}
                type="number" min="0.01" step="0.01" max={form.discount_type === 'percentage' ? 100 : undefined}
                value={form.discount_value} onChange={(e) => set({ discount_value: e.target.value })} error={errors.discount_value}
              />
              {form.discount_type === 'percentage' ? (
                <TextField id="offer-discount-cap" label="Maximum discount (₹, optional)" type="number" min="0.01" step="0.01" value={form.discount_cap} onChange={(e) => set({ discount_cap: e.target.value })} error={errors.discount_cap} />
              ) : null}
            </div>
            <p className="mt-3 text-xs text-ink-muted">
              The discount comes off the selling price. Prices never go below ₹1.
              {specialPrice ? ' A special price can only apply to selected products.' : ''}
            </p>
          </Section>
        ) : null}

        {step === 2 ? (
          <Section title="Targets">
            <div className="space-y-4">
              <div className="flex flex-wrap gap-4 text-sm text-ink">
                <label className="flex items-center gap-2">
                  <input type="radio" name="applies_to" checked={form.applies_to === 'all'} disabled={specialPrice} onChange={() => set({ applies_to: 'all', targets: excludes })} className="accent-brand" />
                  All products
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="applies_to" checked={form.applies_to === 'targeted'} onChange={() => set({ applies_to: 'targeted' })} className="accent-brand" />
                  Selected products, categories, groups or brands
                </label>
              </div>
              <FieldError error={errors.applies_to} />
              {specialPrice ? <p className="text-xs text-ink-muted">A special price only works with selected products.</p> : null}

              {!readOnly ? (
                <TargetPicker targets={form.targets} onAdd={addTarget} allowInclude={form.applies_to === 'targeted'} productOnly={specialPrice} />
              ) : null}
              {targetErrors.map((e, i) => <FieldError key={i} error={e} />)}

              {form.applies_to === 'targeted' ? (
                <TargetList title="Included" items={includes} onRemove={removeTarget} empty="Nothing included yet." disabled={readOnly} />
              ) : null}
              <TargetList title="Excluded" items={excludes} onRemove={removeTarget} empty="No exclusions." disabled={readOnly} />
              <p className="text-xs text-ink-muted">Categories include their subcategories. An exclusion always wins. Up to 500 targets.</p>
            </div>
          </Section>
        ) : null}

        {step === 3 ? (
          <Section title="Conditions">
            <div className="space-y-4">
              <div className="sm:w-1/2">
                <TextField id="offer-min-quantity" label="Minimum quantity (optional)" type="number" min="1" step="1" value={form.min_quantity} onChange={(e) => set({ min_quantity: e.target.value })} error={errors.min_quantity} hint="Eligible units across the cart. Applies in the cart only." />
              </div>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={form.new_customers_only} onChange={(e) => set({ new_customers_only: e.target.checked })} className="accent-brand" />
                New customers only
              </label>
              <p className="text-xs text-ink-muted">A new customer has no earlier order, other than cancelled or failed ones. Applies in the cart only.</p>
              <FieldError error={errors.new_customers_only} />
              <div className="border-t border-border pt-4">
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input type="checkbox" checked={form.allow_below_b2b} onChange={(e) => set({ allow_below_b2b: e.target.checked })} className="accent-brand" />
                  Allow below B2B price
                </label>
                <p className="mt-1 text-xs text-amber-700">
                  {form.allow_below_b2b
                    ? 'Warning: this offer can sell below the B2B price. Prices still never go below ₹1.'
                    : 'Off: the price is capped at the B2B price.'}
                </p>
                <FieldError error={errors.allow_below_b2b} />
              </div>
            </div>
          </Section>
        ) : null}

        {step === 4 ? (
          <Section title="Schedule">
            <div className="grid gap-4 sm:grid-cols-3">
              <TextField id="offer-starts" label="Starts (IST)" type="datetime-local" value={form.starts_at} onChange={(e) => set({ starts_at: e.target.value })} error={errors.starts_at} hint="Empty: starts when activated." />
              <TextField id="offer-ends" label="Ends (IST)" type="datetime-local" value={form.ends_at} onChange={(e) => set({ ends_at: e.target.value })} error={errors.ends_at} hint="Empty: no end." />
              <TextField id="offer-priority" label="Priority" type="number" min="-1000" max="1000" step="1" value={form.priority} onChange={(e) => set({ priority: e.target.value })} error={errors.priority} hint="Higher wins when offers overlap." />
            </div>
          </Section>
        ) : null}

        {step === 5 ? (
          <Section title="Display">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="offer-badge" label="Badge text" maxLength={12} value={form.badge_text} onChange={(e) => set({ badge_text: e.target.value })} error={errors.badge_text} hint={`${form.badge_text.length}/12 characters`} />
              <TextField id="offer-image" label="Image URL" type="url" maxLength={2048} placeholder="https://…" value={form.image_url} onChange={(e) => set({ image_url: e.target.value })} error={errors.image_url} hint="Paste a link to the image. There is no upload." />
            </div>
            {/^https?:\/\//.test(form.image_url) ? <img src={form.image_url} alt="Offer image preview" className="mt-3 max-h-40 rounded-md border border-border object-contain" /> : null}
            <div className="mt-4">
              <label htmlFor="offer-terms" className="block text-sm font-medium text-ink">Terms and conditions</label>
              <textarea id="offer-terms" rows={5} maxLength={5000} value={form.terms} onChange={(e) => set({ terms: e.target.value })} className={[inputClass, errors.terms ? 'border-red-500' : 'border-border'].join(' ')} />
              <FieldError error={errors.terms} />
            </div>
          </Section>
        ) : null}
      </fieldset>

      {step === 6 ? (
        <Section title="Review and preview">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-ink-muted">Name</dt><dd className="text-ink">{form.name || '—'}</dd></div>
            <div><dt className="text-xs text-ink-muted">Type</dt><dd className="text-ink">{typeLabel(form.type)}</dd></div>
            <div><dt className="text-xs text-ink-muted">Discount</dt><dd className="text-ink">{discountLabel(form)}</dd></div>
            <div><dt className="text-xs text-ink-muted">Applies to</dt><dd className="text-ink">{form.applies_to === 'all' ? 'All products' : `${includes.length} included`}{excludes.length ? `, ${excludes.length} excluded` : ''}</dd></div>
            <div><dt className="text-xs text-ink-muted">Starts</dt><dd className="text-ink">{form.starts_at ? `${form.starts_at.replace('T', ' ')} IST` : 'On activation'}</dd></div>
            <div><dt className="text-xs text-ink-muted">Ends</dt><dd className="text-ink">{form.ends_at ? `${form.ends_at.replace('T', ' ')} IST` : 'No end'}</dd></div>
            <div><dt className="text-xs text-ink-muted">Conditions</dt><dd className="text-ink">{[form.min_quantity !== '' ? 'Min quantity ' + form.min_quantity : null, form.new_customers_only ? 'New customers only' : null].filter(Boolean).join(', ') || 'None'}</dd></div>
            <div><dt className="text-xs text-ink-muted">Below B2B price</dt><dd className="text-ink">{form.allow_below_b2b ? 'Allowed' : 'Capped at B2B price'}</dd></div>
            <div><dt className="text-xs text-ink-muted">Priority</dt><dd className="text-ink">{form.priority || 0}</dd></div>
            <div><dt className="text-xs text-ink-muted">Badge</dt><dd className="text-ink">{form.badge_text || '—'}</dd></div>
          </dl>
          <div className="mt-5 border-t border-border pt-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-ink">Preview</h3>
              <button type="button" disabled={runPreview.isPending} onClick={() => runPreview.mutate()} className={secondaryButton}>{runPreview.isPending ? 'Checking…' : 'Refresh preview'}</button>
            </div>
            {runPreview.isPending && !preview ? <p className="text-sm text-ink-muted">Checking…</p> : null}
            {preview ? <PreviewPanel preview={preview} /> : null}
            {!preview && !runPreview.isPending && Object.keys(errors).length ? (
              <Alert tone="error">Fix the highlighted fields before previewing: {Object.values(errors).join(' ')}</Alert>
            ) : null}
          </div>
        </Section>
      ) : null}

      {conflict ? (
        <Alert tone="error">
          {error}{' '}
          <button type="button" disabled={reload.isPending} className="font-semibold underline disabled:opacity-50" onClick={() => reload.mutate()}>{reload.isPending ? 'Reloading…' : 'Reload'}</button>
        </Alert>
      ) : error ? <Alert tone="error">{error}</Alert> : null}
      {saved ? <Alert tone="success">{saved}</Alert> : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button type="button" disabled={step === 0} onClick={() => goToStep(step - 1)} className={secondaryButton}>Back</button>
          <button type="button" disabled={step === STEPS.length - 1} onClick={() => goToStep(step + 1)} className={secondaryButton}>Next</button>
        </div>
        {!readOnly ? (
          <Button onClick={() => save.mutate(false)} disabled={save.isPending}>{save.isPending ? 'Saving…' : isNew ? 'Save draft' : 'Save changes'}</Button>
        ) : null}
      </div>

      {base?.audit?.length ? (
        <Section title="History">
          <ul className="divide-y divide-border text-sm">
            {base.audit.map((entry, i) => (
              <li key={i} className="py-2">
                <span className="font-medium text-ink">{AUDIT_LABELS[entry.action] ?? entry.action}</span>
                <span className="text-ink-muted"> by {entry.actor ?? 'system'} · {formatIst(entry.at)}</span>
                {entry.changes && typeof entry.changes === 'object' ? (
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {Object.entries(entry.changes).map(([k, v]) => (
                      Array.isArray(v) && v.length === 2 && k !== 'targets'
                        ? `${CHANGE_LABELS[k] ?? k}: ${showChange(k, v[0])} → ${showChange(k, v[1])}`
                        : `${CHANGE_LABELS[k] ?? k}: ${showChange(k, v)}`
                    )).join('; ')}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <ConfirmDialog
        open={Boolean(liveConfirm)}
        title="Save changes to a live offer?"
        confirmLabel="Save and apply now"
        busy={save.isPending}
        onConfirm={() => save.mutate(true)}
        onCancel={() => setLiveConfirm(null)}
      >
        <p>{liveConfirm?.message}</p>
        {liveConfirm ? (
          <ul className="mt-3 space-y-1 text-ink">
            {Object.entries(liveConfirm.changes).map(([k, v]) => (
              <li key={k}><span className="font-medium">{CHANGE_LABELS[k] ?? k}:</span> {showChange(k, v?.[0])} → {showChange(k, v?.[1])}</li>
            ))}
          </ul>
        ) : null}
        {liveConfirm?.preview ? (
          <div className="mt-3 space-y-2">
            <p>After saving: {liveConfirm.preview.products} products, {liveConfirm.preview.in_stock} in stock.</p>
            {liveConfirm.preview.warnings?.map((w, i) => <p key={i} className="text-amber-800">{w.message}</p>)}
            {liveConfirm.preview.sample?.length ? <SampleTable sample={liveConfirm.preview.sample} /> : null}
          </div>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={pendingAction === 'end'}
        title="End this offer?"
        confirmLabel="End offer"
        tone="danger"
        busy={act.isPending}
        onConfirm={() => act.mutate('end')}
        onCancel={() => setPendingAction(null)}
      >
        It stops applying and can’t be edited or restarted. You can duplicate it to make a new offer.
      </ConfirmDialog>
    </div>
  )
}
