import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { HiOutlineX } from 'react-icons/hi'
import { lookupOfferTargets } from '../api/api'
import { TARGET_TYPES, keyOfTarget, targetSub } from './labels'
import { getErrorMessage } from '../../../shared/api/client'

const inputClass = 'rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand disabled:bg-surface-muted'
const smallButton = 'rounded-md border border-border px-2 py-1 text-xs font-medium text-ink hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40'


/**
 * Search and page through products, categories, groups or brands, and add them as includes or excludes.
 * @param {{
 *   targets: Array<{ target_type: string, target_id: number, excluded: boolean, label: object }>,
 *   onAdd: (type: string, row: object, excluded: boolean) => void,
 *   allowInclude: boolean, productOnly: boolean, disabled?: boolean,
 * }} props
 */
export function TargetPicker({ targets, onAdd, allowInclude, productOnly, disabled, lookup = lookupOfferTargets, types = null }) {
  const [type, setType] = useState('product')
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(q.trim()); setPage(1) }, 250)
    return () => clearTimeout(t)
  }, [q])

  const activeType = productOnly ? 'product' : type
  const needsInput = activeType === 'product' && debounced.length < 2 && !categoryId
  const results = useQuery({
    queryKey: ['admin-offers-lookup', activeType, debounced, activeType === 'product' ? categoryId : '', page],
    queryFn: () => lookup({
      type: activeType,
      q: debounced || undefined,
      category_id: activeType === 'product' && categoryId ? Number(categoryId) : undefined,
      page,
    }),
    enabled: !disabled && !needsInput,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
  const categories = useQuery({
    queryKey: ['admin-offers-lookup', 'category', '', '', 1],
    queryFn: () => lookup({ type: 'category' }),
    enabled: !disabled && activeType === 'product',
    staleTime: 300_000,
  })

  const rows = needsInput ? [] : results.data?.data ?? []
  const meta = results.data?.meta
  const picked = new Map(targets.map((t) => [keyOfTarget(t), t.excluded]))

  return (
    <div className="rounded-md border border-border p-3">
      <div className="flex flex-wrap gap-1.5">
        {(types ?? TARGET_TYPES).map((t) => {
          const off = productOnly && t.value !== 'product'
          return (
            <button
              key={t.value}
              type="button"
              disabled={disabled || off}
              title={off ? 'A special price can only target products' : undefined}
              aria-pressed={activeType === t.value}
              onClick={() => { setType(t.value); setPage(1) }}
              className={['rounded-md border px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40', activeType === t.value ? 'border-brand bg-brand text-ink-inverse' : 'border-border text-ink-muted hover:border-brand hover:text-brand'].join(' ')}
            >
              {t.label}
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={q}
          disabled={disabled}
          maxLength={100}
          onChange={(e) => setQ(e.target.value)}
          placeholder={activeType === 'product' ? 'Search product name or MZ part number' : `Search ${activeType} name`}
          aria-label="Search targets"
          className={`${inputClass} w-full`}
        />
        {activeType === 'product' ? (
          <select
            aria-label="Filter by category"
            value={categoryId}
            disabled={disabled}
            onChange={(e) => { setCategoryId(e.target.value); setPage(1) }}
            className={`${inputClass} sm:max-w-xs`}
          >
            <option value="">All categories</option>
            {(categories.data?.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>{[c.group, c.parent, c.name].filter(Boolean).join(' › ')}</option>
            ))}
          </select>
        ) : null}
      </div>

      <div className="mt-3 max-h-80 overflow-auto rounded-md border border-border">
        {needsInput ? (
          <p className="px-3 py-6 text-center text-xs text-ink-muted">Type at least 2 characters, or pick a category.</p>
        ) : results.isError ? (
          <p className="px-3 py-6 text-center text-xs text-red-600">{getErrorMessage(results.error)}</p>
        ) : results.isPending ? (
          <p className="px-3 py-6 text-center text-xs text-ink-muted">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-ink-muted">No matches.</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((row) => {
              const state = picked.get(`${activeType}:${row.id}`)
              const sub = targetSub(activeType, row)
              return (
                <li key={row.id} className="flex items-center gap-2 px-3 py-2">
                  {row.image ? <img src={row.image} alt="" className="h-8 w-8 shrink-0 rounded border border-border object-contain" loading="lazy" /> : null}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">{row.name}</span>
                    {sub ? <span className="block truncate text-xs text-ink-muted">{sub}</span> : null}
                  </span>
                  {state !== undefined ? (
                    <span className="text-xs text-ink-muted">{state ? 'Excluded' : 'Included'}</span>
                  ) : (
                    <>
                      {allowInclude ? <button type="button" disabled={disabled} onClick={() => onAdd(activeType, row, false)} className={smallButton}>Include</button> : null}
                      <button type="button" disabled={disabled} onClick={() => onAdd(activeType, row, true)} className={smallButton}>Exclude</button>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {meta && meta.last_page > 1 ? (
        <div className="mt-2 flex items-center justify-between text-xs text-ink-muted">
          <span>{meta.total} results · page {meta.current_page} of {meta.last_page}</span>
          <div className="flex gap-2">
            <button type="button" className={smallButton} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button type="button" className={smallButton} disabled={page >= meta.last_page} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** @param {{ title: string, items: Array<object>, onRemove: (t: object) => void, empty: string, disabled?: boolean }} props */
export function TargetList({ title, items, onRemove, empty, disabled }) {
  return (
    <div>
      <p className="text-sm font-medium text-ink">{title} <span className="font-normal text-ink-muted">({items.length})</span></p>
      {items.length === 0 ? <p className="mt-1 text-xs text-ink-muted">{empty}</p> : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {items.map((t) => (
            <li key={keyOfTarget(t)} className={['inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs', t.excluded ? 'border-red-200 bg-red-50 text-red-700' : 'border-brand/30 bg-brand/5 text-brand-dark'].join(' ')}>
              <span className="text-[10px] uppercase opacity-70">{t.target_type}</span>
              <span>{t.label?.name ?? `#${t.target_id}`}{t.target_type === 'product' && t.label?.part_no ? ` (${t.label.part_no})` : ''}</span>
              {!disabled ? (
                <button type="button" onClick={() => onRemove(t)} aria-label={`Remove ${t.label?.name ?? t.target_id}`} className="hover:opacity-70">
                  <HiOutlineX className="h-3 w-3" aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
