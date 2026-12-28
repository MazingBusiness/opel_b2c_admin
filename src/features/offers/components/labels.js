export const STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'live', label: 'Live' },
  { value: 'paused', label: 'Paused' },
  { value: 'ended', label: 'Ended' },
]

export const DISCOUNT_TYPES = [
  { value: 'percentage', label: 'Percentage off' },
  { value: 'flat', label: 'Flat amount off (₹)' },
  { value: 'special_price', label: 'Special price (₹)' },
]

export const TARGET_TYPES = [
  { value: 'product', label: 'Products' },
  { value: 'category', label: 'Categories' },
  { value: 'group', label: 'Groups' },
  { value: 'brand', label: 'Brands' },
]

/** Row actions the API allows from each shown status (mirrors AdminOfferController::transition). */
export const ACTIONS_BY_STATUS = {
  draft: ['activate'],
  scheduled: ['pause', 'end'],
  live: ['pause', 'end'],
  paused: ['resume', 'end'],
  ended: [],
}

export const ACTION_LABELS = { duplicate: 'Duplicate', activate: 'Activate', pause: 'Pause', resume: 'Resume', end: 'End' }

export const AUDIT_LABELS = {
  created: 'Created', updated: 'Updated', duplicated: 'Duplicated', activated: 'Activated',
  paused: 'Paused', resumed: 'Resumed', ended: 'Ended',
}

const IST = 'Asia/Kolkata'

/** A UTC timestamp from the API, shown in IST. */
export function formatIst(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.toLocaleString('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })} IST`
}

/** Audit/diff timestamps are "Y-m-d H:i:s" in UTC. */
export function formatUtcStampIst(value) {
  if (typeof value !== 'string' || !value) return '—'
  return formatIst(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`)
}

/** API UTC ISO → value for a datetime-local input read as IST wall time. */
export function utcToIstInput(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).map((p) => [p.type, p.value]),
  )
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

/** datetime-local IST wall time → ISO with an explicit +05:30 offset. */
export function istInputToApi(local) {
  if (!local) return null
  return `${local.length === 16 ? `${local}:00` : local}+05:30`
}

export function bxgyRuleLabel(r) {
  if (!r) return 'Buy X Get Y'
  const what = r.get_discount_type === 'free'
    ? 'free (₹1)'
    : r.get_discount_type === 'percentage'
      ? `${Number(r.get_discount_value)}% off`
      : `₹${Number(r.get_discount_value)} off`
  let target = ' of same X'
  if (r.get_mode === 'specific') {
    target = r.get_product_name ? ` ${r.get_product_name}` : ' selected product'
  } else if (r.get_mode === 'pool') {
    const inc = (r.get_targets ?? []).filter((t) => !t.excluded)
    target = inc.length === 1 && inc[0].label?.name
      ? ` ${inc[0].label.name}`
      : ` from Y pool (${inc.length})`
  }
  const cap = r.max_applications ? ` (max ${r.max_applications}×)` : ''
  return `Buy ${r.buy_qty} get ${r.get_qty}${target} ${what}${cap}`
}

export function comboRuleLabel(r) {
  if (!r) return 'Combo'
  const count = r.items?.length ?? 0
  const price = r.combo_price !== '' && r.combo_price != null ? `₹${Number(r.combo_price)}` : '₹—'
  const cap = r.max_applications ? ` (max ${r.max_applications}×)` : ''
  return `${count} ${count === 1 ? 'item' : 'items'} for ${price}${cap}`
}

export function discountLabel(o) {
  const v = Number(o.discount_value)
  if (o.discount_type === 'percentage') return `${v}% off${o.discount_cap ? ` (max ₹${Number(o.discount_cap)})` : ''}`
  if (o.discount_type === 'flat') return `₹${v} off`
  return `Special price ₹${v}`
}

export const keyOfTarget = (t) => `${t.target_type}:${t.target_id}`

export function targetSub(type, row) {
  if (type === 'product') return [row.part_no, row.brand, row.category].filter(Boolean).join(' · ')
  if (type === 'category') return [row.group, row.parent].filter(Boolean).join(' › ')
  return ''
}
