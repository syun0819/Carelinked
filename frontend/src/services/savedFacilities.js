import { caseRequest } from './casesApi'

const pendingKey = 'carelinked.pendingFacilitySave'

export function saveFacility(facility) {
  return caseRequest('/my-list', { method: 'POST', body: facility })
}

export function rememberPendingFacility(facility) {
  sessionStorage.setItem(pendingKey, JSON.stringify(facility))
}

export async function savePendingFacility() {
  const pending = sessionStorage.getItem(pendingKey)
  if (!pending) return false
  await saveFacility(JSON.parse(pending))
  sessionStorage.removeItem(pendingKey)
  return true
}
