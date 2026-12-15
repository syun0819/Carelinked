import { availabilityForService } from './availability.mjs'

export function numberOrNull(value) {
  return value == null || !String(value).trim() || !Number.isFinite(Number(value)) ? null : Number(value)
}

export function postcode(value) {
  return value ? value.padStart(4, '0') : ''
}

export function serviceFromCsv(row, availability) {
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
    ...availabilityForService(row, availability),
  }
}
