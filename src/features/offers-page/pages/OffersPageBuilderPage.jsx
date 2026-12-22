import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { HiOutlineArrowDown, HiOutlineArrowUp, HiOutlineEye, HiOutlineEyeOff, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi'
import {
  createOffersPage, deleteOffersPage, fetchOffersPage, fetchOffersPages, offersPageAction, saveOffersPage,
} from '../api/api'
import { toForm, toPayload, newSection } from '../components/form'
import { OffersSectionEditor } from '../components/OffersSectionEditor'
import { OffersPreviewPane } from '../components/OffersPreviewPane'
import { fetchOffers } from '../../offers/api/api'
import { fetchCoupons } from '../../coupons/api/api'
import { formatIst } from '../../offers/components/labels'
import { Alert } from '../../../shared/components/Alert'
import { Button } from '../../../shared/components/Button'
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog'
import { TextField } from '../../../shared/components/TextField'
import { getErrorMessage, getFieldErrors } from '../../../shared/api/client'

const LIST_KEY = ['admin-offers-pages']
const pageKey = (slug) => ['admin-offers-page', slug]
const iconButton =
  'inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1.5 text-xs font-medium text-ink transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40'

function summary(/** @type {Record<string, any>} */ s) {
  if (s.template === 'campaign_hero') return s.slides.length + (s.slides.length === 1 ? ' slide' : ' slides')
  if (s.template === 'category_tiles') return s.tiles.length + (s.tiles.length === 1 ? ' tile' : ' tiles')
  return s.title || s.variant.replaceAll('_', ' ')
}

/** Pick lists for the section editor: running/scheduled offers and wallet-eligible shared coupons. */
function usePickLists() {
  const offers = useQuery({
    queryKey: ['admin-offers-page-offer-picks'],
    queryFn: async () => {
      const [live, scheduled] = await Promise.all([fetchOffers({ status: 'live' }), fetchOffers({ status: 'scheduled' })])
      return [...live.data, ...scheduled.data].map((o) => ({ id: o.id, label: o.name + ' (' + o.status + ')' }))
    },
  })
  const coupons = useQuery({
    queryKey: ['admin-offers-page-coupon-picks'],
    queryFn: async () => {
      const res = await fetchCoupons({})
      return res.data.filter((c) => c.show_in_wallet && !c.batch_id).map((c) => ({ id: c.id, label: c.code }))
    },
  })
  return { offers: offers.data ?? [], coupons: coupons.data ?? [] }
}

/** Editor for one page; keyed by slug so switching pages resets all local state. */
function PageEditor({ slug, onDeleted }) {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: pageKey(slug), queryFn: () => fetchOffersPage(slug) })
  const picks = usePickLists()
  const [form, setForm] = useState(/** @type {Array<Record<string, any>> | null} */ (null))
  const [title, setTitle] = useState('')
  const [open, setOpen] = useState(/** @type {Record<string, boolean>} */ ({}))
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState(/** @type {'publish' | 'rollback' | 'delete' | null} */ (null))
  const [previewing, setPreviewing] = useState(false)

  const page = query.data
  useEffect(() => {
    if (page && form === null) {
      setForm(toForm(page.draft_sections))
      setTitle(page.title)
    }
  }, [page, form])

  const templates = useMemo(() => Object.fromEntries((page?.templates ?? []).map((t) => [t.template, t])), [page])

  const accept = (data) => {
    queryClient.setQueryData(pageKey(slug), data)
    queryClient.invalidateQueries({ queryKey: LIST_KEY })
    setForm(toForm(data.draft_sections))
    setTitle(data.title)
  }

  const save = useMutation({
    mutationFn: () => saveOffersPage(slug, { expected_version: page?.version ?? 0, title: title.trim(), sections: toPayload(form ?? [], templates) }),
    onSuccess: (data) => { accept(data); setNotice('Draft saved. Publish to make it live.') },
  })
  const action = useMutation({
    mutationFn: (/** @type {'publish' | 'rollback'} */ kind) => offersPageAction(slug, kind, page?.version ?? 0),
    onSuccess: (data, kind) => {
      accept(data)
      setConfirm(null)
      setNotice(kind === 'publish' ? 'Published. The storefront shows this layout within a few minutes.' : 'Rolled back to the previous live layout.')
    },
  })
  const remove = useMutation({
    mutationFn: () => deleteOffersPage(slug),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: pageKey(slug) })
      queryClient.invalidateQueries({ queryKey: LIST_KEY })
      onDeleted()
    },
  })

  const payload = useMemo(() => (form ? toPayload(form, templates) : []), [form, templates])
  const dirty = useMemo(
    () => Boolean(page && form && (title.trim() !== page.title || JSON.stringify(payload) !== JSON.stringify(toPayload(toForm(page.draft_sections), templates)))),
    [page, form, title, payload, templates],
  )
  useEffect(() => {
    if (dirty) setNotice('')
  }, [dirty])

  if (query.isLoading || (page && !form)) return <p className="text-sm text-ink-muted">Loading…</p>
  if (query.isError) return <Alert tone="error">{getErrorMessage(query.error)}</Alert>
  if (!page || !form) return null

  const failed = save.error ?? action.error
  const errors = save.error ? getFieldErrors(save.error) : {}
  const isConflict = failed?.response?.status === 409
  const heroCount = form.filter((s) => s.template === 'campaign_hero').length
  const full = form.length >= page.max_sections

  const update = (i, next) => setForm(form.map((s, j) => (j === i ? next : s)))
  const move = (i, d) => {
    const next = [...form]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    setForm(next)
  }
  const add = (meta) => {
    const s = newSection(meta)
    setForm([...form, s])
    setOpen({ ...open, [s.id]: true })
  }
  const reload = async () => {
    save.reset()
    action.reset()
    const fresh = await query.refetch()
    if (fresh.data) {
      setForm(toForm(fresh.data.draft_sections))
      setTitle(fresh.data.title)
    }
  }

  const status = page.is_published
    ? 'Live since ' + formatIst(page.published_at) + (page.has_unpublished_changes ? ' · saved draft differs from live' : '')
    : 'Not published yet'

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="text-sm text-ink-muted"><span className="font-mono">{page.path}</span> · {status}{dirty ? ' · unsaved changes' : ''}</p>
          {!page.is_main ? (
            <TextField id="offers-page-title" label="Page title" value={title} maxLength={120} error={errors.title?.[0]} onChange={(e) => setTitle(e.target.value)} />
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dirty ? (
            <button type="button" className={iconButton} disabled={save.isPending} onClick={() => { save.reset(); setForm(toForm(page.draft_sections)); setTitle(page.title) }}>
              Discard changes
            </button>
          ) : null}
          <button type="button" className={iconButton} onClick={() => setPreviewing(!previewing)}>{previewing ? 'Hide preview' : 'Preview'}</button>
          {page.can_rollback ? <button type="button" className={iconButton} disabled={dirty || action.isPending} onClick={() => setConfirm('rollback')}>Roll back</button> : null}
          {!page.is_main ? <button type="button" className={iconButton} disabled={remove.isPending} onClick={() => setConfirm('delete')}>Delete page</button> : null}
          <Button className="bg-surface text-brand" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save draft'}
          </Button>
          <Button disabled={dirty || action.isPending || (page.is_published && !page.has_unpublished_changes)} onClick={() => setConfirm('publish')}
            title={dirty ? 'Save the draft first' : undefined}>
            Publish
          </Button>
        </div>
      </div>

      {notice && !dirty ? <Alert tone="success">{notice}</Alert> : null}
      {isConflict ? (
        <Alert tone="error">
          {getErrorMessage(failed)}{' '}
          <button type="button" className="font-semibold underline" onClick={reload}>Reload latest</button>
        </Alert>
      ) : failed ? (
        <Alert tone="error">{Object.keys(errors).length ? 'Some fields need fixing. They are marked below.' : getErrorMessage(failed)}</Alert>
      ) : null}
      {remove.error ? <Alert tone="error">{getErrorMessage(remove.error)}</Alert> : null}
      {form.length === 0 ? <Alert tone="info">No sections yet. Add one from the template library below.</Alert> : null}

      {previewing ? <OffersPreviewPane slug={slug} sections={payload} labels={Object.fromEntries(page.templates.map((t) => [t.template, t.label]))} onClose={() => setPreviewing(false)} /> : null}

      <ol className="space-y-3">
        {form.map((s, i) => {
          const prefix = 'sections.' + i + '.'
          const hasError = Object.keys(errors).some((k) => k.startsWith(prefix))
          const expanded = open[s.id] || hasError
          return (
            <li key={s.id} className={['rounded-lg border bg-surface shadow-sm', hasError ? 'border-red-400' : 'border-border', s.hidden ? 'opacity-60' : ''].join(' ')}>
              <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setOpen({ ...open, [s.id]: !expanded })} aria-expanded={expanded}>
                  <span className="w-6 shrink-0 text-xs font-semibold text-ink-muted">{i + 1}</span>
                  <span className="shrink-0 rounded bg-surface-muted px-2 py-0.5 text-xs font-medium text-ink">{templates[s.template]?.label ?? s.template}</span>
                  <span className="truncate text-sm text-ink">{summary(s)}</span>
                  {s.hidden ? <span className="shrink-0 text-xs text-ink-muted">Hidden</span> : null}
                </button>
                <button type="button" className={iconButton} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><HiOutlineArrowUp className="h-4 w-4" aria-hidden /></button>
                <button type="button" className={iconButton} disabled={i === form.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><HiOutlineArrowDown className="h-4 w-4" aria-hidden /></button>
                <button type="button" className={iconButton} onClick={() => update(i, { ...s, hidden: !s.hidden })} aria-label={s.hidden ? 'Show section' : 'Hide section'}>
                  {s.hidden ? <HiOutlineEyeOff className="h-4 w-4" aria-hidden /> : <HiOutlineEye className="h-4 w-4" aria-hidden />}
                </button>
                <button type="button" className={iconButton} onClick={() => setForm(form.filter((_, j) => j !== i))} aria-label="Remove section"><HiOutlineTrash className="h-4 w-4" aria-hidden /></button>
              </div>
              {expanded ? (
                <div className="border-t border-border px-4 py-4">
                  <OffersSectionEditor section={s} index={i} errors={errors} meta={templates[s.template]} tones={page.tones}
                    offers={picks.offers} coupons={picks.coupons} onChange={(next) => update(i, next)} />
                </div>
              ) : null}
            </li>
          )
        })}
      </ol>

      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-muted">Template library</p>
        <div className="flex flex-wrap gap-2">
          {page.templates.map((t) => (
            <button key={t.template} type="button" className={iconButton} onClick={() => add(t)}
              disabled={full || (t.max_per_page != null && form.filter((s) => s.template === t.template).length >= t.max_per_page)}>
              <HiOutlinePlus className="h-4 w-4" aria-hidden /> {t.label}
            </button>
          ))}
        </div>
        {full ? <p className="mt-1 text-xs text-ink-muted">A page can have at most {page.max_sections} sections.</p> : null}
        {heroCount > 0 ? <p className="mt-1 text-xs text-ink-muted">Only one campaign hero per page.</p> : null}
      </div>

      <ConfirmDialog open={confirm === 'publish'} title="Publish this page?" confirmLabel="Publish" busy={action.isPending}
        onConfirm={() => action.mutate('publish')} onCancel={() => setConfirm(null)}>
        The saved draft replaces what shoppers see at {page.path}. You can roll back to the current live version afterwards.
      </ConfirmDialog>
      <ConfirmDialog open={confirm === 'rollback'} title="Roll back to the previous version?" confirmLabel="Roll back" tone="danger" busy={action.isPending}
        onConfirm={() => action.mutate('rollback')} onCancel={() => setConfirm(null)}>
        The previously published layout goes live again and becomes the draft. Rolling back again undoes this.
      </ConfirmDialog>
      <ConfirmDialog open={confirm === 'delete'} title="Delete this campaign page?" confirmLabel="Delete" tone="danger" busy={remove.isPending}
        onConfirm={() => remove.mutate()} onCancel={() => setConfirm(null)}>
        {page.path} stops working for shoppers immediately. This cannot be undone.
      </ConfirmDialog>
    </div>
  )
}

