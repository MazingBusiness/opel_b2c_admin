import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { getErrorMessage } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'
import { formatMoney } from '../../orders/utils'
import { pushInvoiceToZoho } from '../api'
import { Btn, Card, Field, Pill, formatDate } from './ui'

export const ZOHO_STATUS = {
  sent: { label: 'Sent to Zoho', tone: 'success' },
  mismatch: { label: 'Total mismatch', tone: 'warn' },
  needs_check: { label: 'Needs check', tone: 'danger' },
  failed: { label: 'Push failed', tone: 'danger' },
  pushing: { label: 'Pushing…', tone: 'brand' },
}

export function ZohoStatusPill({ status }) {
  if (!status) return <Pill tone="muted">Not pushed</Pill>
  const s = ZOHO_STATUS[status] ?? { label: status, tone: 'muted' }
  return <Pill tone={s.tone}>{s.label}</Pill>
}

export function ZohoInvoicePanel({ invoice }) {
  const qc = useQueryClient()
  const meta = invoice.zoho_meta ?? {}
  const activeRates = meta.active_tax_rates ?? [0, 5, 18, 28]
  const missingIds = meta.missing_tax_item_ids ?? []
  const missingItems = (invoice.items ?? []).filter((item) => missingIds.includes(item.id))

  const [pickedTaxes, setPickedTaxes] = useState({})

  const mutation = useMutation({
    mutationFn: () => {
      const lineTaxes = {}
      for (const item of missingItems) {
        const val = pickedTaxes[item.id]
        if (val !== undefined && val !== '') {
          lineTaxes[item.id] = Number(val)
        }
      }
      return pushInvoiceToZoho({ id: invoice.id, lineTaxes })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-invoice', String(invoice.id)] })
      qc.invalidateQueries({ queryKey: ['admin-invoices'] })
    },
  })

  const alreadyPushed = Boolean(invoice.zoho_invoice_id)
  const isPushing = invoice.zoho_status === 'pushing' || mutation.isPending
  const allMissingPicked = missingItems.every((item) => {
    const val = pickedTaxes[item.id]
    return val !== undefined && val !== ''
  })

  const buttonLabel =
    invoice.zoho_status === 'needs_check'
      ? 'Check / Retry Zoho'
      : invoice.zoho_status === 'failed'
        ? 'Retry Zoho push'
        : 'Push to Zoho'

  return (
    <Card
      title="Zoho Books"
      actions={<ZohoStatusPill status={invoice.zoho_status} />}
    >
      <div className="space-y-4">
        {mutation.isError ? (
          <Alert tone="error">{getErrorMessage(mutation.error)}</Alert>
        ) : null}

        {invoice.zoho_status === 'mismatch' && invoice.zoho_last_error ? (
          <Alert tone="warning">{invoice.zoho_last_error}</Alert>
        ) : null}

        {(invoice.zoho_status === 'failed' || invoice.zoho_status === 'needs_check') && invoice.zoho_last_error ? (
          <Alert tone="error">{invoice.zoho_last_error}</Alert>
        ) : null}

        {alreadyPushed ? (
          <dl className="grid gap-4 sm:grid-cols-3">
            <Field label="Zoho Invoice ID">
              <span className="font-mono text-xs">{invoice.zoho_invoice_id}</span>
            </Field>
            <Field label="Zoho Total">
              {invoice.zoho_total !== null && invoice.zoho_total !== undefined
                ? formatMoney(invoice.zoho_total)
                : '—'}
            </Field>
            <Field label="Pushed at">{invoice.zoho_pushed_at ? formatDate(invoice.zoho_pushed_at) : '—'}</Field>
          </dl>
        ) : (
          <>
            {!meta.zoho_configured ? (
              <p className="text-sm text-ink-muted">
                Zoho Books is not connected on this server yet. Run <code className="font-mono text-xs">php artisan zoho:books-connect</code> first.
              </p>
            ) : !meta.branch_location_configured ? (
              <p className="text-sm text-ink-muted">
                No Zoho location ID is set for branch {invoice.branch}.
              </p>
            ) : null}

            {missingItems.length > 0 ? (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                <p className="text-xs font-medium text-amber-900">
                  Pick an active GST slab for these items before pushing to Zoho Books (invoice tax totals will update to match, grand total stays the same):
                </p>
                <div className="space-y-2">
                  {missingItems.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div>
                        <span className="font-medium">{item.title}</span>
                        <span className="ml-2 font-mono text-xs text-ink-muted">{item.part_no}</span>
                        {item.gst_rate !== null && item.gst_rate !== undefined ? (
                          <span className="ml-2 text-xs text-amber-800">(currently {Number(item.gst_rate)}% — inactive in Zoho)</span>
                        ) : null}
                      </div>
                      <select
                        value={pickedTaxes[item.id] ?? ''}
                        onChange={(e) => setPickedTaxes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        className="rounded-md border border-border bg-white px-2.5 py-1 text-sm"
                      >
                        <option value="">Select GST %</option>
                        {activeRates.map((rate) => (
                          <option key={rate} value={rate}>
                            {rate}%
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex items-center gap-3">
              <Btn
                onClick={() => mutation.mutate()}
                disabled={isPushing || !meta.zoho_configured || !meta.branch_location_configured || !allMissingPicked}
              >
                {isPushing ? 'Pushing…' : buttonLabel}
              </Btn>
              {invoice.zoho_attempts > 0 ? (
                <span className="text-xs text-ink-muted">Attempts: {invoice.zoho_attempts}</span>
              ) : null}
            </div>
          </>
        )}
      </div>
    </Card>
  )
}
