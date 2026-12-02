import { parse } from 'csv-parse/browser/esm/sync'
import servicesCsv from '../../ai+ml/data/raw/aged_care_services.csv'
import availabilityCsv from '../../ai+ml/data/raw/aged_care_facility_availability.csv'
import locationsCsv from '../../ai+ml/data/raw/location_geo.csv'
import admissionsCsv from '../../ai+ml/data/raw/residential_care_demand_by_service_lga.csv'
import boundaries from '../../frontend/public/data/lga.geojson'
import { createCatalogueApi } from './catalogue-api.js'
import worker from './index.js'

const readCsv = text => parse(text, { columns: true, bom: true, skip_empty_lines: true })
const catalogueApi = createCatalogueApi({
  rows: readCsv(servicesCsv),
  labels: readCsv(availabilityCsv),
  locations: readCsv(locationsCsv),
  admissions: readCsv(admissionsCsv),
  boundaries,
})

export default {
  fetch(request) {
    if (request.method !== 'GET' || !new URL(request.url).pathname.startsWith('/api/v1/')) {
      return worker.fetch(request)
    }

    const response = catalogueApi(request)
    if (!response) return worker.fetch(request)

    response.headers.set('Access-Control-Allow-Origin', '*')
    response.headers.set('Cache-Control', 'public, max-age=300')
    return response
  },
}
