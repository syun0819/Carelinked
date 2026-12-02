import { readFile } from 'node:fs/promises'
import { parse } from 'csv-parse/sync'
import { createCatalogueApi } from '../cloudflare-worker/src/catalogue-api.js'

async function readCsv(path) {
  return parse(await readFile(path, 'utf8'), { columns: true, bom: true, skip_empty_lines: true })
}

export async function createLocalMapApi() {
  const [rows, labels, locations, admissions, boundaries] = await Promise.all([
    readCsv(new URL('../ai+ml/data/raw/aged_care_services.csv', import.meta.url)),
    readCsv(new URL('../ai+ml/data/raw/aged_care_facility_availability.csv', import.meta.url)),
    readCsv(new URL('../ai+ml/data/raw/location_geo.csv', import.meta.url)),
    readCsv(new URL('../ai+ml/data/raw/residential_care_demand_by_service_lga.csv', import.meta.url)),
    readFile(new URL('./public/data/lga.geojson', import.meta.url), 'utf8'),
  ])

  return createCatalogueApi({ rows, labels, locations, admissions, boundaries })
}
