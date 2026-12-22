import { istInputToApi, utcToIstInput } from '../../offers/components/labels'

export const EMPTY_SLIDE = { image_url: '', mobile_image_url: '', alt: '', link_url: '', ends_at: '' }
export const EMPTY_TILE = { category_id: '', title: '', image_url: '', alt: '', link_url: '' }
export const EMPTY_TAB = { label: '', href: '' }

const text = (v) => (v == null ? '' : String(v))
const orNull = (v) => (typeof v === 'string' ? v.trim() || null : v ?? null)
const num = (v) => (v === '' || v == null ? null : Number(v))

/** Saved section to editable form state: nulls become '', UTC times become IST inputs. */
export function toForm(/** @type {Array<Record<string, any>>} */ sections) {
  return sections.map((s) => ({
    ...s,
    title: text(s.title),
    subtitle: text(s.subtitle),
    tone: text(s.tone),
    hidden: Boolean(s.hidden),
    visibility: {
      desktop: s.visibility?.desktop ?? true,
      mobile: s.visibility?.mobile ?? true,
      starts_at: utcToIstInput(s.visibility?.starts_at),
      ends_at: utcToIstInput(s.visibility?.ends_at),
    },
    source: { kind: s.source?.kind ?? '', ids: s.source?.ids ?? [], category_id: text(s.source?.category_id) },
    min_items: text(s.min_items),
    max_items: text(s.max_items),
    ends_at: utcToIstInput(s.ends_at),
    slides: (s.slides ?? []).map((sl) => ({ ...EMPTY_SLIDE, ...Object.fromEntries(Object.entries(sl).map(([k, v]) => [k, text(v)])), ends_at: utcToIstInput(sl.ends_at) })),
    tabs: (s.tabs ?? []).map((t) => ({ label: text(t.label), href: text(t.href) })),
    tiles: (s.tiles ?? []).map((t) => ({ ...EMPTY_TILE, ...Object.fromEntries(Object.entries(t).map(([k, v]) => [k, text(v)])) })),
    items: s.template === 'terms' ? [...(s.items ?? [])] : [],
  }))
}

/**
 * Form state back to the API shape: only the template's fields, '' as null, IST times with +05:30.
 * @param {Array<Record<string, any>>} form
 * @param {Record<string, import('../api/api').TemplateMeta>} templates
 */
export function toPayload(form, templates) {
  return form.map((s) => {
    const meta = templates[s.template]
    const out = {
      id: s.id,
      template: s.template,
      variant: s.variant,
      title: orNull(s.title),
      subtitle: orNull(s.subtitle),
      tone: s.tone || null,
      hidden: Boolean(s.hidden),
      visibility: {
        desktop: Boolean(s.visibility.desktop),
        mobile: Boolean(s.visibility.mobile),
        starts_at: istInputToApi(s.visibility.starts_at),
        ends_at: istInputToApi(s.visibility.ends_at),
      },
    }
    if (meta?.items) {
      const kind = s.source.kind
      out.source = {
        kind,
        ids: kind === 'offer_ids' || kind === 'wallet_coupons' ? s.source.ids : [],
        category_id: kind === 'category' ? num(s.source.category_id) : null,
      }
      out.min_items = num(s.min_items)
      out.max_items = num(s.max_items)
    }
    if (s.template === 'deal_of_the_day') out.ends_at = istInputToApi(s.ends_at)
    if (s.template === 'campaign_hero') {
      out.slides = s.slides.map((sl) => ({
        image_url: sl.image_url.trim(), mobile_image_url: orNull(sl.mobile_image_url), alt: sl.alt.trim(),
        link_url: orNull(sl.link_url), ends_at: istInputToApi(sl.ends_at),
      }))
    }
    if (s.template === 'offer_tabs') out.tabs = s.tabs.filter((t) => t.label.trim() || t.href.trim()).map((t) => ({ label: t.label.trim(), href: t.href.trim() }))
    if (s.template === 'category_tiles') {
      out.tiles = s.tiles.map((t) => ({
        category_id: num(t.category_id), title: t.title.trim(), image_url: t.image_url.trim(), alt: t.alt.trim(), link_url: t.link_url.trim(),
      }))
    }
    if (s.template === 'terms') out.items = s.items.map((t) => t.trim()).filter(Boolean)
    return out
  })
}

/** @param {import('../api/api').TemplateMeta} meta */
export function newSection(meta) {
  const id = meta.template.replaceAll('_', '-') + '-' + Date.now().toString(36)
  return toForm([{
    id,
    template: meta.template,
    variant: meta.variants[0],
    source: meta.sources.length ? { kind: meta.sources[0], ids: [], category_id: null } : undefined,
    slides: meta.template === 'campaign_hero' ? [{ ...EMPTY_SLIDE }] : [],
    tiles: meta.template === 'category_tiles' ? [{ ...EMPTY_TILE }] : [],
    items: meta.template === 'terms' ? [''] : [],
  }])[0]
}
