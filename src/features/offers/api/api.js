import { apiClient } from '../../../shared/api/client'
import { ADMIN_OFFERS_ENDPOINT, ADMIN_OFFERS_LOOKUP_ENDPOINT, ADMIN_OFFERS_PREVIEW_ENDPOINT, ADMIN_OFFERS_REPORTS_ENDPOINT } from './endpoints'

const one = (id) => `${ADMIN_OFFERS_ENDPOINT}/${encodeURIComponent(String(id))}`

/**
 * @typedef {'draft' | 'scheduled' | 'live' | 'paused' | 'ended'} OfferStatus
 * @typedef {'percentage' | 'flat' | 'special_price'} DiscountType
 * @typedef {'product' | 'category' | 'group' | 'brand'} TargetType
 * @typedef {{ value: string, label: string, available: boolean }} OfferTypeOption
 * @typedef {{
 *   id: number, name: string, type: string, status: OfferStatus,
 *   discount_type: DiscountType, discount_value: string, discount_cap: string | null,
 *   applies_to: 'all' | 'targeted', starts_at: string | null, ends_at: string | null,
 *   priority: number, badge_text: string | null, orders_count: number, targets_count: number,
 *   version: number, updated_at: string | null,
 * }} OfferRow
 * @typedef {{ target_type: TargetType, target_id: number, excluded: boolean, label: LookupRow }} OfferTarget
 * @typedef {{ action: string, actor: string | null, changes: Record<string, unknown> | null, at: string | null }} OfferAuditEntry
 * @typedef {OfferRow & { image_url: string | null, terms: string | null, targets: OfferTarget[], audit: OfferAuditEntry[] }} OfferDetail
 * @typedef {{ id: number, name: string, part_no?: string | null, brand?: string | null, category?: string | null, parent?: string | null, group?: string | null, image?: string | null }} LookupRow
 * @typedef {{ products: number, in_stock: number, sample: Array<{ id: number, name: string, part_no: string | null, base_price: string, current_price: string, offer_price: string }>, warnings: Array<{ code: string, message: string, offer_id?: number, products?: number }> }} OfferPreview
 */

/** @returns {Promise<{ data: OfferRow[], meta: { current_page: number, last_page: number, total: number, types: OfferTypeOption[] } }>} */
export async function fetchOffers(params) {
  const query = {}
  if (params.q) query.q = params.q
  if (params.status) query.status = params.status
  if (params.type) query.type = params.type
  if (params.page > 1) query.page = params.page
  const { data } = await apiClient.get(ADMIN_OFFERS_ENDPOINT, { params: query })
  return data
}

/** @returns {Promise<OfferDetail>} */
export async function fetchOffer(id) {
  const { data } = await apiClient.get(one(id))
  return data.data
}

/** New offers are saved as drafts. @returns {Promise<OfferDetail>} */
export async function createOffer(payload) {
  const { data } = await apiClient.post(ADMIN_OFFERS_ENDPOINT, payload)
  return data.data
}

/** Version-guarded; 409 reason version_conflict or confirm_live. @returns {Promise<OfferDetail>} */
export async function updateOffer(id, payload) {
  const { data } = await apiClient.put(one(id), payload)
  return data.data
}

/** @param {'duplicate' | 'activate' | 'pause' | 'resume' | 'end'} action @returns {Promise<OfferDetail>} */
export async function offerAction(id, action) {
  const { data } = await apiClient.post(`${one(id)}/${action}`)
  return data.data
}

/** @returns {Promise<OfferPreview>} */
export async function previewOffer(payload) {
  const { data } = await apiClient.post(ADMIN_OFFERS_PREVIEW_ENDPOINT, payload)
  return data.data
}

/**
 * Target picker, 50 per page. Products need 2+ characters or a category.
 * @param {{ type: TargetType, q?: string, category_id?: number, page?: number }}
 * @returns {Promise<{ data: LookupRow[], meta: { current_page: number, last_page: number, total: number } }>}
 */
export async function lookupOfferTargets(params) {
  const { data } = await apiClient.get(ADMIN_OFFERS_LOOKUP_ENDPOINT, { params })
  return data
}

/** @param {{ from?: string, to?: string, type?: string, scope?: string }} params */
export async function fetchOfferReports(params = {}) {
  const query = {}
  if (params.from) query.from = params.from
  if (params.to) query.to = params.to
  if (params.type) query.type = params.type
  if (params.scope) query.scope = params.scope
  const { data } = await apiClient.get(ADMIN_OFFERS_REPORTS_ENDPOINT, { params: query })
  return data.data
}
