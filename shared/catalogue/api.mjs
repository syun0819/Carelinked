import { autocomplete, getSimilar, mapFacilities, recommendedFacilities, searchFacilities } from './query.mjs'
import qualityRatings from '../../data/catalogue/facility-quality-ratings.json' with { type: 'json' }

import { hasCoordinates, selectFacilitiesByDistance } from './locations.mjs'
import { buildDemand } from './demand.mjs'
import { serviceFromCsv } from './service-records.mjs'

function meetsTarget(actual, target) {
  return actual != null && target != null ? actual >= target : null
}

export function createCatalogueApi({ rows, labels, locations, admissions, boundaries }) {
  const availability = new Map(labels.map(row => [row.facility_id, row]))
  const services = rows.map(row => serviceFromCsv(row, availability.get(row.id)))
  const byId = new Map(services.map(item => [item.id, item]))
  const located = services.filter(item => hasCoordinates(item.latitude, item.longitude))
  const demand = buildDemand(rows, admissions)

  return request => {
    if (request.method !== 'GET') return null
    const url = new URL(request.url)
    switch (url.pathname.replace(/\/$/, '')) {
      case '/api/v1/facilities/recommended':
        return Response.json(recommendedFacilities(url, services))
      case '/api/v1/facilities/search': {
        const { candidates, ...distance } = selectFacilitiesByDistance(url, services, locations, located)
        return Response.json({ ...searchFacilities(url, candidates), ...distance })
      }
      case '/api/v1/facilities/map': {
        const { candidates, ...distance } = selectFacilitiesByDistance(url, located, locations, located)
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
