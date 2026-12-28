import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { previewOffersPage } from '../api/api'
import { formatIst, istInputToApi } from '../../offers/components/labels'
import { getErrorMessage } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'

const WIDTHS = { mobile: 375, desktop: 1280 }
const toggle = 'rounded-md border px-3 py-1.5 text-xs font-medium'
const money = (v) => (v == null ? '' : '₹' + Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 }))

/** One resolved section as a plain outline; the storefront owns the real design. */
function PreviewSection({ s, label }) {
  return (
    <section className="rounded-md border border-border bg-surface p-3">
      <p className="text-[11px] uppercase tracking-wide text-ink-muted">{label} · {s.variant.replaceAll('_', ' ')}{s.tone ? ' · ' + s.tone : ''}</p>
      {s.title ? <h3 className="text-base font-semibold text-ink">{s.title}</h3> : null}
      {s.subtitle ? <p className="text-sm text-ink-muted">{s.subtitle}</p> : null}
      {s.show_countdown ? <p className="mt-1 text-xs font-semibold text-amber-700">Countdown to {formatIst(s.countdown_ends_at)}</p> : null}
      {s.slides ? (
        <div className="mt-2 grid gap-2">
          {s.slides.map((sl, i) => <img key={i} src={sl.image_url} alt={sl.alt} className="max-h-40 w-full rounded object-cover" loading="lazy" />)}
        </div>
      ) : null}
      {s.tabs ? <div className="mt-2 flex flex-wrap gap-2">{s.tabs.map((t, i) => <span key={i} className="rounded-full border border-border px-3 py-1 text-xs">{t.label}</span>)}</div> : null}
      {s.template === 'coupon_wallet' ? (
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {s.items.map((c) => (
            <li key={c.code} className="rounded border border-dashed border-brand p-2 text-sm">
              <span className="font-mono font-semibold">{c.code}</span> · {c.discount_type === 'percentage' ? c.discount_value + '% off' : money(c.discount_value) + ' off'}
              {c.min_order_value ? ' · min ' + money(c.min_order_value) : ''}{c.ends_at ? ' · ends ' + formatIst(c.ends_at) : ''}
            </li>
          ))}
        </ul>
      ) : null}
      {s.template === 'deal_of_the_day' || s.template === 'all_offers_grid' ? (
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {s.items.map((p) => (
            <li key={p.id} className="rounded border border-border p-2 text-xs">
              <p className="line-clamp-2 font-medium text-ink">{p.name}</p>
              <p className="mt-1"><span className="font-semibold">{money(p.best_price)}</span>{p.compare_at ? <span className="ml-1 text-ink-muted line-through">{money(p.compare_at)}</span> : null}{p.discount_percent ? <span className="ml-1 text-success">−{p.discount_percent}%</span> : null}</p>
            </li>
          ))}
        </ul>
      ) : null}
      {s.tiles ? (
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {s.tiles.map((t, i) => <li key={i} className="text-xs"><img src={t.image_url} alt={t.alt} className="aspect-square w-full rounded object-cover" loading="lazy" /><p className="mt-1 font-medium">{t.title}</p></li>)}
        </ul>
      ) : null}
      {s.template === 'bulk_price_table' ? (
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {s.items.map((p) => (
            <li key={p.id} className="rounded border border-border p-2 text-xs">
              <p className="line-clamp-2 font-medium text-ink">{p.name}</p>
              <table className="mt-1 w-full text-left">
                <tbody>
                  {(p.bulk_tiers ?? []).map((t) => (
                    <tr key={t.min_quantity}><td>{t.min_quantity}+ units</td><td className="font-semibold">{money(t.unit_price)}</td><td className="text-success">{t.savings_percent > 0 ? '−' + t.savings_percent + '%' : ''}</td></tr>
                  ))}
                </tbody>
              </table>
            </li>
          ))}
        </ul>
      ) : null}
      {s.template === 'combos' ? (
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {(s.items ?? []).map((c) => (
            <li key={c.offer_id} className="rounded border border-border p-2 text-xs">
              <p className="font-medium text-ink">{c.name}</p>
              <p className="mt-1 text-ink-muted">{(c.components ?? []).map((x) => `${x.qty}× ${x.name}`).join(' + ')}</p>
              <p className="mt-1 font-semibold text-ink">{money(c.combo_price)} <span className="font-normal text-success">Save {money(c.savings)}</span></p>
            </li>
          ))}
        </ul>
      ) : null}
      {s.template === 'terms' ? <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-ink">{s.items.map((t, i) => <li key={i}>{t}</li>)}</ul> : null}
    </section>
  )
}

/**
 * Admin preview of the current (unsaved) sections at a chosen IST moment, at phone or desktop width.
 * @param {{ slug: string, sections: Array<Record<string, any>>, labels: Record<string, string>, onClose: () => void }} props
 */
export function OffersPreviewPane({ slug, sections, labels, onClose }) {
  const [device, setDevice] = useState(/** @type {'mobile' | 'desktop'} */ ('desktop'))
  const [asOf, setAsOf] = useState('')
  const preview = useMutation({ mutationFn: () => previewOffersPage(slug, { sections, as_of: istInputToApi(asOf) }) })
  const shown = (preview.data?.sections ?? []).filter((s) => s.visibility?.[device] !== false)

  return (
    <aside className="space-y-3 rounded-lg border border-brand/40 bg-surface-muted p-4">
      <div className="flex flex-wrap items-end gap-3">
        <h2 className="mr-auto text-lg font-semibold text-ink">Preview</h2>
        <div className="flex gap-1" role="group" aria-label="Preview width">
          {Object.keys(WIDTHS).map((d) => (
            <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)}
              className={[toggle, device === d ? 'border-brand bg-brand text-white' : 'border-border bg-surface text-ink'].join(' ')}>
              {d === 'mobile' ? 'Mobile (375px)' : 'Desktop'}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="offers-preview-as-of" className="block text-xs font-medium text-ink">Preview as of (IST)</label>
          <input id="offers-preview-as-of" type="datetime-local" value={asOf} onChange={(e) => setAsOf(e.target.value)} className="mt-1 rounded-md border border-border bg-surface px-2 py-1.5 text-sm" />
        </div>
        <button type="button" className={[toggle, 'border-brand bg-surface text-brand'].join(' ')} disabled={preview.isPending} onClick={() => preview.mutate()}>
          {preview.isPending ? 'Loading…' : preview.data ? 'Refresh' : 'Run preview'}
        </button>
        <button type="button" className={[toggle, 'border-border bg-surface text-ink'].join(' ')} onClick={onClose}>Close</button>
      </div>
      <p className="text-xs text-ink-muted">Uses the sections on screen, saved or not, with live offer data at the chosen moment (empty: now).</p>
      {preview.error ? <Alert tone="error">{getErrorMessage(preview.error)}</Alert> : null}
      {preview.data ? (
        <>
          {preview.data.warnings.length ? (
            <Alert tone="info">
              <ul className="list-disc space-y-0.5 pl-4">
                {preview.data.warnings.map((w, i) => <li key={i}><span className="font-mono text-xs">{w.section_id}</span>: {w.message}</li>)}
              </ul>
            </Alert>
          ) : null}
          <div className="overflow-x-auto">
            <div className="mx-auto space-y-3 rounded-md bg-white p-3 shadow-sm" style={{ width: WIDTHS[device], maxWidth: device === 'mobile' ? WIDTHS.mobile : undefined }}>
              {shown.length === 0 ? <p className="text-sm text-ink-muted">Nothing would show on {device} at this moment.</p> : null}
              {shown.map((s) => <PreviewSection key={s.id} s={s} label={labels[s.template] ?? s.template} />)}
            </div>
          </div>
          <p className="text-xs text-ink-muted">As of {formatIst(preview.data.as_of)}.</p>
        </>
      ) : null}
    </aside>
  )
}
