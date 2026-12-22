import assert from 'node:assert/strict'
import test from 'node:test'
import { mapFacilityCard, mapFacilityDetail, mapFacilityMarker } from '../src/utils/facilityMappers.js'
import { formatCapacity, sectionSummary } from '../src/components/compare/comparisonValues.js'

test('list, detail, map and compare display the capacity of the relevant service', () => {
  for (const map of [mapFacilityCard, mapFacilityDetail, mapFacilityMarker]) {
    const rehabilitation = map({ care_type: 'Short-Term Restorative Care (STRC)', residential_places: 0, restorative_care_places: 27 })
    assert.equal(formatCapacity(rehabilitation.capacity), '27 total restorative places')

    const residential = map({ care_type: 'Residential', residential_places: 80 })
    assert.equal(formatCapacity(residential.capacity), '80 total residential beds')

    const multipurpose = map({ care_type: 'Multi-Purpose Service', residential_places: 20 })
    assert.equal(formatCapacity(multipurpose.capacity), '20 total residential beds')
  }
  const detail = mapFacilityDetail({ care_type: 'Short-Term Restorative Care (STRC)', restorative_care_places: 27 })
  assert.equal(sectionSummary('overview', detail), '27 total restorative places · Availability unknown')
})

test('reported zero and unavailable capacity have distinct presentation', () => {
  const zero = mapFacilityCard({ care_type: 'Residential', residential_places: 0 })
  const missing = mapFacilityCard({ care_type: 'Residential' })
  const missingRestorative = mapFacilityMarker({ care_type: 'Short-Term Restorative Care (STRC)', residential_places: 12 })
  const unreportedService = mapFacilityDetail({ care_type: 'Transition Care', residential_places: 0 })
  assert.equal(formatCapacity(zero.capacity), '0 total residential beds')
  assert.equal(formatCapacity(missing.capacity), 'Total residential beds: N/A')
  assert.equal(formatCapacity(missingRestorative.capacity), 'Total restorative places: N/A')
  assert.equal(formatCapacity(unreportedService.capacity), 'Total service capacity: N/A')
})

test('the availability record date is kept separate from capacity', () => {
  for (const map of [mapFacilityCard, mapFacilityDetail, mapFacilityMarker]) {
    assert.equal(map({ availability_recorded_on: '2026-04-11' }).availabilityRecordedOn, '11 Apr 2026')
    assert.equal(map({ availability_recorded_on: '2026-02-30' }).availabilityRecordedOn, '')
    assert.equal(map({}).availabilityRecordedOn, '')
  }
})
