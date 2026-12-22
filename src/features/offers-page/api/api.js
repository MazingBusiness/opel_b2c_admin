import { apiClient } from '../../../shared/api/client'
import { ADMIN_OFFERS_PAGES_ENDPOINT, adminOffersPageEndpoint } from './endpoints'

/**
 * @typedef {{ template: string, label: string, variants: string[], sources: string[], items?: { min: number, max: number, default_min: number, default_max: number }, max_per_page?: number }} TemplateMeta
 * @typedef {{
 *   slug: string, title: string, path: string, is_main: boolean, is_published: boolean,
 *   has_unpublished_changes: boolean, version: number, published_at: string | null, updated_at: string | null,
 * }} OffersPageSummary
 * @typedef {OffersPageSummary & {
 *   draft_sections: Array<Record<string, any>>, can_rollback: boolean,
 *   templates: TemplateMeta[], tones: string[], max_sections: number,
 * }} OffersPageDetail
 * @typedef {{ as_of: string, sections: Array<Record<string, any>>, warnings: Array<{ section_id: string, message: string }> }} OffersPagePreview
 */

/** @returns {Promise<OffersPageSummary[]>} main page first, then campaigns */
export async function fetchOffersPages() {
  const { data } = await apiClient.get(ADMIN_OFFERS_PAGES_ENDPOINT)
  return data.data
}

/** @param {{ slug: string, title: string }} body @returns {Promise<OffersPageDetail>} */
export async function createOffersPage(body) {
  const { data } = await apiClient.post(ADMIN_OFFERS_PAGES_ENDPOINT, body)
  return data.data
}

/** @param {string} slug @returns {Promise<OffersPageDetail>} */
export async function fetchOffersPage(slug) {
  const { data } = await apiClient.get(adminOffersPageEndpoint(slug))
  return data.data
}

/**
 * Draft save; the live page is unchanged until publish. 409 when someone saved first.
 * @param {string} slug
 * @param {{ expected_version: number, title?: string, sections: Array<Record<string, any>> }} body
 * @returns {Promise<OffersPageDetail>}
 */
export async function saveOffersPage(slug, body) {
  const { data } = await apiClient.put(adminOffersPageEndpoint(slug), body)
  return data.data
}

/** @param {string} slug @param {'publish' | 'rollback'} action @param {number} expectedVersion @returns {Promise<OffersPageDetail>} */
export async function offersPageAction(slug, action, expectedVersion) {
  const { data } = await apiClient.post(adminOffersPageEndpoint(slug) + '/' + action, { expected_version: expectedVersion })
  return data.data
}

/**
 * Resolves the posted (unsaved) sections at an optional IST moment.
 * @param {string} slug
 * @param {{ sections?: Array<Record<string, any>>, as_of?: string | null }} body
 * @returns {Promise<OffersPagePreview>}
 */
export async function previewOffersPage(slug, body) {
  const { data } = await apiClient.post(adminOffersPageEndpoint(slug) + '/preview', body)
  return data.data
}

/** @param {string} slug */
export async function deleteOffersPage(slug) {
  await apiClient.delete(adminOffersPageEndpoint(slug))
}
