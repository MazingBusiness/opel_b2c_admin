import { apiClient } from '../../../shared/api/client'
import { ADMIN_HOME_ENDPOINT, ADMIN_HOME_LOOKUP_ENDPOINT } from './endpoints'

/**
 * @typedef {{ image_url: string, link_url: string | null, alt?: string | null }} HeroSlide
 * @typedef {{
 *   eyebrow: string | null, title: string, subtitle: string | null, badge: string | null,
 *   cta_label: string | null, href: string, image_url: string, tone: string | null,
 * }} Banner
 * @typedef {{ id: string, type: 'hero', hidden: boolean, slides: HeroSlide[] }} HeroSection
 * @typedef {{
 *   id: string, type: 'category_band', hidden: boolean, group_id: number, title: string | null,
 *   product_limit: number, pinned_part_nos: string[], show_brands?: boolean,
 *   brands: BandPick[], categories: BandPick[], pinned_products?: PinnedProduct[],
 * }} BandSection
 * @typedef {{ id: number, image_url: string | null, name?: string, image?: string | null }} BandPick
 * @typedef {{ part_no: string, name: string | null, image: string | null }} PinnedProduct
 * @typedef {{ id: number, name: string, image: string | null, part_no?: string | null, brand?: string | null, in_stock?: boolean }} LookupRow
 * @typedef {{ id: string, type: 'banner_row', hidden: boolean, banners: Banner[] }} BannerRowSection
 * @typedef {HeroSection | BandSection | BannerRowSection} HomeSection
 * @typedef {{ id: number, name: string, slug: string, visible: boolean }} HomeGroup
 * @typedef {{
 *   version: number, is_default: boolean, updated_at: string | null, sections: HomeSection[],
 *   groups: HomeGroup[], tones: string[],
 * }} HomeLayout
 */

/** @returns {Promise<HomeLayout>} */
export async function fetchHomeLayout() {
  const { data } = await apiClient.get(ADMIN_HOME_ENDPOINT)
  return data
}

/**
 * Whole-layout save, version-guarded (409 when someone saved first).
 * @param {{ expected_version: number, sections: HomeSection[] }} body
 * @returns {Promise<HomeLayout>}
 */
export async function saveHomeLayout(body) {
  const { data } = await apiClient.put(ADMIN_HOME_ENDPOINT, body)
  return data
}

/**
 * Typeahead rows for the band editor (max 10).
 * @param {{ type: 'product' | 'brand' | 'category', q?: string, group_id?: number }} params
 * @returns {Promise<LookupRow[]>}
 */
export async function lookupHome(params) {
  const { data } = await apiClient.get(ADMIN_HOME_LOOKUP_ENDPOINT, { params })
  return data.data
}