/** Create-campaign form: slug becomes /offers/{slug}. */
function NewCampaign({ onCreated, onCancel }) {
  const queryClient = useQueryClient()
  const [slug, setSlug] = useState('')
  const [title, setTitle] = useState('')
  const create = useMutation({
    mutationFn: () => createOffersPage({ slug: slug.trim(), title: title.trim() }),
    onSuccess: (data) => {
      queryClient.setQueryData(pageKey(data.slug), data)
      queryClient.invalidateQueries({ queryKey: LIST_KEY })
      onCreated(data.slug)
    },
  })
  const errors = create.error ? getFieldErrors(create.error) : {}
  return (
    <form className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4" onSubmit={(e) => { e.preventDefault(); create.mutate() }}>
      <TextField id="new-campaign-slug" label="URL slug" hint="Lowercase letters, numbers and dashes, e.g. diwali-sale" value={slug} maxLength={80}
        error={errors.slug?.[0]} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
      <TextField id="new-campaign-title" label="Title" value={title} maxLength={120} error={errors.title?.[0]} onChange={(e) => setTitle(e.target.value)} />
      <Button type="submit" disabled={create.isPending || !slug.trim() || !title.trim()}>{create.isPending ? 'Creating…' : 'Create page'}</Button>
      <button type="button" className={iconButton} onClick={onCancel}>Cancel</button>
      {create.error && !Object.keys(errors).length ? <Alert tone="error" className="w-full">{getErrorMessage(create.error)}</Alert> : null}
    </form>
  )
}

