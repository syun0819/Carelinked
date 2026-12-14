import { facilities } from './fixtures/facilities.js'
import { autocomplete, getSimilar, mapFacilities, recommendedFacilities, searchFacilities, toNumber } from '../../shared/catalogue/query.mjs'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
}

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    ...CORS_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=300'
  }
})

const error = (detail, status = 404) => json({ detail }, status)

async function estimateWaitTime(request) {
  const body = await request.json().catch(() => ({}))
  const urgency = String(body.urgency || body.priority || '').toLowerCase()
  const hasHighNeed = Object.values(body).some(value => String(value).toLowerCase().includes('high'))
  let days = 41
  if (urgency.includes('urgent') || hasHighNeed) days = 24
  if (String(body.location || '').toLowerCase().includes('regional')) days += 14
  const outcome = days <= 30 ? 'less_than_median' : days <= 60 ? 'around_median' : 'more_than_median'
  const category = days <= 30 ? 'Shorter than average' : days <= 60 ? 'Around average' : 'Longer than average'
  return {
    outcome,
    estimated_days: days,
    estimate_days: days,
    wait_days: days,
    category,
    outcome_label: category,
    message: `Estimated wait time: ${days} days`,
    explanation: 'Demo estimate based on AIHW median wait-time context and portfolio-site inputs.'
  }
}

function heatmapDemand() {
  return json({
    results: [
      { lga_name: 'Melbourne', supply: 420, demand: 510, ratio: 0.82 },
      { lga_name: 'Sydney', supply: 500, demand: 650, ratio: 0.77 },
      { lga_name: 'Adelaide', supply: 260, demand: 300, ratio: 0.87 },
      { lga_name: 'Perth', supply: 340, demand: 360, ratio: 0.94 }
    ]
  })
}

function heatmapBushfire() {
  return json({
    results: [
      { lga_name: 'Melbourne', bushfire_count: 4 },
      { lga_name: 'Sydney', bushfire_count: 8 },
      { lga_name: 'Adelaide', bushfire_count: 6 },
      { lga_name: 'Parkes', bushfire_count: 18 }
    ]
  })
}

function heatmapCrime(url) {
  const year = toNumber(url.searchParams.get('year'), 2024)
  return json({
    year,
    available_years: [2024, 2023, 2022],
    results: [
      { lga_name: 'Melbourne', adjusted_rate: 7200 },
      { lga_name: 'Sydney', adjusted_rate: 6900 },
      { lga_name: 'Adelaide', adjusted_rate: 4100 },
      { lga_name: 'Perth', adjusted_rate: 3900 }
    ]
  })
}

function heatmapHeatRisk() {
  return json({
    results: facilities.map(item => ({
      id: item.id,
      lat: item.latitude,
      lon: item.longitude,
      risk_score: Math.min(1, Math.max(0.1, (item.residential_places || 50) / 160)),
      heat_risk: (item.residential_places || 0) > 100 ? 'High' : 'Moderate'
    }))
  })
}

function lgaBoundaries() {
  const boxes = [
    ['Melbourne', [144.86, -37.88, 145.05, -37.74]],
    ['Sydney', [151.12, -33.93, 151.29, -33.78]],
    ['Adelaide', [138.50, -35.02, 138.69, -34.84]],
    ['Perth', [115.75, -32.03, 115.96, -31.87]],
    ['Parkes', [148.10, -33.20, 148.25, -33.08]]
  ]
  return json({
    type: 'FeatureCollection',
    features: boxes.map(([name, [west, south, east, north]]) => ({
      type: 'Feature',
      properties: {
        lga_name: name,
        lga_name_2021: name,
        LGA_NAME: name
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [west, south],
          [east, south],
          [east, north],
          [west, north],
          [west, south]
        ]]
      }
    }))
  })
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS })

    const url = new URL(request.url)
    const path = url.pathname.replace(/\/$/, '')

    if (path === '/health') return json({ ok: true, service: 'carelinked-worker' })
    if (path === '/api/v1/facilities/recommended') return json(recommendedFacilities(url, facilities))
    if (path === '/api/v1/facilities/search') return json(searchFacilities(url, facilities))
    if (path === '/api/v1/facilities/map') return json(mapFacilities(url, facilities))
    if (path === '/api/v1/search/autocomplete') return json(autocomplete(url, facilities))
    if (path === '/api/v1/waittime/estimate' && request.method === 'POST') return json(await estimateWaitTime(request))
    if (path === '/api/v1/heatmap/demand') return heatmapDemand()
    if (path === '/api/v1/heatmap/bushfire') return heatmapBushfire()
    if (path === '/api/v1/heatmap/crime') return heatmapCrime(url)
    if (path === '/api/v1/heatmap/heat-risk') return heatmapHeatRisk()
    if (path === '/api/v1/heatmap/lga-boundaries') return lgaBoundaries()

    const similarMatch = path.match(/^\/api\/v1\/facilities\/([^/]+)\/similar$/)
    if (similarMatch) {
      const response = getSimilar(similarMatch[1], url, facilities)
      return response ? json(response) : error('Facility not found.', 404)
    }

    const detailMatch = path.match(/^\/api\/v1\/facilities\/([^/]+)$/)
    if (detailMatch) {
      const facility = facilities.find(item => item.id === detailMatch[1])
      return facility ? json(facility) : error('Facility not found.', 404)
    }

    return error('Not found.', 404)
  }
}
