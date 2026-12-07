import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { HiOutlineArrowDown, HiOutlineArrowUp, HiOutlineX } from 'react-icons/hi'
import { lookupHome } from '../api/api'

const inputClass =
  'mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand'
const iconButton =
  'inline-flex items-center rounded border border-border bg-surface p-1 text-ink-muted hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40'

/** @param {{ src?: string | null }} props */
function Img({ src }) {
  return src
    ? <img src={src} alt="" className="h-8 w-8 shrink-0 rounded border border-border object-contain" loading="lazy" />
    : <span className="h-8 w-8 shrink-0 rounded border border-dashed border-border" aria-hidden />
}

/**
 * Search box with a result dropdown. Products need 2+ characters; brands and
 * categories list on focus.
 * @param {{
 *   id: string, label: string, type: 'product' | 'brand' | 'category', groupId?: number,
 *   placeholder: string, disabled?: boolean, hint?: string, error?: string,
 *   isPicked: (row: import('../api/api').LookupRow) => boolean,
 *   onPick: (row: import('../api/api').LookupRow) => void,
 * }} props
 */
export function LookupPicker({ id, label, type, groupId, placeholder, disabled, hint, error, isPicked, onPick }) {
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250)
    return () => clearTimeout(t)
  }, [q])

  const enabled = open && !disabled && (type !== 'product' || debounced.length >= 2)
  const results = useQuery({
    queryKey: ['admin-home-lookup', type, groupId ?? null, debounced],
    queryFn: () => lookupHome({ type, q: debounced || undefined, group_id: groupId || undefined }),
    enabled,
    staleTime: 30_000,
  })

  const rows = results.data ?? []

  return (
    <div className="relative">
      <label htmlFor={id} className="block text-xs font-medium text-ink">{label}</label>
      <input
        id={id}
        value={q}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className={[inputClass, error ? 'border-red-500' : '', disabled ? 'opacity-50' : ''].join(' ')}
      />
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
      {enabled ? (
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border border-border bg-surface py-1 shadow-lg">
          {results.isFetching && rows.length === 0 ? <li className="px-3 py-2 text-xs text-ink-muted">Searching…</li> : null}
          {!results.isFetching && rows.length === 0 ? <li className="px-3 py-2 text-xs text-ink-muted">No matches.</li> : null}
          {rows.map((row) => {
            const picked = isPicked(row)
            return (
              <li key={`${row.id}-${row.part_no ?? ''}`}>
                <button
                  type="button"
                  disabled={picked}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { onPick(row); setQ('') }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-muted disabled:cursor-default disabled:opacity-40"
                >
                  <Img src={row.image} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{row.name}</span>
                    {type === 'product' ? (
                      <span className="block truncate text-xs text-ink-muted">
                        {[row.part_no, row.brand, row.in_stock === false ? 'out of stock' : null].filter(Boolean).join(' · ')}
                      </span>
                    ) : null}
                  </span>
                  {picked ? <span className="text-xs text-ink-muted">Added</span> : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}

/**
 * Ordered picks with move, remove and an optional image URL override.
 * @param {{
 *   items: Array<{ key: string, name: string | null, sub?: string | null, image?: string | null, image_url?: string }>,
 *   onMove: (i: number, d: number) => void, onRemove: (i: number) => void,
 *   onImage?: (i: number, url: string) => void, imageError?: (i: number) => string | undefined,
 *   empty: string,
 * }} props
 */
export function PickList({ items, onMove, onRemove, onImage, imageError, empty }) {
  if (items.length === 0) return <p className="text-xs text-ink-muted">{empty}</p>
  return (
    <ol className="space-y-2">
      {items.map((it, i) => (
        <li key={it.key} className="rounded-md border border-border p-2">
          <div className="flex items-center gap-2">
            <span className="w-5 text-xs text-ink-muted">{i + 1}</span>
            <Img src={(it.image_url && /^https:\/\//.test(it.image_url) ? it.image_url : null) ?? it.image} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-ink">{it.name ?? it.key}</span>
              {it.sub ? <span className="block truncate text-xs text-ink-muted">{it.sub}</span> : null}
            </span>
            <button type="button" className={iconButton} disabled={i === 0} onClick={() => onMove(i, -1)} aria-label="Move up"><HiOutlineArrowUp className="h-3.5 w-3.5" aria-hidden /></button>
            <button type="button" className={iconButton} disabled={i === items.length - 1} onClick={() => onMove(i, 1)} aria-label="Move down"><HiOutlineArrowDown className="h-3.5 w-3.5" aria-hidden /></button>
            <button type="button" className={iconButton} onClick={() => onRemove(i)} aria-label="Remove"><HiOutlineX className="h-3.5 w-3.5" aria-hidden /></button>
          </div>
          {onImage ? (
            <div className="mt-2 pl-7">
              <input
                value={it.image_url ?? ''}
                placeholder="Image URL override (optional, https://…)"
                onChange={(e) => onImage(i, e.target.value)}
                className={[inputClass, 'mt-0 py-1 text-xs', imageError?.(i) ? 'border-red-500' : ''].join(' ')}
              />
              {imageError?.(i) ? <p className="mt-1 text-xs text-red-600">{imageError(i)}</p> : null}
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  )
}
