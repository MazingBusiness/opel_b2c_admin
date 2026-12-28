import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createOffer, fetchOffer, fetchOffers, lookupOfferTargets, offerAction, previewOffer, updateOffer } from '../api/api'
import {
  ACTIONS_BY_STATUS, ACTION_LABELS, AUDIT_LABELS, DISCOUNT_TYPES,
  bxgyRuleLabel, comboRuleLabel, discountLabel, formatIst, formatUtcStampIst, istInputToApi, keyOfTarget, utcToIstInput,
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
  ['discount_type', 'discount_value', 'discount_cap', 'bulk_tiers', 'bxgy_rule', 'combo_rule'],
  ['applies_to', 'targets'],
  ['min_order_value', 'min_quantity', 'new_customers_only', 'allow_below_b2b', 'stock_cap'],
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
  min_order_value: '', min_quantity: '', new_customers_only: false, allow_below_b2b: false, stock_cap: '',
  bulk_tiers: [{ min_quantity: '5', discount_type: 'percentage', discount_value: '' }],
  bxgy_rule: { buy_qty: '1', get_qty: '1', get_mode: 'pool', get_product_id: '', get_product_name: '', get_variant_id: '', get_targets: [], get_discount_type: 'free', get_discount_value: '', max_applications: '' },
  combo_rule: { combo_price: '', max_applications: '', items: [] },
}

const BULK_TIER_TYPES = [
  { value: 'percentage', label: '% off' },
  { value: 'fixed_amount', label: '₹ off' },
  { value: 'fixed_price', label: 'Fixed ₹' },
]

/** Client-side tier checks, mirroring the API: quantity >= 2, no duplicates, value > 0. */
function bulkTierProblems(tiers) {
  const problems = {}
  const seen = new Set()
  tiers.forEach((t, i) => {
    const q = Number(t.min_quantity)
    if (t.min_quantity === '' || !Number.isInteger(q) || q < 2) problems[i] = 'Quantity must be a whole number, 2 or more.'
    else if (seen.has(q)) problems[i] = 'Each tier needs a different quantity.'
    seen.add(q)
    const v = Number(t.discount_value)
    if (!problems[i] && (t.discount_value === '' || !(v > 0))) problems[i] = 'Enter a discount above 0.'
    else if (!problems[i] && t.discount_type === 'percentage' && v > 100) problems[i] = 'Percentage cannot be more than 100.'
  })
  return problems
}

function tierText(t) {
  const v = Number(t.discount_value)
  const what = t.discount_type === 'percentage' ? v + '% off' : t.discount_type === 'fixed_amount' ? '₹' + v + ' off' : '₹' + v + ' each'
  return t.min_quantity + '+ units: ' + what
}

function BulkTierBuilder({ tiers, errors, problems, onChange }) {
  const setTier = (i, patch) => onChange(tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)))
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-muted">
        Each tier applies when one cart line reaches its quantity. If tiers overlap, the lowest unit price wins. Bulk prices apply in the cart only.
      </p>
      {errors.bulk_tiers ? <p className="text-xs text-red-600">{errors.bulk_tiers}</p> : null}
      <div className="space-y-2">
        {tiers.map((t, i) => (
          <div key={i} className="grid items-start gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <TextField id={'tier-qty-' + i} label="Min quantity" type="number" min="2" step="1" value={t.min_quantity}
              onChange={(e) => setTier(i, { min_quantity: e.target.value })} error={errors['bulk_tiers.' + i + '.min_quantity']} />
            <Select id={'tier-type-' + i} label="Discount" value={t.discount_type} onChange={(e) => setTier(i, { discount_type: e.target.value })}
              error={errors['bulk_tiers.' + i + '.discount_type']}>
              {BULK_TIER_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </Select>
            <TextField id={'tier-value-' + i} label="Value" type="number" min="0.01" step="0.01" value={t.discount_value}
              onChange={(e) => setTier(i, { discount_value: e.target.value })} error={errors['bulk_tiers.' + i + '.discount_value'] || problems[i]} />
            <button type="button" disabled={tiers.length <= 1} onClick={() => onChange(tiers.filter((_, j) => j !== i))}
              className="mt-6 rounded-md border border-border px-3 py-2 text-xs font-medium text-ink hover:border-brand hover:text-brand disabled:opacity-40">
              Remove
            </button>
          </div>
        ))}
      </div>
      <button type="button" disabled={tiers.length >= 20}
        onClick={() => onChange([...tiers, { min_quantity: '', discount_type: tiers[tiers.length - 1]?.discount_type ?? 'percentage', discount_value: '' }])}
        className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-ink hover:border-brand hover:text-brand disabled:opacity-40">
        + Add tier
      </button>
    </div>
  )
}


