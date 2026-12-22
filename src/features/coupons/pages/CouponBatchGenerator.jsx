import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { createCouponBatch } from '../api/api'
import { getErrorMessage, getFieldErrors } from '../../../shared/api/client'
import { Alert } from '../../../shared/components/Alert'
import { Button } from '../../../shared/components/Button'
import { TextField } from '../../../shared/components/TextField'
import {
  COUPON_STEPS, CouponSettingsSteps, EMPTY_COUPON, ReviewRows, Section, StepNav, couponStepOfField, secondaryButton, settingsPayload,
} from './CouponEditorPage'

const EMPTY = { ...EMPTY_COUPON, batch_name: '', quantity: '100', prefix: '', code_length: '10' }

/** Generates a batch of single-use codes that share one set of coupon settings. */
export function CouponBatchGenerator({ onCreated }) {
  const [form, setForm] = useState(EMPTY)
  const [step, setStep] = useState(0)
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setDone('') }

  const create = useMutation({
    mutationFn: () => createCouponBatch({
      ...settingsPayload(form),
      total_usage_limit: null,
      batch_name: form.batch_name.trim(),
      quantity: Number(form.quantity),
      prefix: form.prefix.trim() || null,
      code_length: Number(form.code_length),
    }),
    onMutate: () => { setError(''); setFieldErrors({}); setDone('') },
    onSuccess: (b) => {
      setDone('Batch #' + b.id + ' created with ' + b.quantity + ' codes, saved as drafts.')
      setForm(EMPTY)
      setStep(0)
      onCreated?.()
    },
    onError: (err) => {
      const fields = getFieldErrors(err)
      setFieldErrors(fields)
      const keys = Object.keys(fields)
      if (keys.length) setStep(Math.min(...keys.map(couponStepOfField)))
      else setError(getErrorMessage(err))
    },
  })

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-ink">Generate a batch</h2>
      <StepNav step={step} setStep={setStep} errors={fieldErrors} />
      {step === 0 ? (
        <Section title="Basics">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="batch-name" label="Batch name" required maxLength={120} value={form.batch_name} onChange={(e) => set({ batch_name: e.target.value })} error={fieldErrors.batch_name} />
            <TextField id="batch-quantity" label="Number of codes" required type="number" min="1" max="10000" step="1" value={form.quantity} onChange={(e) => set({ quantity: e.target.value })} error={fieldErrors.quantity} hint="Up to 10,000." />
            <TextField id="batch-prefix" label="Code prefix (optional)" maxLength={8} value={form.prefix} onChange={(e) => set({ prefix: e.target.value.toUpperCase() })} error={fieldErrors.prefix} />
            <TextField id="batch-length" label="Random part length" type="number" min="8" max="24" step="1" value={form.code_length} onChange={(e) => set({ code_length: e.target.value })} error={fieldErrors.code_length} hint="At least 8. No lookalike characters (0/O, 1/I/L)." />
          </div>
        </Section>
      ) : null}
      <CouponSettingsSteps step={step} form={form} set={set} errors={fieldErrors} singleUse />
      {step === COUPON_STEPS.length - 1 ? (
        <Section title="Review">
          <p className="mb-3 text-sm text-ink">{form.batch_name || '—'} · {form.quantity || 0} single-use codes</p>
          <ReviewRows form={form} />
        </Section>
      ) : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      {Object.keys(fieldErrors).length ? <Alert tone="error">{Object.values(fieldErrors).join(' ')}</Alert> : null}
      {done ? <Alert tone="success">{done}</Alert> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className={secondaryButton}>Back</button>
          <button type="button" disabled={step === COUPON_STEPS.length - 1} onClick={() => setStep(step + 1)} className={secondaryButton}>Next</button>
        </div>
        <Button onClick={() => create.mutate()} disabled={create.isPending}>{create.isPending ? 'Generating…' : 'Generate batch'}</Button>
      </div>
    </div>
  )
}
