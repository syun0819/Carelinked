import { residentScoreRows } from './comparisonFields.js'

export function availabilityClass(val) {
  if (val === 'Likely Available') return 'avail-likely'
  if (val === 'Potentially Available') return 'avail-potential'
  if (val === 'Constrained by Market' || val === 'Constrained by Size') return 'avail-constrained'
  if (val === 'Highly Constrained') return 'avail-highly-constrained'
  if (val === 'Does Not Provide This Service') return 'avail-none'
  return ''
}

export function starsFor(val) {
  const full = Math.max(0, Math.min(5, Math.round(val ?? 0)))
  return { full, empty: 5 - full }
}

export function formatCareMinutes(value) {
  return value == null ? 'N/A' : Math.round(value)
}

function formatRating(val) {
  if (val == null || Number.isNaN(Number(val))) return 'No rating'
  return `${Number(val).toFixed(1)} stars`
}

function residentAverage(facility) {
  const vals = residentScoreRows
    .map(row => facility[row.key])
    .filter(val => val != null && !Number.isNaN(Number(val)))
    .map(Number)
  if (!vals.length) return null
  return vals.reduce((sum, val) => sum + val, 0) / vals.length
}

export function formatCapacity({ value, label }) {
  return value == null ? `${label}: N/A` : `${value} ${label.toLowerCase()}`
}

export function sectionSummary(sectionKey, facility) {
  if (sectionKey === 'overview') {
    const availability = facility.bedAvailability && facility.bedAvailability !== 'Unknown'
      ? `Estimate: ${facility.bedAvailability}` : 'Availability unknown'
    return `${formatCapacity(facility.capacity)} · ${availability}`
  }

  if (sectionKey === 'qualityRatings') {
    return `Overall ${formatRating(facility.overallStarRating)}`
  }

  if (sectionKey === 'staffingCompliance') {
    const results = [
      { label: 'RN', met: facility.rnMinutesMet },
      { label: 'Total', met: facility.totalMinutesMet },
    ].filter(result => result.met != null)
    return results.map(({ label, met }) => `${label} ${met ? 'met' : 'not met'}`).join(' · ')
      || 'Care-minute target comparison unavailable'
  }

  if (sectionKey === 'residentExperience') {
    const average = residentAverage(facility)
    return average == null ? 'Resident feedback unavailable' : `Average ${formatRating(average)}`
  }

  if (sectionKey === 'providerFunding') {
    return formatFunding(facility.governmentFunding)
  }

  return 'Summary unavailable'
}

export function formatFunding(val) {
  if (val == null || val === '') return 'N/A'
  return new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 }).format(val)
}
