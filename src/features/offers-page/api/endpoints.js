/** Admin Offers page builder endpoints (relative to VITE_API_BASE_URL). */
export const ADMIN_OFFERS_PAGES_ENDPOINT = '/api/v1/admin/offers-pages'

/** @param {string} slug */
export const adminOffersPageEndpoint = (slug) => ADMIN_OFFERS_PAGES_ENDPOINT + '/' + encodeURIComponent(slug)
