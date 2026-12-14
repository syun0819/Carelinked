import { readFile } from 'node:fs/promises'
import { parse } from 'csv-parse/sync'
import { createCatalogueApi } from '../../shared/catalogue/api.mjs'

async function readCsv(path) {
  return parse(await readFile(path, 'utf8'), { columns: true, bom: true, skip_empty_lines: true })
}

export async function loadCatalogueApi() {
  const [rows, labels, locations, admissions, boundaries] = await Promise.all([
    readCsv(new URL('../../data/catalogue/aged_care_services.csv', import.meta.url)),
    readCsv(new URL('../../data/catalogue/aged_care_facility_availability.csv', import.meta.url)),
    readCsv(new URL('../../data/catalogue/location_geo.csv', import.meta.url)),
    readCsv(new URL('../../data/catalogue/residential_care_demand_by_service_lga.csv', import.meta.url)),
    readFile(new URL('../../data/catalogue/lga.geojson', import.meta.url), 'utf8'),
  ])

  return createCatalogueApi({ rows, labels, locations, admissions, boundaries })
}
