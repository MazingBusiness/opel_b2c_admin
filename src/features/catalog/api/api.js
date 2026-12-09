import { apiClient } from '../../../shared/api/client'
import { ADMIN_CATALOG_ENDPOINTS } from './endpoints'

/**
 * @typedef {'groups' | 'categories' | 'products'} CatalogListEntity
 * @typedef {CatalogListEntity | 'variants'} CatalogEntity
 * @typedef {'string' | 'text' | 'url' | 'urls' | 'int' | 'qty' | 'money' | 'stock' | 'bool' | 'sort'} FieldKind
 *
 * @typedef {{
 *   field: string, kind: FieldKind, b2b: unknown, override: unknown, effective: unknown, overridden: boolean,
 * }} CatalogFieldRow
 *
 * @typedef {{
 *   id: number, part_no: string, is_default: boolean, version: number, overridden_fields: string[],
 *   locked: Array<{ field: string, value: unknown }>, fields: CatalogFieldRow[],
 * }} CatalogVariant
 *
 * @typedef {{
 *   ok: boolean, entity: CatalogEntity, id: number, version: number, override_updated_at: string | null,
 *   overridden_fields: string[], item: Record<string, any>, locked: Array<{ field: string, value: unknown }>,
 *   fields: CatalogFieldRow[], seo: { type: string, key: string, admin_path: string } | null,
 *   variants?: CatalogVariant[],
 * }} CatalogDetail
 *
 * @typedef {{ current_page: number, last_page: number, per_page: number, total: number, from: number | null, to: number | null }} PageMeta
 */

/**
 * Product export filters (same names as the list endpoint).
 * @typedef {{
 *   q?: string, group_id?: string, category_id?: string, brand_id?: string,
 *   visibility?: string, stock?: string, price?: string, edits?: string,
 * }} ProductExportFilters
 */

/** @param {Record<string, unknown>} params */
function compact(params) {
  /** @type {Record<string, string | number>} */
  const out = {}
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') out[key] = /** @type {string | number} */ (value)
  }
  return out
}

/**
 * @returns {Promise<{
 *   groups: Array<{ id: number, name: string }>,
 *   categories: Array<{ id: number, name: string, group_id: number, parent_id: number | null }>,
 *   brands: Array<{ id: number, name: string }>,
 * }>}
 */
export async function fetchProductExportOptions() {
  const { data } = await apiClient.get(ADMIN_CATALOG_ENDPOINTS.productExportOptions)
  return data
}

/** @param {ProductExportFilters} filters */
export async function countProductsForExport(filters) {
  const { data } = await apiClient.get(ADMIN_CATALOG_ENDPOINTS.list('products'), {
    params: { ...compact(filters), per_page: 1 },
  })
  return /** @type {number} */ (data.meta.total)
}

/**
 * Downloads the file through the authed client (Bearer header) and saves it.
 * @param {ProductExportFilters} filters
 * @param {'xlsx' | 'csv'} format
 */
export async function downloadProductExport(filters, format) {
  try {
    const response = await apiClient.get(ADMIN_CATALOG_ENDPOINTS.productExport, {
      params: { ...compact(filters), format },
      responseType: 'blob',
    })
    const disposition = String(response.headers['content-disposition'] ?? '')
    const match = /filename="?([^";]+)"?/i.exec(disposition)
    const url = URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = url
    link.download = match?.[1] ?? `opel-products.${format}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (error) {
    // Error bodies arrive as a Blob too; turn them back into JSON for getErrorMessage.
    const err = /** @type {{ response?: { data?: unknown } }} */ (error)
    if (err.response?.data instanceof Blob) {
      try {
        err.response.data = JSON.parse(await err.response.data.text())
      } catch {
        // keep the original error
      }
    }
    throw error
  }
}

/**
 * @typedef {'hide' | 'unhide' | 'ignored' | 'error'} ImportRowStatus
 * @typedef {{
 *   line: number, part_no: string, value: string, status: ImportRowStatus, product_id: number | null,
 *   name: string | null, current: string | null, message: string | null,
 * }} ImportRow
 * @typedef {{
 *   ok: boolean, applied: boolean, truncated: boolean, rows: ImportRow[],
 *   summary: { rows: number, hide: number, unhide: number, unchanged: number, ignored: number, errors: number },
 * }} ImportResult
 */

/**
 * Visibility re-import of the export sheet. `preview` writes nothing; `apply`
 * re-reads the same file against current data and saves in one go.
 * @param {File} file
 * @param {'preview' | 'apply'} mode
 * @returns {Promise<ImportResult>}
 */
export async function importProductVisibility(file, mode) {
  const body = new FormData()
  body.append('file', file)
  body.append('mode', mode)
  const { data } = await apiClient.post(ADMIN_CATALOG_ENDPOINTS.productImport, body, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}

/**
 * @param {CatalogListEntity} entity
 * @param {{ q?: string, filter?: string, level?: string, page?: number, per_page?: number }} params
 * @returns {Promise<{ ok: boolean, data: Array<Record<string, any>>, meta: PageMeta }>}
 */
export async function fetchCatalogList(entity, params = {}) {
  /** @type {Record<string, string | number>} */
  const query = {}
  if (params.q) query.q = params.q
  if (params.filter) query.filter = params.filter
  if (params.level) query.level = params.level
  if (params.page && params.page > 1) query.page = params.page
  if (params.per_page) query.per_page = params.per_page

  const { data } = await apiClient.get(ADMIN_CATALOG_ENDPOINTS.list(entity), { params: query })
  return data
}

/**
 * @param {CatalogEntity} entity
 * @param {number | string} id
 * @returns {Promise<CatalogDetail>}
 */
export async function fetchCatalogItem(entity, id) {
  const { data } = await apiClient.get(ADMIN_CATALOG_ENDPOINTS.item(entity, id))
  return data
}

/**
 * Version-guarded save. `fields`: present key = set override; null = reset that field to B2B.
 * @param {CatalogEntity} entity
 * @param {number | string} id
 * @param {{ expected_version: number, fields: Record<string, unknown> }} body
 * @returns {Promise<CatalogDetail>}
 */
export async function saveCatalogItem(entity, id, body) {
  const { data } = await apiClient.put(ADMIN_CATALOG_ENDPOINTS.item(entity, id), body)
  return data
}

/**
 * @param {CatalogEntity} entity
 * @param {number | string} id
 * @param {{ expected_version: number, fields?: string[] }} body
 * @returns {Promise<CatalogDetail>}
 */
export async function resetCatalogItem(entity, id, body) {
  const { data } = await apiClient.post(ADMIN_CATALOG_ENDPOINTS.reset(entity, id), body)
  return data
}
