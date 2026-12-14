import { haversineDistance } from './query.mjs'
import { numberOrNull, postcode } from './service-records.mjs'

export function hasCoordinates(latitude, longitude) {
  return latitude != null && longitude != null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    && (latitude !== 0 || longitude !== 0)
}

export function selectFacilitiesByDistance(url, catalogue, locations, located) {
  const params = url.searchParams
  const radius = numberOrNull(params.get('max_distance_km'))
  if (radius == null || radius <= 0) return { candidates: catalogue }

  const code = params.get('postcode')?.trim()
  const keyword = params.get('keyword')?.trim().toLowerCase()
  const suburb = params.get('suburb')?.trim().toLowerCase() || (!code ? keyword : '')
  const areas = suburb || code
    ? locations.filter(row => (!suburb || row.suburb.toLowerCase() === suburb)
      && (!code || postcode(row.postcode) === code)
      && hasCoordinates(numberOrNull(row.latitude), numberOrNull(row.longitude)))
    : []

  if (suburb && !code && new Set(areas.map(row => `${row.state}-${postcode(row.postcode)}`)).size > 1) {
    return { candidates: catalogue, distance_warning: 'More than one suburb matches. Choose a postcode to apply the distance filter.' }
  }

  const area = areas[0]
  if (!area) {
    return { candidates: catalogue, distance_warning: 'Choose a suburb or postcode to apply the distance filter.' }
  }

  params.delete('suburb')
  params.delete('postcode')
  if (suburb === keyword) params.delete('keyword')
  const lat = Number(area.latitude)
  const lng = Number(area.longitude)
  const candidates = located.filter(item => haversineDistance(lat, lng, item.latitude, item.longitude) <= radius)
  return { candidates, distance_applied: true }
}
