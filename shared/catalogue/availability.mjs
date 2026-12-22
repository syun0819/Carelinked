export function availabilityForService(service, labels) {
  let group
  let careType

  if (service.care_type === 'Short-Term Restorative Care (STRC)') {
    group = labels?.restorative_care_label_name
    careType = 'Short-term restorative care'
  } else if (service.care_type === 'Home Care') {
    group = labels?.home_care_label_name
    careType = 'Home care'
  } else if (service.care_type === 'Residential' || Number(service.residential_places) > 0) {
    group = labels?.residential_label_name
    careType = 'Residential care'
  }

  const hasEstimate = Boolean(group && !['Does Not Provide This Service', 'Unknown'].includes(group))
  return {
    availability_group: hasEstimate ? group : 'Unknown',
    availability_care_type: hasEstimate ? careType : null,
    availability_recorded_on: hasEstimate
      ? labels?.created_at?.match(/^(\d{4}-\d{2}-\d{2})(?:[ T]|$)/)?.[1] ?? null
      : null,
    data_source: hasEstimate ? `CareLinked ${careType.toLowerCase()} availability estimate` : 'CareLinked facility dataset',
  }
}