export function OffersPageBuilderPage() {
  const list = useQuery({ queryKey: LIST_KEY, queryFn: fetchOffersPages })
  const [slug, setSlug] = useState('offers')
  const [creating, setCreating] = useState(false)

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Offers page</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Build the storefront /offers page and campaign pages. Sections with nothing live hide themselves; prices come from the running offers.
        </p>
      </div>
      {list.isError ? <Alert tone="error">{getErrorMessage(list.error)}</Alert> : null}
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="offers-page-select" className="block text-xs font-medium text-ink">Page</label>
          <select id="offers-page-select" value={slug} onChange={(e) => setSlug(e.target.value)}
            className="mt-1 rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink">
            {(list.data ?? [{ slug: 'offers', path: '/offers', title: 'Offers', is_published: false }]).map((p) => (
              <option key={p.slug} value={p.slug}>{p.path} · {p.title}{p.is_published ? '' : ' (draft)'}</option>
            ))}
          </select>
        </div>
        {!creating ? <button type="button" className={iconButton} onClick={() => setCreating(true)}><HiOutlinePlus className="h-4 w-4" aria-hidden /> New campaign page</button> : null}
      </div>
      {creating ? <NewCampaign onCreated={(s) => { setCreating(false); setSlug(s) }} onCancel={() => setCreating(false)} /> : null}
      <PageEditor key={slug} slug={slug} onDeleted={() => setSlug('offers')} />
    </div>
  )
}
