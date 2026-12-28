import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi'
import { lookupOfferTargets } from '../../offers/api/api'
import { EMPTY_SLIDE, EMPTY_TAB, EMPTY_TILE } from './form'

const inputClass =
  'mt-1 w-full rounded-md border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand'
const smallButton =
  'inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40'

const SOURCE_LABEL = {
  deal_of_the_day: 'All live Deal of the Day offers',
  live_offers: 'All live offers',
  offer_ids: 'Selected offers',
  category: 'Live offers in a category',
  wallet_coupons: 'Wallet coupons',
  bulk_offers: 'All live bulk pricing offers',
  combo_offers: 'All live combos',
}

/**
 * @param {{ id: string, label: string, value: string | number, onChange: (v: string) => void, error?: string, hint?: string, type?: string, placeholder?: string, className?: string, maxLength?: number }} props
 */
function Field({ id, label, value, onChange, error, hint, type = 'text', placeholder, className = '', maxLength }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs font-medium text-ink">{label}</label>
      <input
        id={id}
        type={type}
        value={value ?? ''}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        className={[inputClass, error ? 'border-red-500' : 'border-border'].join(' ')}
      />
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  )
}

/** @param {{ id: string, label: string, value: string, onChange: (v: string) => void, options: Array<[string, string]>, error?: string }} props */
function Select({ id, label, value, onChange, options, error }) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-ink">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={[inputClass, error ? 'border-red-500' : 'border-border'].join(' ')}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
    </div>
  )
}

/** @param {{ src: string }} props */
function Thumb({ src }) {
  if (!/^https:\/\//.test(src || '')) return null
  return <img src={src} alt="" className="h-14 w-24 shrink-0 rounded border border-border object-cover" loading="lazy" />
}

/** Category typeahead over the Offers lookup (Offers permission only). */
function CategoryPick({ id, value, onChange, error }) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState(/** @type {string | null} */ (null))
  const search = useQuery({
    queryKey: ['offers-page-category-lookup', q],
    queryFn: () => lookupOfferTargets({ type: 'category', q }),
    enabled: q.trim().length >= 2,
  })
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-ink">Category</label>
      <p className="mt-1 text-xs text-ink-muted">
        {value ? 'Selected: ' + (picked ?? 'category #' + value) + ' ' : 'None selected. '}
        {value ? <button type="button" className="font-semibold text-brand underline" onClick={() => { onChange(''); setPicked(null) }}>Clear</button> : null}
      </p>
      <input id={id} value={q} placeholder="Type 2+ letters to search" onChange={(e) => setQ(e.target.value)} className={[inputClass, error ? 'border-red-500' : 'border-border'].join(' ')} />
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
      {q.trim().length >= 2 && search.data ? (
        <ul className="mt-1 max-h-40 overflow-y-auto rounded-md border border-border">
          {search.data.data.slice(0, 10).map((row) => (
            <li key={row.id}>
              <button type="button" className="w-full px-3 py-1.5 text-left text-sm hover:bg-surface-muted" onClick={() => { onChange(String(row.id)); setPicked(row.name); setQ('') }}>
                {row.name}{row.parent ? <span className="text-xs text-ink-muted"> · {row.parent}</span> : null}
              </button>
            </li>
          ))}
          {search.data.data.length === 0 ? <li className="px-3 py-1.5 text-xs text-ink-muted">No matches.</li> : null}
        </ul>
      ) : null}
    </div>
  )
}

/** @param {{ label: string, ids: number[], onChange: (ids: number[]) => void, options: Array<{ id: number, label: string }>, empty: string, error?: string }} props */
function CheckList({ label, ids, onChange, options, empty, error }) {
  const toggle = (id) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])
  return (
    <fieldset>
      <legend className="text-xs font-medium text-ink">{label}</legend>
      {options.length === 0 ? <p className="mt-1 text-xs text-ink-muted">{empty}</p> : (
        <div className="mt-1 max-h-48 space-y-1 overflow-y-auto rounded-md border border-border p-2">
          {options.map((o) => (
            <label key={o.id} className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" className="accent-brand" checked={ids.includes(o.id)} onChange={() => toggle(o.id)} />
              {o.label}
            </label>
          ))}
        </div>
      )}
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
    </fieldset>
  )
}

