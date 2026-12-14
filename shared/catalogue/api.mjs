import { autocomplete, getSimilar, haversineDistance, mapFacilities, recommendedFacilities, searchFacilities } from './query.mjs'
import qualityRatings from '../../data/catalogue/facility-quality-ratings.json' with { type: 'json' }

function numberOrNull(value) {
  return value == null || !String(value).trim() || !Number.isFinite(Number(value)) ? null : Number(value)
}

function postcode(value) {
  return value ? value.padStart(4, '0') : ''
}

function meetsTarget(actual, target) {
  return actual != null && target != null ? actual >= target : null
}

function serviceFromCsv(row, availability) {
  return {
    id: row.id,
    service_name: row.service_name,
    physical_address: row.physical_address,
    physical_suburb: row.physical_suburb,
    physical_state: row.physical_state,
    physical_post_code: postcode(row.physical_post_code),
    aged_care_planning_region: row.aged_care_planning_region_acpr_2018,
    care_type: row.care_type,
    residential_places: numberOrNull(row.residential_places),
    restorative_care_places: numberOrNull(row.restorative_care_places),
    latitude: numberOrNull(row.latitude),
    longitude: numberOrNull(row.longitude),
    provider_name: row.provider_name,
    organisation_type: row.organisation_type,
    abs_remoteness: row.abs_remoteness,
    australian_government_funding: numberOrNull(row.australian_government_funding_2024_25),
    availability_group: availability || 'Unknown',
    data_source: availability ? 'CareLinked residential availability estimate' : 'CareLinked facility dataset',
  }
}

function coordinates(latitude, longitude) {
  return latitude != null && longitude != null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    && (latitude !== 0 || longitude !== 0)
}

function buildDemand(rows, admissions) {
  const capacities = new Map()
  for (const row of rows) {
    if (!row.lga_code_2023 || !row.residential_places) continue
    const key = row.lga_code_2023
    capacities.set(key, (capacities.get(key) ?? 0) + (numberOrNull(row.residential_places) ?? 0))
  }

  const demand = new Map()
  for (const row of admissions) {
    const count = numberOrNull(row.people_count)
    if (row.admission_type !== 'Permanent' || !row.lga_code || count == null) continue
    const previous = demand.get(row.lga_code)?.demand ?? 0
    demand.set(row.lga_code, { lga_name: row.lga_name, lga_code: row.lga_code, demand: previous + count })
  }

  return [...demand.values()].map(item => {
    const supply = capacities.get(item.lga_code) ?? 0
    return { ...item, supply, ratio: item.demand > 0 ? supply / item.demand : null }
  })
}

export function createCatalogueApi({ rows, labels, locations, admissions, boundaries }) {
  const availability = new Map(labels.map(row => [row.facility_id, row.residential_label_name]))
  const services = rows.map(row => serviceFromCsv(row, availability.get(row.id)))
  const byId = new Map(services.map(item => [item.id, item]))
  const located = services.filter(item => coordinates(item.latitude, item.longitude))
  const demand = buildDemand(rows, admissions)

  function selectFacilitiesByDistance(url, catalogue) {
    const params = url.searchParams
    const radius = numberOrNull(params.get('max_distance_km'))
    if (radius == null || radius <= 0) return { candidates: catalogue }

    const code = params.get('postcode')?.trim()
    const keyword = params.get('keyword')?.trim().toLowerCase()
    const suburb = params.get('suburb')?.trim().toLowerCase() || (!code ? keyword : '')
    const areas = suburb || code
      ? locations.filter(row => (!suburb || row.suburb.toLowerCase() === suburb)
        && (!code || postcode(row.postcode) === code)
        && coordinates(numberOrNull(row.latitude), numberOrNull(row.longitude)))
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

  return request => {
    if (request.method !== 'GET') return null
    const url = new URL(request.url)
    switch (url.pathname.replace(/\/$/, '')) {
      case '/api/v1/facilities/recommended':
        return Response.json(recommendedFacilities(url, services))
      case '/api/v1/facilities/search': {
        const { candidates, ...distance } = selectFacilitiesByDistance(url, services)
        return Response.json({ ...searchFacilities(url, candidates), ...distance })
      }
      case '/api/v1/facilities/map': {
        const { candidates, ...distance } = selectFacilitiesByDistance(url, located)
        return Response.json({
          ...mapFacilities(url, candidates, candidates.length, candidates.length),
          ...distance,
          available_overlays: ['demand'],
        })
      }
      case '/api/v1/search/autocomplete': {
        const view = url.searchParams.get('view')
        return Response.json(autocomplete(url, view === 'map' ? located : services))
      }
      case '/api/v1/heatmap/lga-boundaries': return new Response(boundaries, { headers: { 'Content-Type': 'application/geo+json' } })
      case '/api/v1/heatmap/demand': return Response.json({ results: demand, demand_measure: 'Recorded permanent admissions' })
      case '/api/v1/heatmap/crime':
        return Response.json({ available_years: [], results: [], message: 'Crime statistics are not available in this dataset.' })
      case '/api/v1/heatmap/bushfire':
        return Response.json({ results: [], message: 'Bushfire statistics are not available in this dataset.' })
      case '/api/v1/heatmap/heat-risk':
        return Response.json({ results: [], message: 'Heat risk data is not available in this dataset.' })
      default: {
        const match = url.pathname.replace(/\/$/, '').match(/^\/api\/v1\/facilities\/([^/]+)(\/similar)?$/)
        const item = match && byId.get(match[1])
        if (!item) return null
        if (match[2]) {
          return Response.json(getSimilar(item.id, url, located) ?? { total: 0, results: [] })
        }
        const quality = qualityRatings[item.id]
        if (!quality) return Response.json(item)

        return Response.json({
          ...item,
          ...quality,
          rn_minutes_met: meetsTarget(quality.s_rn_care_minutes_actual, quality.s_rn_care_minutes_target),
          total_minutes_met: meetsTarget(quality.s_total_care_minutes_actual, quality.s_total_care_minutes_target),
        })
      }
    }
  }
}
