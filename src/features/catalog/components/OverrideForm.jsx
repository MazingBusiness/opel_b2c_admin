import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import DOMPurify from 'dompurify'
import { saveCatalogItem } from '../api/api'
import { Pill } from './CatalogBadges'
import { getErrorMessage, getFieldErrors } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'
import { Button } from '../../../shared/components/Button'

const LABELS = {
  name: 'Name',
  description: 'Description (HTML)',
  thumbnail_img: 'Thumbnail',
  photos: 'Photos',
  tags: 'Tags',
  hsncode: 'HSN code',
  unit: 'Unit',
  min_qty: 'Min order qty',
  piece_per_carton: 'Pieces per carton',
  hidden: 'Storefront visibility',
  sort_order: 'Sort order',
  banner: 'Banner',
  label: 'Variant label',
  unit_price: 'Selling price',
  list_price: 'List price',
  mrp: 'MRP',
  carton_price: 'Carton price',
  current_stock: 'Stock cap',
}

const HINTS = {
  hidden: 'Admin can hide; B2B inactive items stay off regardless.',
  sort_order: 'Lower shows first on the storefront.',
  description: 'Same tags the storefront allows: headings, lists, tables, bold, links (https) and images (https).',
  current_stock: 'Storefront stock = min(B2B stock, this). Can only lower stock; 0 forces out of stock.',
  photos: 'One URL per line.',
  tags: 'Comma separated.',
  unit_price: 'Used by listing, cart and checkout. Must be above 0 and not above MRP or list price.',
  mrp: 'Must be above 0.',
  list_price: 'Must be above 0.',
}

const SECTIONS = [
  { title: 'Price & stock', fields: ['unit_price', 'mrp', 'list_price', 'carton_price', 'current_stock'], grid: true },
  { title: 'Basics', fields: ['name', 'label', 'description', 'tags'] },
  { title: 'Media', fields: ['thumbnail_img', 'banner', 'photos'] },
  { title: 'Selling', fields: ['unit', 'min_qty', 'piece_per_carton', 'hsncode'] },
  { title: 'Visibility', fields: ['hidden', 'sort_order'] },
]
const SECTIONED = new Set(SECTIONS.flatMap((s) => s.fields))
const IMAGE_FIELDS = new Set(['thumbnail_img', 'banner'])
const NUMERIC = ['int', 'qty', 'sort', 'stock', 'money']

const inputClass =
  'w-full rounded-md border bg-surface px-2.5 py-1.5 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand'

/** @param {unknown} v @param {string} kind @param {string} field */
function display(v, kind, field) {
  if (field === 'hidden') return v ? 'Hidden' : 'Visible'
  if (field === 'sort_order' && (v === null || v === undefined)) return 'Default'
  if (v === null || v === undefined) return '—'
  if (Array.isArray(v)) return v.length ? v.join('\n') : '(none)'
  if (v === '') return '(empty)'
  if (kind === 'money') return `₹${v}`
  return String(v)
}

/** Value → input state. */
function toInput(v, kind) {
  if (kind === 'bool') return Boolean(v)
  if (kind === 'urls') return Array.isArray(v) ? v.join('\n') : ''
  return v === null || v === undefined ? '' : String(v)
}

/** Comparable form of a stored value, so "12" and 12.00 match. */
function norm(v, kind) {
  if (v === null || v === undefined) return null
  if (kind === 'bool') return Boolean(v)
  if (NUMERIC.includes(kind)) return Number(v)
  if (Array.isArray(v)) return v.map(String)
  return String(v)
}

/** @param {unknown} a @param {unknown} b */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** @param {import('../api/api').CatalogFieldRow} row */
function initialState(row) {
  const overridden = row.override !== null && row.override !== undefined
  return {
    open: false,
    on: overridden,
    value: overridden ? toInput(row.override, row.kind) : toInput(row.kind === 'bool' ? true : row.b2b, row.kind),
  }
}

