import { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { countProductsForExport, downloadProductExport, fetchProductExportOptions } from '../api/api'
import { getErrorMessage } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'

const COLUMNS = [
  'Product ID', 'Part No', 'Product Name', 'Brand', 'Category Group',
  'Category', 'Sub-category', 'Price (₹)', 'Stock', 'Visibility',
]

const EMPTY = { q: '', group_id: '', category_id: '', brand_id: '', visibility: '', stock: '', price: '', edits: '' }

const selectClass =
  'w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand disabled:opacity-50'

/** List-page filter → modal starting filters. @param {{ q: string, filter: string }} from */
function initialFilters({ q, filter }) {
  return {
    ...EMPTY,
    q,
    visibility: filter === 'hidden' ? 'hidden_admin' : filter === 'no_image' ? 'no_image' : '',
    edits: filter === 'overridden' ? 'edited' : '',
  }
}

/** @param {{ label: string, children: import('react').ReactNode }} props */
function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink-muted">{label}</span>
      {children}
    </label>
  )
}

/** @param {{ open: boolean, onClose: () => void, from: { q: string, filter: string } }} props */
export function ExportProductsModal({ open, onClose, from }) {
  const [filters, setFilters] = useState(() => initialFilters(from))
  const [debouncedQ, setDebouncedQ] = useState(filters.q)
  const [format, setFormat] = useState(/** @type {'xlsx' | 'csv'} */ ('xlsx'))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(filters.q.trim()), 300)
    return () => clearTimeout(id)
  }, [filters.q])

  useEffect(() => {
    if (!open) return undefined
    /** @param {KeyboardEvent} event */
    function onKey(event) {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, onClose])

  const options = useQuery({
    queryKey: ['admin-product-export-options'],
    queryFn: fetchProductExportOptions,
    enabled: open,
    staleTime: 5 * 60_000,
  })

  const applied = useMemo(() => ({ ...filters, q: debouncedQ }), [filters, debouncedQ])
  const count = useQuery({
    queryKey: ['admin-product-export-count', applied],
    queryFn: () => countProductsForExport(applied),
    enabled: open,
    placeholderData: keepPreviousData,
  })

  const groupId = Number(filters.group_id) || null
  const categories = useMemo(() => {
    const all = options.data?.categories ?? []
    const byId = new Map(all.map((c) => [c.id, c]))
    return all
      .filter((c) => groupId === null || c.group_id === groupId)
      .map((c) => {
        const parent = c.parent_id ? byId.get(c.parent_id) : null
        return { id: c.id, label: parent ? `${parent.name} › ${c.name}` : c.name }
      })
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [options.data, groupId])

  if (!open) return null

  /** @param {keyof typeof EMPTY} key @param {string} value */
  function set(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value, ...(key === 'group_id' ? { category_id: '' } : {}) }))
  }

  async function onExport() {
    setBusy(true)
    setError('')
    try {
      await downloadProductExport({ ...filters, q: filters.q.trim() }, format)
      onClose()
    } catch (e) {
      setError(getErrorMessage(e, 'Export failed. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const total = count.data
  const isFiltered = Object.entries(filters).some(([, v]) => v.trim() !== '')

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" aria-hidden onClick={() => (busy ? null : onClose())} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-products-title"
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg border border-border bg-surface shadow-lg"
      >
        <div className="border-b border-border px-5 py-4 sm:px-6">
          <h2 id="export-products-title" className="text-base font-semibold text-ink">
            Export products
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            One row per product, with storefront values (B2B plus admin edits).
          </p>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-4 sm:px-6">
          {options.isError ? <Alert tone="error">{getErrorMessage(options.error)}</Alert> : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Search">
                <input
                  type="search"
                  value={filters.q}
                  maxLength={100}
                  onChange={(e) => set('q', e.target.value)}
                  placeholder="Name, slug, part no or id"
                  className={selectClass}
                />
              </Field>
            </div>
            <Field label="Category group">
              <select className={selectClass} value={filters.group_id} onChange={(e) => set('group_id', e.target.value)}>
                <option value="">All groups</option>
                {(options.data?.groups ?? []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Category (includes its sub-categories)">
              <select
                className={selectClass}
                value={filters.category_id}
                onChange={(e) => set('category_id', e.target.value)}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Brand">
              <select className={selectClass} value={filters.brand_id} onChange={(e) => set('brand_id', e.target.value)}>
                <option value="">All brands</option>
                {(options.data?.brands ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Visibility">
              <select
                className={selectClass}
                value={filters.visibility}
                onChange={(e) => set('visibility', e.target.value)}
              >
                <option value="">All</option>
                <option value="visible">Visible on storefront</option>
                <option value="not_visible">Not visible (any reason)</option>
                <option value="hidden_admin">Hidden (admin)</option>
                <option value="hidden_parent">Hidden via parent</option>
                <option value="no_image">No image</option>
                <option value="off_b2b">Off in B2B</option>
              </select>
            </Field>
            <Field label="Stock">
              <select className={selectClass} value={filters.stock} onChange={(e) => set('stock', e.target.value)}>
                <option value="">All</option>
                <option value="in">In stock</option>
                <option value="out">Out of stock</option>
              </select>
            </Field>
            <Field label="Price">
              <select className={selectClass} value={filters.price} onChange={(e) => set('price', e.target.value)}>
                <option value="">All</option>
                <option value="priced">Priced</option>
                <option value="unpriced">Unpriced (₹0 or empty)</option>
              </select>
            </Field>
            <Field label="Admin edits">
              <select className={selectClass} value={filters.edits} onChange={(e) => set('edits', e.target.value)}>
                <option value="">All</option>
                <option value="edited">Edited only</option>
                <option value="unedited">Not edited</option>
              </select>
            </Field>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-ink-muted">Columns</p>
            <div className="flex flex-wrap gap-1.5">
              {COLUMNS.map((c) => (
                <span key={c} className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-xs text-ink">
                  {c}
                </span>
              ))}
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 text-xs font-medium text-ink-muted">Format</legend>
            <div className="flex gap-4 text-sm text-ink">
              {[
                ['xlsx', 'Excel (.xlsx)'],
                ['csv', 'CSV'],
              ].map(([value, label]) => (
                <label key={value} className="inline-flex items-center gap-2">
                  <input
                    type="radio"
                    name="export-format"
                    value={value}
                    checked={format === value}
                    onChange={() => setFormat(/** @type {'xlsx' | 'csv'} */ (value))}
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          {error ? <Alert tone="error">{error}</Alert> : null}
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3 text-sm text-ink-muted">
            <span aria-live="polite">
              {count.isError
                ? 'Could not count products'
                : total === undefined
                  ? 'Counting…'
                  : `${total.toLocaleString('en-IN')} product${total === 1 ? '' : 's'} match`}
            </span>
            {isFiltered ? (
              <button
                type="button"
                className="text-brand hover:underline"
                disabled={busy}
                onClick={() => setFilters(EMPTY)}
              >
                Clear filters
              </button>
            ) : null}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="inline-flex items-center rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onExport}
              disabled={busy || total === 0}
              className="inline-flex items-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? 'Exporting…' : `Export ${format === 'csv' ? 'CSV' : 'Excel'}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
