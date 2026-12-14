import L from 'leaflet'

function getMarkerColor(availability) {
  if (availability === 'Likely Available') return '#4f7a62'
  if (availability === 'Potentially Available') return '#f5c518'
  if (availability === 'Constrained by Market' || availability === 'Constrained by Size') return '#d9822b'
  if (availability === 'Highly Constrained') return '#d64545'
  return '#9e9e9e'
}

export function createFacilityIcon(availability) {
  const color = getMarkerColor(availability)
  return L.divIcon({
    className: 'custom-marker-wrapper',
    html: `
      <div class="custom-marker" style="background:${color}">
        <div class="custom-marker-inner"></div>
      </div>
    `,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
    popupAnchor: [0, -28]
  })
}

export function offsetDuplicateCoordinates(facilities) {
  const countMap = {}

  facilities.forEach(facility => {
    if (facility.latitude == null || facility.longitude == null) return
    const key = `${facility.latitude},${facility.longitude}`
    countMap[key] = (countMap[key] || 0) + 1
  })

  const indexMap = {}
  const result = facilities.map(facility => {
    if (facility.latitude == null || facility.longitude == null) {
      return facility
    }
    const key = `${facility.latitude},${facility.longitude}`

    if (countMap[key] === 1) return facility

    indexMap[key] = (indexMap[key] ?? -1) + 1
    const index = indexMap[key]
    const total = countMap[key]
    const offset = 0.0008
    const angle = (2 * Math.PI * index) / total

    return {
      ...facility,
      latitude: facility.latitude + offset * Math.cos(angle),
      longitude: facility.longitude + offset * Math.sin(angle)
    }
  })
  return result
}