const BXGY_DISCOUNT_TYPES = [
  { value: 'free', label: 'Free (billed at ₹1 for GST)' },
  { value: 'percentage', label: 'Percentage off' },
  { value: 'flat', label: 'Flat amount off (₹)' },
]

function BxgyRuleBuilder({ rule, errors, onChange, readOnly = false }) {
  const [search, setSearch] = useState('')
  const trimmed = search.trim()
  const lookup = useQuery({
    queryKey: ['admin-offer-bxgy-product', trimmed],
    queryFn: () => lookupOfferTargets({ type: 'product', q: trimmed }),
    enabled: rule.get_mode === 'specific' && trimmed.length >= 2,
    staleTime: 30_000,
  })
  const setRule = (patch) => onChange({ ...rule, ...patch })
  const yTargets = rule.get_targets ?? []
  const yIncludes = yTargets.filter((t) => !t.excluded)
  const yExcludes = yTargets.filter((t) => t.excluded)
  const addYTarget = (row) => {
    const key = keyOfTarget(row)
    if (yTargets.some((t) => keyOfTarget(t) === key)) return
    setRule({ get_targets: [...yTargets, row] })
  }
  const removeYTarget = (target) => {
    const key = keyOfTarget(target)
    setRule({ get_targets: yTargets.filter((t) => keyOfTarget(t) !== key) })
  }
  const yTargetErrors = Object.entries(errors)
    .filter(([k]) => k === 'bxgy_rule.get_targets' || k.startsWith('bxgy_rule.get_targets.'))
    .map(([, v]) => v)

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">
        {rule.get_mode === 'same'
          ? `Buy ${rule.buy_qty || 'X'} and get ${rule.get_qty || 'Y'} of the same product X (cheapest eligible unit discounted). Free items are billed at ₹1.00 for GST.`
          : 'Strictly one-way: buying from Pool X (Targets step) unlocks rewards from Pool Y below. Buying Y never discounts X. Pick 1 item in each pool for a 1-to-1 pair. Free items are billed at ₹1.00 for GST.'}
      </p>
      {errors.bxgy_rule ? <p className="text-xs text-red-600">{errors.bxgy_rule}</p> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField id="bxgy-buy-qty" label="Buy quantity (X)" required type="number" min="1" step="1"
          value={rule.buy_qty} onChange={(e) => setRule({ buy_qty: e.target.value })} error={errors['bxgy_rule.buy_qty']} />
        <TextField id="bxgy-get-qty" label="Get quantity (Y)" required type="number" min="1" step="1"
          value={rule.get_qty} onChange={(e) => setRule({ get_qty: e.target.value })} error={errors['bxgy_rule.get_qty']} />
        <TextField id="bxgy-max-apps" label="Max applications per order (optional)" type="number" min="1" step="1"
          value={rule.max_applications} onChange={(e) => setRule({ max_applications: e.target.value })} error={errors['bxgy_rule.max_applications']} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Select id="bxgy-get-mode" label="Customer gets" value={rule.get_mode}
          onChange={(e) => setRule({
            get_mode: e.target.value,
            ...(e.target.value === 'same' ? { get_product_id: '', get_product_name: '', get_variant_id: '', get_targets: [] } : {}),
            ...(e.target.value === 'pool' ? { get_product_id: '', get_product_name: '', get_variant_id: '' } : {}),
          })}
          error={errors['bxgy_rule.get_mode']}>
          <option value="pool">Reward pool (Y) — one-way Buy X → Get Y</option>
          <option value="same">Same product X — buy X, get Y of the same product</option>
          {rule.get_mode === 'specific' ? <option value="specific">A specific product (legacy)</option> : null}
        </Select>
        <Select id="bxgy-discount-type" label="Get discount" value={rule.get_discount_type}
          onChange={(e) => setRule({ get_discount_type: e.target.value, ...(e.target.value === 'free' ? { get_discount_value: '' } : {}) })}
          error={errors['bxgy_rule.get_discount_type']}>
          {BXGY_DISCOUNT_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
        </Select>
        {rule.get_discount_type !== 'free' ? (
          <TextField id="bxgy-discount-value" label={rule.get_discount_type === 'percentage' ? 'Percentage off' : 'Amount off (₹)'}
            required type="number" min="0.01" step="0.01" max={rule.get_discount_type === 'percentage' ? 100 : undefined}
            value={rule.get_discount_value} onChange={(e) => setRule({ get_discount_value: e.target.value })} error={errors['bxgy_rule.get_discount_value']} />
        ) : null}
      </div>
      {rule.get_mode === 'pool' ? (
        <div className="rounded-md border border-border bg-surface-muted/40 p-4 space-y-4">
          <div>
            <p className="text-sm font-medium text-ink">Reward pool — What customer gets (Y)</p>
            <p className="text-xs text-ink-muted">Choose products, categories, groups, or brands eligible for the reward. Cheapest eligible Y unit in the cart is discounted first.</p>
          </div>
          {!readOnly ? <TargetPicker targets={yTargets} onAdd={addYTarget} allowInclude /> : null}
          {yTargetErrors.map((e, i) => <FieldError key={i} error={e} />)}
          <TargetList title="Included in Y" items={yIncludes} onRemove={removeYTarget} empty="Pick at least one reward product, category, group or brand." disabled={readOnly} />
          <TargetList title="Excluded from Y" items={yExcludes} onRemove={removeYTarget} empty="No exclusions." disabled={readOnly} />
        </div>
      ) : null}
      {rule.get_mode === 'specific' ? (
        <div className="rounded-md border border-border bg-surface-muted/40 p-3 space-y-2">
          <p className="text-sm font-medium text-ink">Reward product (Y)</p>
          {rule.get_product_id ? (
            <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm">
              <span className="text-ink">{rule.get_product_name || `Product #${rule.get_product_id}`}</span>
              <button type="button" onClick={() => setRule({ get_product_id: '', get_product_name: '', get_variant_id: '' })}
                className="text-xs font-medium text-red-600 hover:underline">Change</button>
            </div>
          ) : (
            <div className="space-y-2">
              <TextField id="bxgy-product-search" label="Search product" placeholder="Type 2+ characters…"
                value={search} onChange={(e) => setSearch(e.target.value)} error={errors['bxgy_rule.get_product_id']} />
              {lookup.isFetching ? <p className="text-xs text-ink-muted">Searching…</p> : null}
              {lookup.data?.data?.length ? (
                <ul className="max-h-44 divide-y divide-border overflow-y-auto rounded-md border border-border bg-surface text-sm">
                  {lookup.data.data.map((row) => (
                    <li key={row.id}>
                      <button type="button" onClick={() => { setRule({ get_product_id: String(row.id), get_product_name: row.name, get_variant_id: '' }); setSearch('') }}
                        className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-brand/5">
                        <span className="font-medium text-ink">{row.name}</span>
                        {row.part_no ? <span className="text-xs text-ink-muted">{row.part_no}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : trimmed.length >= 2 && !lookup.isFetching ? (
                <p className="text-xs text-ink-muted">No matching products.</p>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function ComboRuleBuilder({ rule, errors, onChange }) {
  const [search, setSearch] = useState('')
  const trimmed = search.trim()
  const lookup = useQuery({
    queryKey: ['admin-offer-combo-product', trimmed],
    queryFn: () => lookupOfferTargets({ type: 'product', q: trimmed }),
    enabled: trimmed.length >= 2,
    staleTime: 30_000,
  })
  const setRule = (patch) => onChange({ ...rule, ...patch })
  const items = rule.items ?? []
  const setItem = (idx, patch) => setRule({ items: items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) })
  const removeItem = (idx) => setRule({ items: items.filter((_, i) => i !== idx) })
  const addProduct = (row) => {
    const def = (row.variants ?? []).find((v) => v.is_default) ?? (row.variants ?? [])[0]
    setRule({
      items: [...items, {
        product_id: String(row.id),
        product_name: row.name,
        variant_id: '',
        qty: '1',
        price: def?.price ?? null,
        variants: row.variants ?? [],
      }],
    })
    setSearch('')
  }

  const unitPrice = (it) => {
    if (it.variant_id && it.variants?.length) {
      const v = it.variants.find((x) => String(x.id) === String(it.variant_id))
      if (v?.price != null) return Number(v.price)
    }
    return it.price != null ? Number(it.price) : 0
  }
  const componentsTotal = items.reduce((sum, it) => sum + unitPrice(it) * Math.max(0, Number(it.qty) || 0), 0)
  const comboPrice = rule.combo_price === '' ? null : Number(rule.combo_price)
  const saving = comboPrice !== null && componentsTotal > 0 ? componentsTotal - comboPrice : null

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">
        Pick at least 2 products and a fixed combo price. Applies automatically when the cart has a full set.
      </p>
      {errors.combo_rule ? <p className="text-xs text-red-600">{errors.combo_rule}</p> : null}
      {errors['combo_rule.items'] ? <p className="text-xs text-red-600">{errors['combo_rule.items']}</p> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="combo-price" label="Fixed combo price (₹)" required type="number" min="1" step="0.01"
          value={rule.combo_price} onChange={(e) => setRule({ combo_price: e.target.value })} error={errors['combo_rule.combo_price']} />
        <TextField id="combo-max-apps" label="Max sets per order (optional)" type="number" min="1" step="1"
          value={rule.max_applications} onChange={(e) => setRule({ max_applications: e.target.value })} error={errors['combo_rule.max_applications']} />
      </div>

      {items.length > 0 && componentsTotal > 0 ? (
        <div className="rounded-md border border-border bg-surface-muted/40 px-3 py-2 text-sm flex flex-wrap items-center gap-x-6 gap-y-1">
          <span>Components total: <strong className="text-ink">₹{componentsTotal.toFixed(2)}</strong></span>
          {saving !== null ? (
            saving > 0
              ? <span className="text-emerald-700 font-medium">Saving: ₹{saving.toFixed(2)} ({Math.floor((saving * 100) / componentsTotal)}%)</span>
              : <span className="text-amber-700 font-medium">Combo price is at or above the components total — won’t apply.</span>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2">
        <p className="text-sm font-medium text-ink">Components ({items.length})</p>
        {items.map((it, idx) => (
          <div key={`${it.product_id}-${idx}`} className="rounded-md border border-border bg-surface p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{it.product_name || `Product #${it.product_id}`}</p>
                {unitPrice(it) > 0 ? <p className="text-xs text-ink-muted">₹{unitPrice(it).toFixed(2)} each</p> : null}
              </div>
              <div className="flex items-center gap-2">
                {it.variants?.length > 1 ? (
                  <select
                    aria-label="Variant"
                    value={it.variant_id}
                    onChange={(e) => setItem(idx, { variant_id: e.target.value })}
                    className="rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-ink"
                  >
                    <option value="">Any variant</option>
                    {it.variants.map((v) => (
                      <option key={v.id} value={String(v.id)}>{v.label || v.part_no || `#${v.id}`}{v.price ? ` (₹${v.price})` : ''}</option>
                    ))}
                  </select>
                ) : null}
                <input
                  type="number" min="1" max="99" step="1" aria-label="Quantity"
                  value={it.qty} onChange={(e) => setItem(idx, { qty: e.target.value })}
                  className="w-20 rounded-md border border-border bg-surface px-2 py-1.5 text-sm text-ink"
                />
                <button type="button" onClick={() => removeItem(idx)} className="text-xs font-medium text-red-600 hover:underline">Remove</button>
              </div>
            </div>
            {errors[`combo_rule.items.${idx}.product_id`] ? <p className="text-xs text-red-600">{errors[`combo_rule.items.${idx}.product_id`]}</p> : null}
            {errors[`combo_rule.items.${idx}.variant_id`] ? <p className="text-xs text-red-600">{errors[`combo_rule.items.${idx}.variant_id`]}</p> : null}
            {errors[`combo_rule.items.${idx}.qty`] ? <p className="text-xs text-red-600">{errors[`combo_rule.items.${idx}.qty`]}</p> : null}
          </div>
        ))}

        <div className="rounded-md border border-border bg-surface-muted/40 p-3 space-y-2">
          <TextField id="combo-product-search" label="Add component product" placeholder="Type 2+ characters…"
            value={search} onChange={(e) => setSearch(e.target.value)} />
          {lookup.isFetching ? <p className="text-xs text-ink-muted">Searching…</p> : null}
          {lookup.data?.data?.length ? (
            <ul className="max-h-44 divide-y divide-border overflow-y-auto rounded-md border border-border bg-surface text-sm">
              {lookup.data.data.map((row) => (
                <li key={row.id}>
                  <button type="button" onClick={() => addProduct(row)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-brand/5">
                    <span className="font-medium text-ink">{row.name}</span>
                    {row.part_no ? <span className="text-xs text-ink-muted">{row.part_no}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : trimmed.length >= 2 && !lookup.isFetching ? (
            <p className="text-xs text-ink-muted">No matching products.</p>
          ) : null}
        </div>
      </div>
    </div>
  )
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
    min_order_value: o.min_order_value == null ? '' : String(o.min_order_value),
    min_quantity: o.min_quantity == null ? '' : String(o.min_quantity),
    new_customers_only: Boolean(o.new_customers_only),
    allow_below_b2b: Boolean(o.allow_below_b2b),
    stock_cap: o.stock_cap == null ? '' : String(o.stock_cap),
    bulk_tiers: o.bulk_tiers?.length
      ? o.bulk_tiers.map((t) => ({ min_quantity: String(t.min_quantity), discount_type: t.discount_type, discount_value: String(t.discount_value) }))
      : EMPTY.bulk_tiers.map((t) => ({ ...t })),
    bxgy_rule: o.bxgy_rule
      ? {
        buy_qty: String(o.bxgy_rule.buy_qty),
        get_qty: String(o.bxgy_rule.get_qty),
        get_mode: o.bxgy_rule.get_mode,
        get_product_id: o.bxgy_rule.get_product_id == null ? '' : String(o.bxgy_rule.get_product_id),
        get_product_name: o.bxgy_rule.get_product_name ?? '',
        get_variant_id: o.bxgy_rule.get_variant_id == null ? '' : String(o.bxgy_rule.get_variant_id),
        get_targets: (o.bxgy_rule.get_targets ?? []).map((t) => ({ ...t })),
        get_discount_type: o.bxgy_rule.get_discount_type,
        get_discount_value: o.bxgy_rule.get_discount_type === 'free' ? '' : String(o.bxgy_rule.get_discount_value ?? ''),
        max_applications: o.bxgy_rule.max_applications == null ? '' : String(o.bxgy_rule.max_applications),
      }
      : { ...EMPTY.bxgy_rule },
    combo_rule: o.combo_rule
      ? {
        combo_price: o.combo_rule.combo_price == null ? '' : String(o.combo_rule.combo_price),
        max_applications: o.combo_rule.max_applications == null ? '' : String(o.combo_rule.max_applications),
        items: (o.combo_rule.items ?? []).map((it) => ({
          product_id: it.product_id == null ? '' : String(it.product_id),
          product_name: it.product_name ?? '',
          variant_id: it.variant_pinned && it.variant_id != null ? String(it.variant_id) : '',
          qty: String(it.qty ?? 1),
          price: it.price ?? null,
          variants: it.variants ?? [],
        })),
      }
      : { ...EMPTY.combo_rule, items: [] },
  }
}

/** The whole record as the API expects it. Times carry an explicit +05:30. */
function toPayload(form) {
  const percentage = form.discount_type === 'percentage'
  const bulk = form.type === 'bulk_pricing'
  const bxgy = form.type === 'buy_x_get_y'
  const combo = form.type === 'combo'
  const cartValue = form.type === 'cart_value'
  const noOwnDiscount = bulk || bxgy || combo
  return {
    ...(bulk ? {
      bulk_tiers: form.bulk_tiers.map((t) => ({
        min_quantity: t.min_quantity === '' ? null : Number(t.min_quantity),
        discount_type: t.discount_type,
        discount_value: t.discount_value === '' ? null : Number(t.discount_value),
      })),
    } : {}),
    ...(bxgy ? {
      bxgy_rule: {
        buy_qty: form.bxgy_rule.buy_qty === '' ? null : Number(form.bxgy_rule.buy_qty),
        get_qty: form.bxgy_rule.get_qty === '' ? null : Number(form.bxgy_rule.get_qty),
        get_mode: form.bxgy_rule.get_mode,
        get_product_id: form.bxgy_rule.get_mode === 'specific' && form.bxgy_rule.get_product_id !== '' ? Number(form.bxgy_rule.get_product_id) : null,
        get_variant_id: form.bxgy_rule.get_mode === 'specific' && form.bxgy_rule.get_variant_id !== '' ? Number(form.bxgy_rule.get_variant_id) : null,
        get_targets: form.bxgy_rule.get_mode === 'pool'
          ? (form.bxgy_rule.get_targets ?? []).map(({ target_type, target_id, excluded }) => ({ target_type, target_id, excluded: Boolean(excluded) }))
          : [],
        get_discount_type: form.bxgy_rule.get_discount_type,
        get_discount_value: form.bxgy_rule.get_discount_type === 'free' || form.bxgy_rule.get_discount_value === '' ? 0 : Number(form.bxgy_rule.get_discount_value),
        max_applications: form.bxgy_rule.max_applications === '' ? null : Number(form.bxgy_rule.max_applications),
      },
    } : {}),
    ...(combo ? {
      combo_rule: {
        combo_price: form.combo_rule.combo_price === '' ? null : Number(form.combo_rule.combo_price),
        max_applications: form.combo_rule.max_applications === '' ? null : Number(form.combo_rule.max_applications),
        items: (form.combo_rule.items ?? []).map((it) => ({
          product_id: it.product_id === '' ? null : Number(it.product_id),
          variant_id: it.variant_id === '' ? null : Number(it.variant_id),
          qty: it.qty === '' ? null : Number(it.qty),
        })),
      },
    } : {}),
    name: form.name.trim(),
    type: form.type,
    discount_type: noOwnDiscount ? null : form.discount_type,
    discount_value: noOwnDiscount || form.discount_value === '' ? null : Number(form.discount_value),
    discount_cap: !noOwnDiscount && percentage && form.discount_cap !== '' ? Number(form.discount_cap) : null,
    applies_to: combo ? 'all' : form.applies_to,
    targets: combo ? [] : form.targets.map((t) => ({ target_type: t.target_type, target_id: t.target_id, excluded: Boolean(t.excluded) })),
    starts_at: istInputToApi(form.starts_at),
    ends_at: istInputToApi(form.ends_at),
    priority: form.priority === '' ? 0 : Number(form.priority),
    badge_text: form.badge_text.trim() || null,
    image_url: form.image_url.trim() || null,
    terms: form.terms.trim() || null,
    min_order_value: cartValue ? (form.min_order_value === '' ? null : Number(form.min_order_value)) : null,
    min_quantity: cartValue || bxgy || combo || form.min_quantity === '' ? null : Number(form.min_quantity),
    new_customers_only: Boolean(form.new_customers_only),
    allow_below_b2b: Boolean(form.allow_below_b2b),
    ...(form.type === 'deal_of_the_day' ? { stock_cap: form.stock_cap === '' ? null : Number(form.stock_cap) } : {}),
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
  applies_to: 'Applies to', starts_at: 'Starts', ends_at: 'Ends', priority: 'Priority', stock_cap: 'Stock cap', badge_text: 'Badge',
  image_url: 'Image URL', terms: 'Terms', targets: 'Targets', state: 'State', bxgy_rule: 'Buy X Get Y rule', bxgy_get_targets: 'Reward pool (Y)', combo_rule: 'Combo rule',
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
              <Select id="offer-type" label="Offer type" value={form.type} onChange={(e) => {
                const type = e.target.value
                set({
                  type,
                  ...(type === 'cart_value' ? { min_quantity: '', ...(form.discount_type === 'special_price' ? { discount_type: 'percentage', discount_cap: '' } : {}) } : (type === 'buy_x_get_y' || type === 'combo') ? { min_quantity: '', min_order_value: '' } : { min_order_value: '' }),
                })
              }} error={errors.type}>
                {types.filter((t) => t.available || t.value === form.type).map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </div>
          </Section>
        ) : null}

        {step === 1 && form.type === 'bulk_pricing' ? (
          <Section title="Quantity tiers">
            <BulkTierBuilder tiers={form.bulk_tiers} errors={errors} problems={bulkTierProblems(form.bulk_tiers)}
              onChange={(bulk_tiers) => set({ bulk_tiers })} />
          </Section>
        ) : null}

        {step === 1 && form.type === 'buy_x_get_y' ? (
          <Section title="Buy X Get Y rule">
            <BxgyRuleBuilder rule={form.bxgy_rule} errors={errors} onChange={(bxgy_rule) => set({ bxgy_rule })} readOnly={readOnly} />
          </Section>
        ) : null}

        {step === 1 && form.type === 'combo' ? (
          <Section title="Combo rule">
            <ComboRuleBuilder rule={form.combo_rule} errors={errors} onChange={(combo_rule) => set({ combo_rule })} />
          </Section>
        ) : null}

        {step === 1 && form.type !== 'bulk_pricing' && form.type !== 'buy_x_get_y' && form.type !== 'combo' ? (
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
                {DISCOUNT_TYPES.filter((d) => form.type !== 'cart_value' || d.value !== 'special_price').map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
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

        {step === 2 && form.type === 'combo' ? (
          <Section title="Targets">
            <p className="text-sm text-ink-muted">Combo components chosen in the Discount step define what this offer applies to.</p>
          </Section>
        ) : null}

        {step === 2 && form.type !== 'combo' ? (
          <Section title={form.type === 'buy_x_get_y' ? 'Targets — What customer buys (X)' : 'Targets'}>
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
                {form.type === 'cart_value' ? (
                  <TextField id="offer-min-order-value" label="Minimum order value (₹)" required type="number" min="1" step="0.01" value={form.min_order_value} onChange={(e) => set({ min_order_value: e.target.value })} error={errors.min_order_value} hint="Eligible cart subtotal after any product offers. Items with another offer do not count." />
                ) : (form.type === 'buy_x_get_y' || form.type === 'combo') ? null : (
                  <TextField id="offer-min-quantity" label="Minimum quantity (optional)" type="number" min="1" step="1" value={form.min_quantity} onChange={(e) => set({ min_quantity: e.target.value })} error={errors.min_quantity} hint="Eligible units across the cart. Applies in the cart only." />
                )}
              </div>
              {form.type === 'deal_of_the_day' ? (
                <div className="sm:w-1/2">
                  <TextField
                    id="offer-stock-cap"
                    label="Stock cap (units, optional)"
                    type="number"
                    min={base?.claimed_qty ? String(base.claimed_qty) : '1'}
                    step="1"
                    value={form.stock_cap}
                    onChange={(e) => set({ stock_cap: e.target.value })}
                    error={errors.stock_cap}
                    hint={base?.stock_cap != null
                      ? `${base.claimed_qty ?? 0} of ${base.stock_cap} claimed (${base.claimed_percent ?? 0}%). Deal stops automatically at 100%.`
                      : 'Max discounted units across orders. Empty: unlimited.'}
                  />
                </div>
              ) : null}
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
              <TextField id="offer-ends" label={form.type === 'deal_of_the_day' ? 'Ends (IST, required)' : 'Ends (IST)'} required={form.type === 'deal_of_the_day'} type="datetime-local" value={form.ends_at} onChange={(e) => set({ ends_at: e.target.value })} error={errors.ends_at} hint={form.type === 'deal_of_the_day' ? 'Required for Deal of the Day. Countdown shows within 72 hours.' : 'Empty: no end.'} />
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
            <div><dt className="text-xs text-ink-muted">Discount</dt><dd className="text-ink">{form.type === 'bulk_pricing' ? form.bulk_tiers.map(tierText).join('; ') : form.type === 'buy_x_get_y' ? bxgyRuleLabel(form.bxgy_rule) : form.type === 'combo' ? comboRuleLabel(form.combo_rule) : discountLabel(form)}</dd></div>
            <div><dt className="text-xs text-ink-muted">Applies to</dt><dd className="text-ink">{form.applies_to === 'all' ? 'All products' : `${includes.length} included`}{excludes.length ? `, ${excludes.length} excluded` : ''}</dd></div>
            <div><dt className="text-xs text-ink-muted">Starts</dt><dd className="text-ink">{form.starts_at ? `${form.starts_at.replace('T', ' ')} IST` : 'On activation'}</dd></div>
            <div><dt className="text-xs text-ink-muted">Ends</dt><dd className="text-ink">{form.ends_at ? `${form.ends_at.replace('T', ' ')} IST` : 'No end'}</dd></div>
            <div><dt className="text-xs text-ink-muted">Conditions</dt><dd className="text-ink">{[form.type === 'cart_value' && form.min_order_value !== '' ? 'Min order ₹' + form.min_order_value : null, form.type !== 'cart_value' && form.type !== 'buy_x_get_y' && form.type !== 'combo' && form.min_quantity !== '' ? 'Min quantity ' + form.min_quantity : null, form.new_customers_only ? 'New customers only' : null].filter(Boolean).join(', ') || 'None'}</dd></div>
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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {step === STEPS.length - 1 || !readOnly ? (
          <div className="flex gap-2">
            {step === STEPS.length - 1 ? (
              <button type="button" onClick={() => goToStep(step - 1)} className={secondaryButton}>Back</button>
            ) : (
              <button type="button" onClick={() => save.mutate(false)} disabled={save.isPending} className={secondaryButton}>
                {save.isPending ? 'Saving…' : isNew ? 'Save draft' : 'Save changes'}
              </button>
            )}
          </div>
        ) : null}
        <div className="flex gap-2 sm:ml-auto sm:justify-end">
          {step === STEPS.length - 1 ? (
            !readOnly ? (
              <Button onClick={() => save.mutate(false)} disabled={save.isPending}>{save.isPending ? 'Saving…' : isNew ? 'Save draft' : 'Save changes'}</Button>
            ) : (
              <button type="button" disabled className={secondaryButton}>Next</button>
            )
          ) : (
            <>
              <button type="button" disabled={step === 0} onClick={() => goToStep(step - 1)} className={secondaryButton}>Back</button>
              <Button onClick={() => goToStep(step + 1)}>Next</Button>
            </>
          )}
        </div>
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
