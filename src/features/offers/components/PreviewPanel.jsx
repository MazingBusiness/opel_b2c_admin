const rupees = (v) => (v === null || v === undefined || v === '' ? '—' : `₹${Number(v).toLocaleString('en-IN')}`)

/**
 * Product count, stock, sample prices and warnings from POST /offers/preview (or a confirm_live 409).
 * @param {{ preview: import('../api/api').OfferPreview }} props
 */
export function PreviewPanel({ preview }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border border-border p-3">
          <p className="text-xs text-ink-muted">Published products reached</p>
          <p className="text-xl font-semibold text-ink">{preview.products}</p>
        </div>
        <div className="rounded-md border border-border p-3">
          <p className="text-xs text-ink-muted">Of those, in stock</p>
          <p className="text-xl font-semibold text-ink">{preview.in_stock}</p>
        </div>
      </div>

      {preview.warnings.length ? (
        <ul className="space-y-2">
          {preview.warnings.map((w, i) => (
            <li key={i} className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <span className="mr-1.5 font-mono text-[11px] uppercase opacity-70">{w.code}</span>{w.message}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-success">No warnings.</p>
      )}

      {preview.sample.length ? <SampleTable sample={preview.sample} /> : null}
    </div>
  )
}

export function SampleTable({ sample }) {
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="min-w-full divide-y divide-border text-sm">
        <thead className="bg-surface-muted text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">
          <tr>
            <th className="px-3 py-2">Product</th>
            <th className="px-3 py-2 text-right">Base price</th>
            <th className="px-3 py-2 text-right">Current price</th>
            <th className="px-3 py-2 text-right">Offer price</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {sample.map((s) => (
            <tr key={s.id}>
              <td className="px-3 py-2">
                <span className="text-ink">{s.name}</span>
                {s.part_no ? <span className="ml-1.5 text-xs text-ink-muted">{s.part_no}</span> : null}
              </td>
              <td className="px-3 py-2 text-right text-ink-muted">{rupees(s.base_price)}</td>
              <td className="px-3 py-2 text-right text-ink-muted">{rupees(s.current_price)}</td>
              <td className={['px-3 py-2 text-right font-medium', s.offer_price === s.base_price ? 'text-amber-700' : 'text-ink'].join(' ')}>
                {rupees(s.offer_price)}
                {s.clamped ? <span className="block text-xs font-normal text-amber-700">Capped at B2B price — actual discount {s.effective_percent}%</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
