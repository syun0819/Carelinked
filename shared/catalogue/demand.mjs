import { numberOrNull } from './service-records.mjs'

export function buildDemand(rows, admissions) {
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
