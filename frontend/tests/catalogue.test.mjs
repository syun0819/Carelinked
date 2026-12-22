import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parse } from 'csv-parse/sync'
import vercel from '../api/catalogue.js'
import { loadCatalogueApi } from '../server/catalogue-data.js'
import { servePublicApi } from '../../shared/catalogue/public-api.mjs'

const catalogue = await loadCatalogueApi()
const snapshot = new URL('../../data/catalogue/', import.meta.url)
const readCsv = filename => parse(readFileSync(new URL(filename, snapshot)), { columns: true, bom: true })
const services = readCsv('aged_care_services.csv')
const labels = readCsv('aged_care_facility_availability.csv')
const ratings = JSON.parse(readFileSync(new URL('facility-quality-ratings.json', snapshot), 'utf8'))
const request = (path, options) => new Request(new URL(path, 'http://localhost'), options)

test('published services have unique IDs and ratings reference residential services', async () => {
  const byId = new Map(services.map(service => [service.id, service]))
  assert.equal(byId.size, services.length)
  for (const label of labels) assert.ok(byId.has(label.facility_id), label.facility_id)
  for (const id of Object.keys(ratings)) assert.equal(byId.get(id)?.care_type, 'Residential', id)

  const rated = Object.entries(ratings).find(([, rating]) => rating.overall_star_rating != null)
  const unrated = services.find(service => service.care_type === 'Residential' && !ratings[service.id])
  const [id, rating] = rated
  const detail = await catalogue(request(`/api/v1/facilities/${id}`)).json()
  assert.equal(detail.overall_star_rating, rating.overall_star_rating)
  assert.equal((await catalogue(request(`/api/v1/facilities/${unrated.id}`)).json()).overall_star_rating, undefined)
})

test('short-term restorative care uses restorative availability across search, details and map', async () => {
  const byId = new Map(labels.map(label => [label.facility_id, label]))
  const service = services.find(row => row.care_type === 'Short-Term Restorative Care (STRC)' && row.latitude && row.longitude
    && byId.get(row.id)?.restorative_care_label_name !== byId.get(row.id)?.residential_label_name)
  const { id } = service
  const expected = byId.get(id).restorative_care_label_name
  const expectedDate = byId.get(id).created_at.slice(0, 10)
  const query = new URLSearchParams({ care_type: service.care_type, keyword: service.service_name })
  const endpoints = [`/api/v1/facilities/search?${query}&limit=100`, `/api/v1/facilities/map?${query}`, `/api/v1/facilities/${id}`]
  for (const endpoint of endpoints) {
    let data = await catalogue(request(endpoint)).json()
    if (data.results) data = data.results.find(result => result.id === id)
    assert.ok(data, endpoint)
    assert.equal(data.availability_care_type, 'Short-term restorative care', endpoint)
    assert.equal(data.availability_group, expected, endpoint)
    assert.equal(data.availability_recorded_on, expectedDate, endpoint)
  }
})

test('Vercel rewrites serve the published catalogue, boundaries and available overlays', async () => {
  const search = await vercel.fetch(request('/api/catalogue?catalogueRoute=facilities/search&limit=2'))
  assert.equal(search.status, 200)
  assert.equal((await search.json()).total, services.length)
  const map = await vercel.fetch(request('/api/catalogue?catalogueRoute=facilities/map&limit=1'))
  assert.deepEqual((await map.json()).available_overlays, ['demand'])
  const boundaries = await vercel.fetch(request('/api/catalogue?catalogueRoute=heatmap/lga-boundaries'))
  assert.match(boundaries.headers.get('Content-Type'), /geo\+json/)
  const expected = JSON.parse(readFileSync(new URL('lga.geojson', snapshot), 'utf8'))
  assert.deepEqual(await boundaries.json(), expected)
  const crime = await vercel.fetch(request('/api/catalogue?catalogueRoute=heatmap/crime'))
  assert.deepEqual((await crime.json()).results, [])
})

test('public routes return a real missing-resource response and mark wait-time estimates as a demo', async () => {
  const missing = await servePublicApi(request('/api/v1/facilities/no-such-service'), catalogue)
  assert.equal(missing.status, 404)
  const estimate = await vercel.fetch(request('/api/catalogue?catalogueRoute=waittime/estimate', { method: 'POST', body: '{}' }))
  assert.equal(estimate.status, 200)
  assert.equal(estimate.headers.get('Cache-Control'), 'no-store')
  assert.match((await estimate.json()).explanation, /demo/i)
})
