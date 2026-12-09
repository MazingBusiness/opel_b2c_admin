import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { importProductVisibility } from '../api/api'
import { Pill } from './CatalogBadges'
import { getErrorMessage } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'

/** @type {Record<string, { label: string, tone: 'success' | 'muted' | 'warn' | 'danger' | 'info' }>} */
const STATUS = {
  hide: { label: 'Will hide', tone: 'danger' },
  unhide: { label: 'Will unhide', tone: 'success' },
  ignored: { label: 'Ignored', tone: 'warn' },
  error: { label: 'Error', tone: 'danger' },
}

const secondaryButton =
  'inline-flex items-center rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-50'
const primaryButton =
  'inline-flex items-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50'

/** @param {{ label: string, value: number, tone?: string }} props */
function Stat({ label, value, tone = 'text-ink' }) {
  return (
    <div className="rounded-md border border-border bg-surface-muted px-3 py-2">
      <p className="text-xs text-ink-muted">{label}</p>
      <p className={`text-lg font-semibold ${tone}`}>{value.toLocaleString('en-IN')}</p>
    </div>
  )
}

/** @param {{ onClose: () => void }} props */
export function ImportProductsModal({ onClose }) {
  const queryClient = useQueryClient()
  const [file, setFile] = useState(/** @type {File | null} */ (null))
  const [result, setResult] = useState(/** @type {import('../api/api').ImportResult | null} */ (null))
  const [busy, setBusy] = useState(/** @type {'' | 'preview' | 'apply'} */ (''))
  const [error, setError] = useState('')

  useEffect(() => {
    /** @param {KeyboardEvent} event */
    function onKey(event) {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  /** @param {'preview' | 'apply'} mode */
  async function run(mode) {
    if (!file) return
    setBusy(mode)
    setError('')
    try {
      const data = await importProductVisibility(file, mode)
      setResult(data)
      if (data.applied) {
        await queryClient.invalidateQueries({ queryKey: ['admin-catalog-list'] })
      }
    } catch (e) {
      setError(getErrorMessage(e, 'Import failed. Please try again.'))
      if (mode === 'apply') setResult(null)
    } finally {
      setBusy('')
    }
  }

  const s = result?.summary
  const changes = s ? s.hide + s.unhide : 0

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" aria-hidden onClick={() => (busy ? null : onClose())} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-products-title"
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-lg border border-border bg-surface shadow-lg"
      >
        <div className="border-b border-border px-5 py-4 sm:px-6">
          <h2 id="import-products-title" className="text-base font-semibold text-ink">
            Import visibility
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Upload the exported sheet after editing its Visibility column. Rows are matched by Part No; other columns
            are ignored.
          </p>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted">
            <li>
              <span className="font-medium text-ink">Hidden</span> or <span className="font-medium text-ink">Hide</span>{' '}
              hides the product (admin hide).
            </li>
            <li>
              <span className="font-medium text-ink">Visible</span> or <span className="font-medium text-ink">Show</span>{' '}
              removes the admin hide. Products hidden for another reason (no image, off in B2B, hidden parent) are left as
              they are.
            </li>
            <li>Products not in the file are not touched.</li>
          </ul>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">File (.xlsx or .csv, max 5 MB)</span>
            <input
              type="file"
              accept=".xlsx,.csv"
              disabled={Boolean(busy)}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null)
                setResult(null)
                setError('')
              }}
              className="block w-full text-sm text-ink file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink hover:file:border-brand"
            />
          </label>

          {error ? <Alert tone="error">{error}</Alert> : null}

          {result && s ? (
            <>
              {result.applied ? (
                <Alert tone="success">
                  Saved: {s.hide.toLocaleString('en-IN')} hidden, {s.unhide.toLocaleString('en-IN')} unhidden.
                </Alert>
              ) : null}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <Stat label={result.applied ? 'Hidden' : 'Will hide'} value={s.hide} tone="text-red-700" />
                <Stat label={result.applied ? 'Unhidden' : 'Will unhide'} value={s.unhide} tone="text-success" />
                <Stat label="Unchanged" value={s.unchanged} />
                <Stat label="Ignored" value={s.ignored} tone="text-amber-800" />
                <Stat label="Errors" value={s.errors} tone={s.errors ? 'text-red-700' : 'text-ink'} />
              </div>
              {s.errors && !result.applied ? (
                <p className="text-sm text-ink-muted">Rows with errors are skipped; the rest can still be applied.</p>
              ) : null}

              {result.rows.length ? (
                <div className="overflow-hidden rounded-md border border-border">
                  <div className="max-h-80 overflow-auto">
                    <table className="min-w-full divide-y divide-border text-sm">
                      <thead className="sticky top-0 bg-surface-muted text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">
                        <tr>
                          <th className="px-3 py-2">Row</th>
                          <th className="px-3 py-2">Part No</th>
                          <th className="px-3 py-2">Product</th>
                          <th className="px-3 py-2">Now</th>
                          <th className="px-3 py-2">Sheet</th>
                          <th className="px-3 py-2">Result</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {result.rows.map((row) => (
                          <tr key={row.line} className="align-top">
                            <td className="px-3 py-2 text-ink-muted">{row.line}</td>
                            <td className="px-3 py-2 font-mono text-xs">{row.part_no || '—'}</td>
                            <td className="px-3 py-2">{row.name ?? '—'}</td>
                            <td className="px-3 py-2 text-ink-muted">{row.current ?? '—'}</td>
                            <td className="px-3 py-2">{row.value || '—'}</td>
                            <td className="px-3 py-2">
                              <Pill tone={STATUS[row.status]?.tone ?? 'muted'}>
                                {result.applied && row.status === 'hide'
                                  ? 'Hidden'
                                  : result.applied && row.status === 'unhide'
                                    ? 'Unhidden'
                                    : (STATUS[row.status]?.label ?? row.status)}
                              </Pill>
                              {row.message ? <p className="mt-1 text-xs text-ink-muted">{row.message}</p> : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {result.truncated ? (
                    <p className="border-t border-border px-3 py-2 text-xs text-ink-muted">
                      Showing the first {result.rows.length} rows (errors first). Counts above cover the whole file.
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-ink-muted">No changes in this file.</p>
              )}
            </>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-5 py-4 sm:px-6">
          <button type="button" onClick={onClose} disabled={Boolean(busy)} className={secondaryButton}>
            {result?.applied ? 'Done' : 'Cancel'}
          </button>
          {result?.applied ? null : result ? (
            <button
              type="button"
              onClick={() => run('apply')}
              disabled={Boolean(busy) || changes === 0}
              className={primaryButton}
            >
              {busy === 'apply' ? 'Saving…' : `Apply ${changes.toLocaleString('en-IN')} change${changes === 1 ? '' : 's'}`}
            </button>
          ) : (
            <button type="button" onClick={() => run('preview')} disabled={!file || Boolean(busy)} className={primaryButton}>
              {busy === 'preview' ? 'Checking…' : 'Preview'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
