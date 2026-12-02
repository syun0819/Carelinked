import { readFile } from 'node:fs/promises'
import { parse } from 'csv-parse/sync'
import { createCatalogueApi } from '../cloudflare-worker/src/catalogue-api.js'

async function readCsv(name) {
  const path = new URL(`../ai+ml/data/raw/${name}.csv`, import.meta.url)
  return parse(await readFile(path, 'utf8'), { columns: true, bom: true, skip_empty_lines: true })
}

export async function createLocalMapApi() {
  const [rows, labels, locations, admissions, boundaries] = await Promise.all([
    readCsv('aged_care_services'),
    readCsv('aged_care_facility_availability'),
    readCsv('location_geo'),
    readCsv('residential_care_demand_by_service_lga'),
    readFile(new URL('./public/data/lga.geojson', import.meta.url), 'utf8'),
  ])

  return createCatalogueApi({ rows, labels, locations, admissions, boundaries })
}
