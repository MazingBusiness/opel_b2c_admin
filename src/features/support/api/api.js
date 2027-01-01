import { apiClient } from '../../../shared/api/client'
import { ADMIN_SUPPORT_ENDPOINTS } from './endpoints'

/**
 * @param {{ status?: string, awaiting_reply?: boolean, q?: string, page?: number }} [params]
 */
export async function fetchAdminSupportTickets(params = {}) {
  const query = {}
  if (params.status) query.status = params.status
  if (params.awaiting_reply) query.awaiting_reply = 1
  if (params.q && params.q.trim()) query.q = params.q.trim()
  if (params.page) query.page = params.page
  const { data } = await apiClient.get(ADMIN_SUPPORT_ENDPOINTS.tickets, { params: query })
  return data
}

/** @param {string | number} id */
export async function fetchAdminSupportTicket(id) {
  const { data } = await apiClient.get(ADMIN_SUPPORT_ENDPOINTS.ticket(id))
  return data.data
}

/**
 * @param {string | number} id
 * @param {{ body: string, status?: string }} payload
 */
export async function replyAdminSupportTicket(id, payload) {
  const { data } = await apiClient.post(ADMIN_SUPPORT_ENDPOINTS.messages(id), payload)
  return data.data
}

/**
 * @param {string | number} id
 * @param {string} status
 */
export async function updateAdminSupportTicketStatus(id, status) {
  const { data } = await apiClient.patch(ADMIN_SUPPORT_ENDPOINTS.ticket(id), { status })
  return data.data
}