/**
 * @param {{
 *   section: Record<string, any>, index: number, errors: Record<string, string>,
 *   meta: import('../api/api').TemplateMeta, tones: string[],
 *   offers: Array<{ id: number, label: string }>, coupons: Array<{ id: number, label: string }>,
 *   onChange: (next: Record<string, any>) => void,
 * }} props
 */
export function OffersSectionEditor({ section, index, errors, meta, tones, offers, coupons, onChange }) {
  const err = (/** @type {string} */ path) => errors['sections.' + index + '.' + path]
  const set = (/** @type {Record<string, any>} */ patch) => onChange({ ...section, ...patch })
  const setVis = (patch) => set({ visibility: { ...section.visibility, ...patch } })
  const setSource = (patch) => set({ source: { ...section.source, ...patch } })
  const base = 'op' + index
  const listSet = (key, i, patch) => set({ [key]: section[key].map((x, j) => (j === i ? { ...x, ...patch } : x)) })
  const listDrop = (key, i) => set({ [key]: section[key].filter((_, j) => j !== i) })

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        <Select id={base + '-variant'} label="Variant" value={section.variant} onChange={(v) => set({ variant: v })} options={meta.variants.map((v) => [v, v.replaceAll('_', ' ')])} error={err('variant')} />
        <Field id={base + '-title'} label="Title" value={section.title} onChange={(v) => set({ title: v })} maxLength={40} error={err('title')} hint="Up to 40 characters." />
        <Field id={base + '-subtitle'} label="Subtitle" value={section.subtitle} onChange={(v) => set({ subtitle: v })} maxLength={80} error={err('subtitle')} hint="Up to 80 characters." />
        <Select id={base + '-tone'} label="Tone" value={section.tone} onChange={(v) => set({ tone: v })} options={[['', 'Default'], ...tones.map((t) => [t, t])]} error={err('tone')} />
      </div>

      <fieldset className="rounded-md border border-border p-3">
        <legend className="px-1 text-xs font-semibold text-ink">Visibility</legend>
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="accent-brand" checked={section.visibility.desktop} onChange={(e) => setVis({ desktop: e.target.checked })} /> Desktop</label>
          <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="accent-brand" checked={section.visibility.mobile} onChange={(e) => setVis({ mobile: e.target.checked })} /> Mobile</label>
          <Field id={base + '-starts'} type="datetime-local" label="Shows from (IST)" value={section.visibility.starts_at} onChange={(v) => setVis({ starts_at: v })} error={err('visibility.starts_at')} hint="Empty: as soon as published." />
          <Field id={base + '-ends'} type="datetime-local" label="Shows until (IST)" value={section.visibility.ends_at} onChange={(v) => setVis({ ends_at: v })} error={err('visibility.ends_at')} hint="Empty: no end." />
        </div>
      </fieldset>

      {meta.items ? (
        <fieldset className="rounded-md border border-border p-3">
          <legend className="px-1 text-xs font-semibold text-ink">Source</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <Select id={base + '-kind'} label="Fill from" value={section.source.kind} onChange={(v) => setSource({ kind: v })} options={meta.sources.map((k) => [k, SOURCE_LABEL[k] ?? k])} error={err('source.kind')} />
            <Field id={base + '-min'} type="number" label={'Minimum items (' + meta.items.min + '–' + meta.items.max + ')'} value={section.min_items} onChange={(v) => set({ min_items: v })} placeholder={String(meta.items.default_min)} error={err('min_items')} hint="Fewer live items hides the section." />
            <Field id={base + '-max'} type="number" label="Maximum items" value={section.max_items} onChange={(v) => set({ max_items: v })} placeholder={String(meta.items.default_max)} error={err('max_items')} />
          </div>
          <div className="mt-3">
            {section.source.kind === 'offer_ids' ? (
              <CheckList label="Offers" ids={section.source.ids} onChange={(ids) => setSource({ ids })} options={offers} empty="No offers yet." error={err('source.ids')} />
            ) : null}
            {section.source.kind === 'wallet_coupons' ? (
              <CheckList label="Coupons (none ticked: every live wallet coupon)" ids={section.source.ids} onChange={(ids) => setSource({ ids })} options={coupons} empty='No coupons are marked "Show in wallet".' error={err('source.ids')} />
            ) : null}
            {section.source.kind === 'category' ? (
              <CategoryPick id={base + '-category'} value={section.source.category_id} onChange={(v) => setSource({ category_id: v })} error={err('source.category_id')} />
            ) : null}
          </div>
          {section.template === 'deal_of_the_day' ? (
            <Field id={base + '-deal-ends'} className="mt-3 sm:max-w-xs" type="datetime-local" label="Deal ends (IST, optional)" value={section.ends_at} onChange={(v) => set({ ends_at: v })} error={err('ends_at')} hint="Empty: the earliest offer end. Countdown shows within 72 hours." />
          ) : null}
        </fieldset>
      ) : null}

      {section.template === 'campaign_hero' ? (
        <div className="space-y-3">
          {section.slides.map((slide, i) => (
            <div key={i} className="rounded-md border border-border p-3">
              <div className="flex items-start gap-3">
                <Thumb src={slide.image_url} />
                <div className="grid flex-1 gap-3 sm:grid-cols-2">
                  <Field id={base + '-slide' + i + '-img'} label="Desktop image URL (1920×400)" placeholder="https://…" value={slide.image_url} onChange={(v) => listSet('slides', i, { image_url: v })} error={err('slides.' + i + '.image_url')} />
                  <Field id={base + '-slide' + i + '-mimg'} label="Mobile image URL (750×400, optional)" placeholder="https://…" value={slide.mobile_image_url} onChange={(v) => listSet('slides', i, { mobile_image_url: v })} error={err('slides.' + i + '.mobile_image_url')} />
                  <Field id={base + '-slide' + i + '-alt'} label="Alt text" value={slide.alt} onChange={(v) => listSet('slides', i, { alt: v })} maxLength={120} error={err('slides.' + i + '.alt')} />
                  <Field id={base + '-slide' + i + '-link'} label="Link (optional)" placeholder="/products?… or https://…" value={slide.link_url} onChange={(v) => listSet('slides', i, { link_url: v })} error={err('slides.' + i + '.link_url')} />
                  <Field id={base + '-slide' + i + '-ends'} type="datetime-local" label="Countdown to (IST, optional)" value={slide.ends_at} onChange={(v) => listSet('slides', i, { ends_at: v })} error={err('slides.' + i + '.ends_at')} hint="The slide hides after this. Countdown shows within 72 hours." />
                </div>
                <button type="button" className={smallButton} disabled={section.slides.length <= 1} onClick={() => listDrop('slides', i)} aria-label={'Remove slide ' + (i + 1)}>
                  <HiOutlineTrash className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          ))}
          <button type="button" className={smallButton} disabled={section.slides.length >= 10} onClick={() => set({ slides: [...section.slides, { ...EMPTY_SLIDE }] })}>
            <HiOutlinePlus className="h-4 w-4" aria-hidden /> Add slide
          </button>
        </div>
      ) : null}

      {section.template === 'offer_tabs' ? (
        <div className="space-y-3">
          <p className="text-xs text-ink-muted">Leave empty for automatic tabs: one per titled section shown on the page.</p>
          {section.tabs.map((tab, i) => (
            <div key={i} className="flex items-end gap-3">
              <Field id={base + '-tab' + i + '-label'} className="flex-1" label="Label" value={tab.label} onChange={(v) => listSet('tabs', i, { label: v })} maxLength={24} error={err('tabs.' + i + '.label')} />
              <Field id={base + '-tab' + i + '-href'} className="flex-1" label="Link" placeholder="/products?… or https://…" value={tab.href} onChange={(v) => listSet('tabs', i, { href: v })} error={err('tabs.' + i + '.href')} />
              <button type="button" className={smallButton} onClick={() => listDrop('tabs', i)} aria-label={'Remove tab ' + (i + 1)}><HiOutlineTrash className="h-4 w-4" aria-hidden /></button>
            </div>
          ))}
          <button type="button" className={smallButton} disabled={section.tabs.length >= 12} onClick={() => set({ tabs: [...section.tabs, { ...EMPTY_TAB }] })}>
            <HiOutlinePlus className="h-4 w-4" aria-hidden /> Add tab
          </button>
        </div>
      ) : null}

      {section.template === 'category_tiles' ? (
        <div className="space-y-3">
          {section.tiles.map((tile, i) => (
            <div key={i} className="rounded-md border border-border p-3">
              <div className="flex items-start gap-3">
                <Thumb src={tile.image_url} />
                <div className="grid flex-1 gap-3 sm:grid-cols-2">
                  <Field id={base + '-tile' + i + '-title'} label="Title" value={tile.title} onChange={(v) => listSet('tiles', i, { title: v })} maxLength={40} error={err('tiles.' + i + '.title')} />
                  <Field id={base + '-tile' + i + '-link'} label="Link" placeholder="/products?… or https://…" value={tile.link_url} onChange={(v) => listSet('tiles', i, { link_url: v })} error={err('tiles.' + i + '.link_url')} />
                  <Field id={base + '-tile' + i + '-img'} label="Image URL (600×600)" placeholder="https://…" value={tile.image_url} onChange={(v) => listSet('tiles', i, { image_url: v })} error={err('tiles.' + i + '.image_url')} />
                  <Field id={base + '-tile' + i + '-alt'} label="Alt text" value={tile.alt} onChange={(v) => listSet('tiles', i, { alt: v })} maxLength={120} error={err('tiles.' + i + '.alt')} />
                  <CategoryPick id={base + '-tile' + i + '-cat'} value={tile.category_id} onChange={(v) => listSet('tiles', i, { category_id: v })} error={err('tiles.' + i + '.category_id')} />
                </div>
                <button type="button" className={smallButton} disabled={section.tiles.length <= 1} onClick={() => listDrop('tiles', i)} aria-label={'Remove tile ' + (i + 1)}><HiOutlineTrash className="h-4 w-4" aria-hidden /></button>
              </div>
            </div>
          ))}
          <button type="button" className={smallButton} disabled={section.tiles.length >= 12} onClick={() => set({ tiles: [...section.tiles, { ...EMPTY_TILE }] })}>
            <HiOutlinePlus className="h-4 w-4" aria-hidden /> Add tile
          </button>
        </div>
      ) : null}

      {section.template === 'terms' ? (
        <div className="space-y-3">
          <p className="text-xs text-ink-muted">Plain text only: HTML is refused.</p>
          {section.items.map((item, i) => (
            <div key={i} className="flex items-start gap-3">
              <div className="flex-1">
                <label htmlFor={base + '-term' + i} className="block text-xs font-medium text-ink">Term {i + 1}</label>
                <textarea id={base + '-term' + i} rows={2} maxLength={500} value={item} onChange={(e) => set({ items: section.items.map((x, j) => (j === i ? e.target.value : x)) })}
                  className={[inputClass, err('items.' + i) ? 'border-red-500' : 'border-border'].join(' ')} />
                {err('items.' + i) ? <p className="mt-1 text-xs text-red-600">{err('items.' + i)}</p> : null}
              </div>
              <button type="button" className={smallButton} disabled={section.items.length <= 1} onClick={() => set({ items: section.items.filter((_, j) => j !== i) })} aria-label={'Remove term ' + (i + 1)}><HiOutlineTrash className="h-4 w-4" aria-hidden /></button>
            </div>
          ))}
          <button type="button" className={smallButton} disabled={section.items.length >= 30} onClick={() => set({ items: [...section.items, ''] })}>
            <HiOutlinePlus className="h-4 w-4" aria-hidden /> Add term
          </button>
          {err('items') ? <p className="text-xs text-red-600">{err('items')}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
