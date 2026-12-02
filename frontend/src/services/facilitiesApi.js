
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''

async function request(path, params = {}, options = {}) {
  const url = new URL(`${API_BASE_URL}${path}`, window.location.origin)
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    if (Array.isArray(value)) {
      value.forEach(v => url.searchParams.append(key, v))
    } else {
      url.searchParams.append(key, value)
    }
  })
  const res = await fetch(url, { signal: options.signal })
  if (!res.ok) {
    let detail = ''
    try {
      const errorBody = await res.json()
      detail = errorBody.detail ? `: ${JSON.stringify(errorBody.detail)}` : ''
    } catch {
      detail = ''
    }
    const error = new Error(`API request failed: ${res.status}${detail}`)
    error.status = res.status
    throw error
  }
  return res.json()
}

export function searchFacilities(params = {}, options = {}) {
  return request('/api/v1/facilities/search', params, options)
}

export function getSearchAutocomplete(q, options = {}) {
  return request('/api/v1/search/autocomplete', { q, view: options.map ? 'map' : undefined }, options)
}

export function getCompareAutocomplete(q, options = {}) {
  return request('/api/v1/search/autocomplete', { q, view: 'compare' }, options)
}

export async function getRecommendedFacilities(params = {}) {
  return request('/api/v1/facilities/recommended', params)
}

export function getMapFacilities(params = {}, options) {
  return request('/api/v1/facilities/map', params, options)
}

export function getFacilityDetail(facilityId, options) {
  return request(`/api/v1/facilities/${encodeURIComponent(facilityId)}`, {}, options)
}

export function getSimilarFacilities(facilityId, limit = 4, options) {
  return request(`/api/v1/facilities/${encodeURIComponent(facilityId)}/similar`, { limit }, options)
}

export function getHeatmapLgaBoundaries() {
  return request('/api/v1/heatmap/lga-boundaries')
}

export function getHeatmapDemand() {
  return request('/api/v1/heatmap/demand')
}

export function getHeatmapBushfire() {
  return request('/api/v1/heatmap/bushfire')
}

export function getHeatmapCrime(params = {}) {
  return request('/api/v1/heatmap/crime', params)
}

export function getHeatmapHeatRisk() {
  return request('/api/v1/heatmap/heat-risk')
}
