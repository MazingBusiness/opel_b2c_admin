export const ADMIN_SUPPORT_ENDPOINTS = {
  tickets: '/api/v1/admin/support/tickets',
  ticket: (id) => `/api/v1/admin/support/tickets/${encodeURIComponent(id)}`,
  messages: (id) => `/api/v1/admin/support/tickets/${encodeURIComponent(id)}/messages`,
}