/**
 * What this row would send: `{ value }` (null = back to B2B) or `{ error }`.
 * An override equal to the B2B value is treated as "use B2B" so it never freezes the field.
 */
function desired(state, row) {
  if (!state.on) return { value: null }
  const kind = row.kind
  let value
  if (kind === 'bool') value = Boolean(state.value)
  else if (kind === 'urls') value = String(state.value).split('\n').map((s) => s.trim()).filter(Boolean)
  else if (NUMERIC.includes(kind)) {
    const raw = String(state.value).trim()
    const n = Number(raw)
    if (raw === '' || !Number.isFinite(n)) return { error: 'Enter a number, or reset to B2B.' }
    value = n
  } else {
    value = String(state.value)
    // Laravel turns '' into null, so a blank text override can't be stored: treat blank as "use B2B".
    if (value.trim() === '') return { value: null }
  }
  // Untouched existing override: keep it as is (don't flag it as a change on load).
  if (row.overridden && same(norm(value, kind), norm(row.override, kind))) return { value }
  const b2b = kind === 'bool' ? Boolean(row.b2b) : norm(row.b2b, kind)
  if (same(norm(value, kind), b2b)) return { value: null }
  return { value }
}

/** @param {{ src: unknown }} props */
function Thumb({ src }) {
  const [broken, setBroken] = useState(false)
  if (typeof src !== 'string' || !src || broken) return null
  return (
    <img
      src={src}
      alt=""
      onError={() => setBroken(true)}
      className="h-16 w-16 shrink-0 rounded-md border border-border bg-surface-muted object-contain"
    />
  )
}

const DESCRIPTION_TAGS = [
  'p', 'br', 'hr', 'div', 'span', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i', 'u', 's',
  'small', 'sub', 'sup', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'a', 'img',
]

/** Admin preview of description HTML: same allowlist idea as the backend, no scripts or handlers. */
function safeDescriptionHtml(html) {
  return DOMPurify.sanitize(String(html ?? ''), {
    ALLOWED_TAGS: DESCRIPTION_TAGS,
    ALLOWED_ATTR: ['href', 'src', 'alt'],
    ALLOWED_URI_REGEXP: /^https:/i,
  })
}

