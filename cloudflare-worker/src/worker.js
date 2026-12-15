import { parse } from 'csv-parse/browser/esm/sync'
import servicesCsv from '../../data/catalogue/aged_care_services.csv'
import availabilityCsv from '../../data/catalogue/aged_care_facility_availability.csv'
import locationsCsv from '../../data/catalogue/location_geo.csv'
import admissionsCsv from '../../data/catalogue/residential_care_demand_by_service_lga.csv'
import boundaries from '../../data/catalogue/lga.geojson'
import { createCatalogueApi } from '../../shared/catalogue/api.mjs'
import { servePublicApi } from '../../shared/catalogue/public-api.mjs'

const readCsv = text => parse(text, { columns: true, bom: true, skip_empty_lines: true })
const catalogueApi = createCatalogueApi({
  rows: readCsv(servicesCsv),
  labels: readCsv(availabilityCsv),
  locations: readCsv(locationsCsv),
  admissions: readCsv(admissionsCsv),
  boundaries,
})

export default {
  async fetch(request) {
    const response = await servePublicApi(request, catalogueApi)
    response.headers.set('Access-Control-Allow-Origin', '*')
    response.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type')
    if (response.ok && request.method === 'GET') {
      response.headers.set('Cache-Control', 'public, max-age=300')
    }
    return response
  },
}
