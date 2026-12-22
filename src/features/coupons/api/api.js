import { apiClient } from '../../../shared/api/client'

const BASE = '/api/v1/admin/coupons'
const one = (id) => BASE + '/' + encodeURIComponent(String(id))

export async function fetchCoupons(params) {
  const query = {}
  if (params.q) query.q = params.q
  if (params.status) query.status = params.status
  if (params.batch_id) query.batch_id = params.batch_id
  if (params.page > 1) query.page = params.page
  const { data } = await apiClient.get(BASE, { params: query })
  return data
}

export async function fetchCoupon(id) {
  const { data } = await apiClient.get(one(id))
  return data.data
}

export async function createCoupon(payload) {
  const { data } = await apiClient.post(BASE, payload)
  return data.data
}

/** Version-guarded; 409 reason version_conflict. */
export async function updateCoupon(id, payload) {
  const { data } = await apiClient.put(one(id), payload)
  return data.data
}

/** @param {'activate' | 'pause' | 'resume' | 'end'} action */
export async function couponAction(id, action) {
  const { data } = await apiClient.post(one(id) + '/' + action)
  return data.data
}

export async function lookupCouponTargets(params) {
  const { data } = await apiClient.get(BASE + '/lookup', { params })
  return data
}

export async function fetchCouponBatches() {
  const { data } = await apiClient.get(BASE + '/batches')
  return data.data
}

export async function createCouponBatch(payload) {
  const { data } = await apiClient.post(BASE + '/batches', payload)
  return data.data
}

export async function downloadCouponBatch(id) {
  const response = await apiClient.get(BASE + '/batches/' + encodeURIComponent(String(id)) + '/export', { responseType: 'blob' })
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url
  link.download = 'coupon-batch-' + id + '.csv'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Activates every draft code in a batch. */
export async function activateCouponBatch(id) {
  const { data } = await apiClient.post(BASE + '/batches/' + encodeURIComponent(String(id)) + '/activate')
  return data.data
}