/** Plain text of an HTML string. DOMParser documents are inert (no scripts, no image loads). */
function htmlText(html) {
  const doc = new DOMParser().parseFromString(String(html ?? ''), 'text/html')
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

/** @param {unknown} v @param {import('../api/api').CatalogFieldRow} row */
function shown(v, row) {
  if (row.field === 'description' && typeof v === 'string') return htmlText(v) || '(empty)'
  if (row.kind === 'urls' && Array.isArray(v)) return v.length ? `${v.length} photo${v.length === 1 ? '' : 's'}` : '(none)'
  return display(v, row.kind, row.field)
}

const PREVIEW_CLASS =
  'rounded-md border border-dashed border-border bg-surface-muted/40 px-3 py-2 text-sm text-ink [&_a]:text-brand [&_a]:underline [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_h4]:font-semibold [&_img]:max-h-40 [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_table]:my-2 [&_td]:border [&_td]:border-border [&_td]:px-2 [&_th]:border [&_th]:border-border [&_th]:px-2 [&_ul]:list-disc [&_ul]:pl-5'

/**
 * @typedef {{
 *   entity: import('../api/api').CatalogEntity, id: number, version: number,
 *   fields: import('../api/api').CatalogFieldRow[], suffix?: string,
 * }} OverridePart
 * @typedef {import('../api/api').CatalogFieldRow & { key: string, part: number, label: string }} FormRow
 */

/** @param {OverridePart[]} parts @returns {FormRow[]} */
function rowsOf(parts) {
  const seen = new Set(parts[0]?.fields.map((f) => f.field) ?? [])
  return parts.flatMap((p, part) =>
    p.fields.map((f) => {
      const base = LABELS[f.field] ?? f.field
      const label = part > 0 && p.suffix && seen.has(f.field) ? `${base} (${p.suffix})` : base
      return { ...f, key: `${part}:${f.field}`, part, label }
    }),
  )
}

/** @param {ReturnType<typeof desired>} plan @param {FormRow} row */
const isDirty = (plan, row) => Boolean(plan.error) || !same(norm(plan.value, row.kind), norm(row.override, row.kind))

/**
 * Field editor: each row shows the live storefront value with Edit / Reset to B2B.
 * Several parts (product + its default variant) share one save bar; each part is saved
 * with its own version, one after the other, and only the parts that failed stay dirty.
 * @param {{
 *   parts: OverridePart[], title?: string, onDirtyChange?: (dirty: boolean) => void,
 * }} props
 */
export function OverrideForm({ parts, title, onDirtyChange }) {
  const queryClient = useQueryClient()
  const rows = rowsOf(parts)
  const [state, setState] = useState(() => Object.fromEntries(rows.map((r) => [r.key, initialState(r)])))
  const [showErrors, setShowErrors] = useState(false)
  const [onlyEdited, setOnlyEdited] = useState(false)
  const [flash, setFlash] = useState('')
  const [busy, setBusy] = useState(false)
  const [failures, setFailures] = useState(/** @type {Record<number, unknown>} */ ({}))

  const plans = Object.fromEntries(rows.map((r) => [r.key, desired(state[r.key] ?? initialState(r), r)]))
  const dirty = rows.filter((r) => isDirty(plans[r.key], r))
  const anyDirty = dirty.length > 0

  useEffect(() => {
    onDirtyChange?.(anyDirty)
  }, [anyDirty, onDirtyChange])
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])

  // After a refetch (new versions), rows that now match the server close; failed edits stay.
  const signature = parts.map((p) => `${p.entity}:${p.id}:${p.version}`).join('|')
  useEffect(() => {
    setState((prev) =>
      Object.fromEntries(
        rows.map((r) => {
          const s = prev[r.key]
          return [r.key, s && isDirty(desired(s, r), r) ? s : initialState(r)]
        }),
      ),
    )
    // rows is derived from parts, which the signature tracks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  /** @param {string} key @param {Partial<{ open: boolean, on: boolean, value: unknown }>} patch */
  function set(key, patch) {
    setState((prev) => ({ ...prev, [key]: { ...(prev[key] ?? { open: false, on: false, value: '' }), ...patch } }))
    setFlash('')
  }

  /** @param {FormRow} row */
  function edit(row) {
    const s = state[row.key] ?? initialState(row)
    // Start from what the storefront shows now.
    if (s.on) set(row.key, { open: true })
    else set(row.key, { open: true, on: true, value: toInput(row.kind === 'bool' ? !row.effective : row.effective ?? row.b2b, row.kind) })
  }

  /** @param {FormRow} row */
  const cancel = (row) => set(row.key, initialState(row))
  /** @param {FormRow} row */
  const resetToB2b = (row) => set(row.key, { open: false, on: false })

  function discard() {
    setState(Object.fromEntries(rows.map((r) => [r.key, initialState(r)])))
    setShowErrors(false)
    setFailures({})
    setFlash('')
  }

  async function submit() {
    setShowErrors(true)
    if (dirty.some((r) => plans[r.key].error)) return
    setBusy(true)
    setFlash('')
    /** @type {Record<number, unknown>} */
    const failed = {}
    let saved = 0
    for (const [index, part] of parts.entries()) {
      const mine = dirty.filter((r) => r.part === index)
      if (!mine.length) continue
      /** @type {Record<string, unknown>} */
      const body = {}
      for (const r of mine) body[r.field] = plans[r.key].value
      try {
        await saveCatalogItem(part.entity, part.id, { expected_version: part.version, fields: body })
        saved += 1
      } catch (e) {
        failed[index] = e
      }
    }
    setFailures(failed)
    if (saved) {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-catalog-item'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-catalog-list'] }),
      ])
    }
    setBusy(false)
    if (!Object.keys(failed).length) {
      setShowErrors(false)
      setFlash('Saved. The storefront uses the new values right away (listings may be cached up to a minute).')
    } else if (saved) {
      setFlash('Some changes were saved. The ones still marked Unsaved need fixing.')
    }
  }

  function loadLatest() {
    discard()
    queryClient.invalidateQueries({ queryKey: ['admin-catalog-item'] })
  }

  const editedCount = rows.filter((r) => r.overridden).length
  const groups = [
    ...SECTIONS.map((s) => ({ ...s, rows: rows.filter((r) => s.fields.includes(r.field)) })),
    { title: 'Other', grid: false, rows: rows.filter((r) => !SECTIONED.has(r.field)) },
  ]
    .map((g) => ({ ...g, rows: onlyEdited ? g.rows.filter((r) => r.overridden || dirty.includes(r)) : g.rows }))
    .filter((g) => g.rows.length)

  /** @param {FormRow} row @param {string} inputId @param {string | undefined} err */
  function renderInput(row, inputId, err) {
    const s = state[row.key] ?? initialState(row)
    const cls = [inputClass, err ? 'border-red-500' : 'border-border'].join(' ')
    if (row.kind === 'bool') {
      return (
        <select id={inputId} value={s.value ? 'hidden' : 'visible'} onChange={(e) => set(row.key, { value: e.target.value === 'hidden' })} className={cls}>
          <option value="hidden">Hidden on storefront</option>
          <option value="visible">Visible (if B2B is active)</option>
        </select>
      )
    }
    if (row.kind === 'text' || row.kind === 'urls') {
      return (
        <textarea id={inputId} rows={row.kind === 'text' ? 8 : 3} value={String(s.value)} onChange={(e) => set(row.key, { value: e.target.value })} className={[cls, 'font-mono text-xs'].join(' ')} />
      )
    }
    return (
      <input
        id={inputId}
        type={NUMERIC.includes(row.kind) ? 'number' : 'text'}
        step={row.kind === 'money' ? '0.01' : '1'}
        min={row.kind === 'sort' ? undefined : row.kind === 'qty' ? 1 : 0}
        max={row.kind === 'stock' && typeof row.b2b === 'number' ? row.b2b : undefined}
        value={String(s.value)}
        onChange={(e) => set(row.key, { value: e.target.value })}
        className={cls}
      />
    )
  }

  /** @param {FormRow} row */
  function renderRow(row) {
    const s = state[row.key] ?? initialState(row)
    const plan = plans[row.key]
    const part = parts[row.part]
    const err = (showErrors && plan.error) || getFieldErrors(failures[row.part])[`fields.${row.field}`]
    const inputId = `${part.entity}-${part.id}-${row.field}`
    const pending = dirty.includes(row)
    const resetting = pending && !s.on
    const sameAsB2b = s.on && !plan.error && plan.value === null
    const live = resetting ? row.b2b : row.effective
    return (
      <div
        key={row.key}
        className={['rounded-md border px-3 py-2.5', pending ? 'border-amber-300 bg-amber-50/40' : s.open ? 'border-brand/40 bg-brand/5' : 'border-border'].join(' ')}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={inputId} title={row.field} className="text-xs font-medium text-ink-muted">
                {row.label}
              </label>
              {row.overridden && !resetting ? <Pill tone="info">Edited</Pill> : null}
              {resetting ? <Pill tone="warn">Resets to B2B on save</Pill> : pending ? <Pill tone="warn">Unsaved</Pill> : null}
            </div>
            {!s.open ? (
              <div className="mt-1 flex items-start gap-3">
                {IMAGE_FIELDS.has(row.field) ? <Thumb src={live} /> : null}
                <p className="line-clamp-2 min-w-0 whitespace-pre-wrap break-words text-sm font-medium text-ink">{shown(live, row)}</p>
              </div>
            ) : null}
            {!s.open && row.overridden && !resetting ? (
              <p className="mt-0.5 line-clamp-1 break-words text-xs text-ink-muted">B2B: {shown(row.field === 'hidden' ? false : row.b2b, row)}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-3 text-xs font-medium">
            {s.open || resetting ? (
              <button type="button" disabled={busy} onClick={() => cancel(row)} className="text-ink-muted hover:text-ink hover:underline disabled:opacity-50">
                {resetting ? 'Undo' : 'Cancel'}
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => edit(row)} className="text-brand hover:underline disabled:opacity-50">
                Edit
              </button>
            )}
            {(row.overridden && !resetting) || (s.open && s.on && row.overridden) ? (
              <button type="button" disabled={busy} onClick={() => resetToB2b(row)} className="text-red-700 hover:underline disabled:opacity-50">
                Reset to B2B
              </button>
            ) : null}
          </div>
        </div>
        {s.open ? (
          <div className="mt-2 space-y-1.5">
            {renderInput(row, inputId, err)}
            {err ? (
              <p className="text-xs text-red-600">{err}</p>
            ) : sameAsB2b && row.overridden ? (
              <p className="text-xs text-amber-700">Same as B2B, so saving resets it to B2B.</p>
            ) : HINTS[row.field] ? (
              <p className="text-xs text-ink-muted">{HINTS[row.field]}</p>
            ) : null}
            <p className="line-clamp-2 break-words text-xs text-ink-muted">B2B: {shown(row.field === 'hidden' ? false : row.b2b, row)}</p>
            {row.field === 'description' && String(s.value).trim() ? (
              <div>
                <p className="mb-1 text-xs font-medium text-ink-muted">Preview</p>
                <div className={PREVIEW_CLASS} dangerouslySetInnerHTML={{ __html: safeDescriptionHtml(s.value) }} />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <section className="rounded-lg border border-border bg-surface shadow-sm">
      <div className="flex flex-col gap-2 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-ink">{title ?? 'Fields'}</h2>
          <p className="text-xs text-ink-muted">
            {editedCount ? `${editedCount} edited, the rest come from B2B` : 'Everything comes from B2B'}
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-sm text-ink-muted">
          <input type="checkbox" checked={onlyEdited} onChange={(e) => setOnlyEdited(e.target.checked)} />
          Show edited only
        </label>
      </div>

      {flash || Object.keys(failures).length ? (
        <div className="space-y-3 px-5 pt-4">
          {flash ? <Alert tone={Object.keys(failures).length ? 'info' : 'success'}>{flash}</Alert> : null}
          {Object.entries(failures).map(([index, error]) => {
            const label = parts.length > 1 ? `${parts[Number(index)].suffix ?? 'Fields'}: ` : ''
            return /** @type {any} */ (error)?.response?.status === 409 ? (
              <Alert key={index} tone="error">
                <span>{label}{getErrorMessage(error)}</span>{' '}
                <button type="button" className="font-semibold underline" onClick={loadLatest}>
                  Load latest (discards edits here)
                </button>
              </Alert>
            ) : (
              <Alert key={index} tone="error">{label}{getErrorMessage(error)}</Alert>
            )
          })}
        </div>
      ) : null}

      <div className="space-y-6 px-5 py-5">
        {groups.length === 0 ? <p className="text-sm text-ink-muted">No edited fields.</p> : null}
        {groups.map((g) => (
          <div key={g.title}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{g.title}</h3>
            <div className={g.grid ? 'grid gap-2 sm:grid-cols-2' : 'space-y-2'}>{g.rows.map(renderRow)}</div>
          </div>
        ))}
      </div>

      {anyDirty ? (
        <div className="sticky bottom-0 z-10 flex items-center justify-between gap-3 rounded-b-lg border-t border-border bg-surface/95 px-5 py-3 backdrop-blur">
          <p className="text-sm font-medium text-ink">
            {dirty.length} unsaved change{dirty.length === 1 ? '' : 's'}
          </p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={busy} onClick={discard} className="rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium text-ink hover:border-brand disabled:opacity-50">
              Discard
            </button>
            <Button disabled={busy} onClick={submit}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
