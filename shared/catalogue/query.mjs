function getAllParams(url, key) {
  const repeated = url.searchParams.getAll(key)
  return repeated.flatMap(value => String(value).split(',')).map(v => v.trim()).filter(Boolean)
}

function includesText(value, query) {
  return String(value || '').toLowerCase().includes(String(query || '').toLowerCase())
}

export function toNumber(value, fallback = null) {
  if (value == null || value === '') return fallback
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

export function haversineDistance(lat1, lon1, lat2, lon2) {
  const toRad = degrees => degrees * Math.PI / 180
  const earthKm = 6371
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return earthKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function withDistance(items, lat, lng) {
  if (lat == null || lng == null) return items
  return items.map(item => ({
    ...item,
    distance_km: item.latitude != null && item.longitude != null
      ? Math.round(haversineDistance(lat, lng, item.latitude, item.longitude) * 10) / 10
      : null
  }))
}

export function searchFacilities(url, catalogue, pageSize = 20, maxPageSize = 100) {
  const keyword = url.searchParams.get('keyword')
  const suburb = url.searchParams.get('suburb')
  const postcode = url.searchParams.get('postcode')
  const region = url.searchParams.get('region')
  const careTypes = getAllParams(url, 'care_type')
  const remoteness = url.searchParams.get('abs_remoteness')
  const minBeds = toNumber(url.searchParams.get('min_beds'))
  const maxBeds = toNumber(url.searchParams.get('max_beds'))
  const userLat = toNumber(url.searchParams.get('user_lat'))
  const userLng = toNumber(url.searchParams.get('user_lng'))
  const sortBy = url.searchParams.get('sort_by') || 'name'
  const limit = Math.min(toNumber(url.searchParams.get('limit'), pageSize), maxPageSize)
  const offset = toNumber(url.searchParams.get('offset'), 0)

  let results = [...catalogue]

  if (keyword) {
    results = results.filter(item =>
      includesText(item.service_name, keyword) ||
      includesText(item.provider_name, keyword) ||
      includesText(item.physical_suburb, keyword) ||
      includesText(item.aged_care_planning_region, keyword)
    )
  }
  if (suburb) results = results.filter(item => includesText(item.physical_suburb, suburb))
  if (postcode) results = results.filter(item => item.physical_post_code === postcode)
  if (region) results = results.filter(item => includesText(item.aged_care_planning_region, region))
  if (careTypes.length) results = results.filter(item => careTypes.includes(item.care_type))
  if (remoteness) results = results.filter(item => item.abs_remoteness === remoteness)
  if (minBeds != null) results = results.filter(item => (item.residential_places || 0) >= minBeds)
  if (maxBeds != null) results = results.filter(item => (item.residential_places || 0) <= maxBeds)

  results = withDistance(results, userLat, userLng)

  if (sortBy === 'beds_desc') {
    results.sort((a, b) => (b.residential_places || 0) - (a.residential_places || 0))
  } else if (sortBy === 'beds_asc') {
    results.sort((a, b) => (a.residential_places || 0) - (b.residential_places || 0))
  } else if (sortBy === 'distance') {
    results.sort((a, b) => (a.distance_km ?? Number.MAX_SAFE_INTEGER) - (b.distance_km ?? Number.MAX_SAFE_INTEGER))
  } else {
    results.sort((a, b) => a.service_name.localeCompare(b.service_name))
  }

  const total = results.length
  const page = results.slice(offset, offset + limit)
  return {
    total,
    results: page,
    matching_available: false,
    message: total === 0 ? 'No facilities found. Try adjusting your search criteria.' : null
  }
}

export function mapFacilities(url, catalogue, pageSize = 20, maxPageSize = 100) {
  const response = searchFacilities(url, catalogue, pageSize, maxPageSize)
  return {
    total: response.total,
    results: response.results.map(item => ({
      id: item.id,
      service_name: item.service_name,
      latitude: item.latitude,
      longitude: item.longitude,
      care_type: item.care_type,
      residential_places: item.residential_places,
      availability_group: item.availability_group,
      availability_care_type: item.availability_care_type,
      availability_recorded_on: item.availability_recorded_on,
      restorative_care_places: item.restorative_care_places,
      data_source: item.data_source,
      provider_name: item.provider_name,
      physical_suburb: item.physical_suburb,
      physical_post_code: item.physical_post_code
    })),
    message: response.message
  }
}

export function recommendedFacilities(url, catalogue) {
  const limit = Math.min(toNumber(url.searchParams.get('limit'), 6), 20)
  const userLat = toNumber(url.searchParams.get('user_lat'))
  const userLng = toNumber(url.searchParams.get('user_lng'))
  const results = withDistance([...catalogue], userLat, userLng)
    .sort((a, b) => {
      if (userLat != null && userLng != null) {
        return (a.distance_km ?? Number.MAX_SAFE_INTEGER) - (b.distance_km ?? Number.MAX_SAFE_INTEGER)
      }
      return (b.residential_places || 0) - (a.residential_places || 0)
    })
    .slice(0, limit)
  return { total: results.length, results }
}

export function getSimilar(id, url, catalogue) {
  const limit = Math.min(toNumber(url.searchParams.get('limit'), 4), 20)
  const target = catalogue.find(item => item.id === id)
  if (!target) return null
  const results = catalogue
    .filter(item => item.id !== id)
    .map(item => ({
      ...item,
      distance_km: target.latitude && target.longitude && item.latitude && item.longitude
        ? Math.round(haversineDistance(target.latitude, target.longitude, item.latitude, item.longitude) * 10) / 10
        : null
    }))
    .sort((a, b) => {
      if (a.care_type === target.care_type && b.care_type !== target.care_type) return -1
      if (a.care_type !== target.care_type && b.care_type === target.care_type) return 1
      return (a.distance_km ?? Number.MAX_SAFE_INTEGER) - (b.distance_km ?? Number.MAX_SAFE_INTEGER)
    })
    .slice(0, limit)
  return { total: results.length, results }
}

export function autocomplete(url, catalogue) {
  const q = String(url.searchParams.get('q') || '').trim()
  if (q.length < 2) return { facilities: [], suburbs: [], postcodes: [] }
  const compare = url.searchParams.get('view') === 'compare'
  const matches = catalogue.filter(item =>
    includesText(item.service_name, q) ||
    includesText(item.physical_suburb, q) ||
    includesText(item.physical_post_code, q) ||
    (compare && includesText(item.provider_name, q))
  )
  const suburbs = new Map()
  const postcodes = new Map()
  for (const item of matches) {
    suburbs.set(`${item.physical_suburb}-${item.physical_post_code}`, {
      name: item.physical_suburb,
      postcode: item.physical_post_code,
      type: 'suburb'
    })
    postcodes.set(item.physical_post_code, {
      postcode: item.physical_post_code,
      suburb: item.physical_suburb,
      type: 'postcode'
    })
  }
  return {
    facilities: matches.slice(0, 8).map(item => ({
      id: item.id,
      name: item.service_name,
      type: 'facility',
      suburb: item.physical_suburb,
      state: item.physical_state,
      postcode: item.physical_post_code
    })),
    suburbs: [...suburbs.values()].slice(0, 6),
    postcodes: [...postcodes.values()].slice(0, 6)
  }
}
