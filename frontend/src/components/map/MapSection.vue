<template>
  <div class="map-section">

    <div v-if="availableOverlays.length" class="overlay-bar" aria-label="Map overlay selector">
      <div class="overlay-bar-left">
        <span class="overlay-label">Overlay</span>
        <button
          v-if="availableOverlays.includes('environmental')"
          class="overlay-btn"
          :class="{ active: activeOverlay === 'environmental' }"
          :disabled="overlayLoading"
          @click="toggleOverlay('environmental')"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M13.5 2.5S8 1.5 5 4.5C2 7.5 3 13.5 3 13.5S9 12 12 9C15 6 13.5 2.5 13.5 2.5Z"/>
            <path d="M3 13.5L7.5 9" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" fill="none"/>
          </svg>
          Bushfire Risk
        </button>
        <button
          v-if="availableOverlays.includes('demand')"
          class="overlay-btn"
          :class="{ active: activeOverlay === 'demand' }"
          :disabled="overlayLoading"
          @click="toggleOverlay('demand')"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <rect x="0.5" y="6" width="4" height="9.5" rx="0.5"/>
            <rect x="6" y="3" width="4" height="12.5" rx="0.5"/>
            <rect x="11.5" y="0.5" width="4" height="15" rx="0.5"/>
          </svg>
          Demand
        </button>
        <button
          v-if="availableOverlays.includes('crime')"
          class="overlay-btn"
          :class="{ active: activeOverlay === 'crime' }"
          :disabled="overlayLoading"
          @click="toggleOverlay('crime')"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
            <path d="M8 2L1.5 14H14.5L8 2Z"/>
            <line x1="8" y1="6.5" x2="8" y2="10"/>
            <circle cx="8" cy="12.2" r="0.7" fill="currentColor" stroke="none"/>
          </svg>
          Crime
        </button>
        <button
          v-if="availableOverlays.includes('heatrisk')"
          class="overlay-btn"
          :class="{ active: activeOverlay === 'heatrisk' }"
          :disabled="overlayLoading"
          @click="toggleOverlay('heatrisk')"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>
            <path d="M8 4 Q10 6 8 8 Q6 10 8 12" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" fill="none"/>
          </svg>
          Heat Risk
        </button>
      </div>
      <span v-if="availableOverlays.length > 1" class="overlay-hint">Only one overlay at a time</span>
    </div>

    <div v-if="loading" class="map-state">Loading map...</div>
    <div v-else-if="error" class="map-state error">{{ error }}</div>
    <p v-if="distanceNotice" class="overlay-notice" role="status">{{ distanceNotice }}</p>
    <p v-if="overlayNotice" class="overlay-notice" role="status">{{ overlayNotice }}</p>
    <div v-show="!loading && !error" class="map-wrapper">
      <div
        v-if="!loading && !error && visibleCount === 0 && hasSearched"
        class="map-no-results"
      >
        No matching facilities in this map view.
      </div>
      <div ref="mapEl" class="map-container"></div>

      <div
        v-if="activeOverlay === 'crime' && crimeYears.length"
        class="crime-year-control"
        @click.stop
        @mousedown.stop
        @dblclick.stop
        @wheel.stop
      >
        <label class="crime-year-label" for="crime-year-select">Year</label>
        <select
          id="crime-year-select"
          v-model.number="selectedCrimeYear"
          class="crime-year-select"
          :disabled="crimeYears.length === 0"
        >
          <option v-for="year in crimeYears" :key="year" :value="year">
            {{ year }}
          </option>
        </select>
      </div>

      <MapLegends :active-overlay="activeOverlay" :overlay-notice="overlayNotice" />
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import L from 'leaflet'
import { getMapFacilities } from '../../services/facilitiesApi'
import { mapFacilityMarker } from '../../utils/facilityMappers'
import { createFacilityIcon, offsetDuplicateCoordinates } from './facilityMarkers'
import { escapeHtml } from './escapeHtml'
import { useMapOverlays } from './useMapOverlays'
import MapLegends from './MapLegends.vue'

const props = defineProps({
  selectedRemoteness: { type: String, default: '' },
  minBeds: { type: Number, default: null },
  maxBeds: { type: Number, default: null },
  searchQuery: {
    type: String,
    default: ''
  },
  selectedCareTypes: {
    type: Array,
    default: () => []
  },
  distance: {
    type: Number,
    default: 10
  },
  userLat: {
    type: Number,
    default: null
  },
  userLng: {
    type: Number,
    default: null
  },
  focusLat: {
    type: Number,
    default: null
  },
  focusLng: {
    type: Number,
    default: null
  },
  isActive: {
    type: Boolean,
    default: true
  },
  distanceFilterEnabled: {
    type: Boolean,
    default: false
  },
  searchType: {
    type: String,
    default: ''
  }
})

const mapEl = ref(null)
const loading = ref(false)
const error = ref('')
const distanceNotice = ref('')
const availableOverlays = ref([])
const hasSearched = ref(false)
const visibleCount = ref(0)

let map = null
let markersLayer = null
let userMarker = null
let preCreatedMarkers = []
let markerRequest = null
const visibleSet = new Set()
const { activeOverlay, overlayLoading, overlayNotice, selectedCrimeYear, crimeYears, toggleOverlay, resetOverlay } = useMapOverlays(() => map)

const defaultCenter = [-37.8136, 144.9631]
const defaultZoom = 12
const emit = defineEmits(['update:count'])

const careTypeMap = {
  'Residential Aged Care': 'Residential',
  'Residential Care': 'Residential',
  'Residential': 'Residential',
  'Home Care Package (HCP)': 'Home Care',
  'Home Care': 'Home Care',
  'Transition Care': 'Transition Care',
  'Short-Term Restorative Care (STRC)': 'Short-Term Restorative Care (STRC)',
  'Multi-Purpose Service': 'Multi-Purpose Service',
  'National Aboriginal and Torres Strait Islander Aged Care Program':
    'National Aboriginal and Torres Strait Islander Aged Care Program',
  'Indigenous Care': 'National Aboriginal and Torres Strait Islander Aged Care Program'
}

function buildParams() {
  const params = {}
  const q = props.searchQuery.trim()

  if (q) {
    const type = (props.searchType || '').toLowerCase()
    if (type === 'suburb') {
      params.suburb = q
    } else if (type === 'region') {
      params.region = q
    } else if (type === 'postcode' || /^\d+$/.test(q)) {
      params.postcode = q
    } else {
      params.keyword = q
    }
  }

  if (props.selectedCareTypes.length > 0) {
    const mappedTypes = props.selectedCareTypes
      .map(t => careTypeMap[t])
      .filter(Boolean)
    if (mappedTypes.length > 0) {
      params.care_type = mappedTypes
    }
  }

  if (props.selectedRemoteness) params.abs_remoteness = props.selectedRemoteness
  if (props.minBeds > 0) params.min_beds = props.minBeds
  if (props.maxBeds > 0) params.max_beds = props.maxBeds

  if (q && props.distanceFilterEnabled && props.distance != null) {
    params.max_distance_km = props.distance
  }

  return params
}

function initMap() {
  if (map || !mapEl.value) return

  map = L.map(mapEl.value, { zoomControl: false }).setView(defaultCenter, defaultZoom)
  L.control.zoom({ position: 'topright' }).addTo(map)

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map)

  markersLayer = L.layerGroup().addTo(map)

  const hrPane = map.createPane('heatRiskPane')
  hrPane.style.zIndex = 650
  map.getPane('tooltipPane').style.zIndex = 700
  map.getPane('popupPane').style.zIndex = 750

  let _filterTimer = null
  map.on('moveend zoomend', () => {
    clearTimeout(_filterTimer)
    _filterTimer = setTimeout(filterByViewport, 150)
  })

  renderUserMarker()
}

function invalidateMapSize() {
  nextTick(() => {
    setTimeout(() => {
      if (map) {
        map.invalidateSize()
      }
    }, 150)
  })
}

function hasFocusCoordinates() {
  return Number.isFinite(props.focusLat) && Number.isFinite(props.focusLng)
}

function focusMapOnSelectedFacility() {
  if (!map || !hasFocusCoordinates()) return
  map.setView([props.focusLat, props.focusLng], 15)
}

function clearMarkers() {
  if (markersLayer) {
    markersLayer.clearLayers()
  }

  if (map && userMarker) {
    map.removeLayer(userMarker)
    userMarker = null
  }
}

function renderUserMarker() {
  if (!map) return

  if (userMarker) {
    map.removeLayer(userMarker)
    userMarker = null
  }

  if (props.userLat != null && props.userLng != null) {
    userMarker = L.circleMarker([props.userLat, props.userLng], {
      radius: 8,
      weight: 2,
      color: '#2f5d50',
      fillColor: '#2f5d50',
      fillOpacity: 0.9
    }).addTo(map)

    userMarker.bindPopup('Your location')
  }
}

function buildLeafletMarkers(facilities) {
  visibleSet.forEach(m => markersLayer.removeLayer(m))
  visibleSet.clear()

  const withCoords = facilities.filter(
    item => item.latitude != null && item.longitude != null
  )
  const offsetted = offsetDuplicateCoordinates(withCoords)

  preCreatedMarkers = offsetted.map(item => {
    const icon = createFacilityIcon(item.availability)
    const leafletMarker = L.marker([item.latitude, item.longitude], { icon })
    leafletMarker.bindPopup(`
      <div class="facility-popup">
        <div class="popup-title">${escapeHtml(item.name) || 'Unnamed facility'}</div>
        <div class="popup-line">${escapeHtml(item.suburb)} ${escapeHtml(item.postcode)}</div>
        <div class="popup-line">${escapeHtml(item.careType)}</div>
        <div class="popup-line">${escapeHtml(item.capacity.label)}: ${item.capacity.value ?? 'N/A'}</div>
        <div class="popup-line">
          ${item.availability && item.availability !== 'Unknown' ? `Availability estimate${item.availabilityCareType ? ' (' + escapeHtml(item.availabilityCareType) + ')' : ''}: ${escapeHtml(item.availability)}` : 'Availability: Unknown'}
        </div>
        ${item.availabilityRecordedOn ? `<div class="popup-line">Recorded ${escapeHtml(item.availabilityRecordedOn)}</div>` : ''}
        <div class="popup-line">Confirm current vacancies with the provider.</div>
        <div class="popup-actions">
          <a class="popup-detail-btn" href="/facility/${encodeURIComponent(item.id)}">SHOW DETAIL</a>
        </div>
      </div>
    `)
    return { leafletMarker, lat: item.latitude, lng: item.longitude }
  })
}

function filterByViewport() {
  if (!map || !markersLayer) return

  const bounds = map.getBounds()

  preCreatedMarkers.forEach(({ leafletMarker, lat, lng }) => {
    const inView = bounds.contains([lat, lng])
    const shown = visibleSet.has(leafletMarker)
    if (inView && !shown) {
      markersLayer.addLayer(leafletMarker)
      visibleSet.add(leafletMarker)
    } else if (!inView && shown) {
      markersLayer.removeLayer(leafletMarker)
      visibleSet.delete(leafletMarker)
    }
  })

  visibleCount.value = visibleSet.size
  emit('update:count', visibleSet.size)
  renderUserMarker()
  invalidateMapSize()
}

async function fetchMarkers() {
  if (!map) return
  markerRequest?.abort()
  const controller = new AbortController()
  markerRequest = controller
  loading.value = true
  error.value = ''
  distanceNotice.value = props.distanceFilterEnabled && !props.searchQuery.trim()
    ? 'Choose a suburb or postcode to apply the distance filter.'
    : ''

  try {
    const params = buildParams()
    const hasLocationQuery = Boolean(params.keyword || params.postcode || params.suburb || params.region)
    const data = await getMapFacilities(params, { signal: controller.signal })
    if (controller.signal.aborted || !map) return
    availableOverlays.value = data.available_overlays ?? []
    if (data.distance_warning) distanceNotice.value = data.distance_warning
    const facilities = (data.results || []).map(mapFacilityMarker)
    const positions = facilities.filter(item => item.latitude != null && item.longitude != null)
      .map(item => [item.latitude, item.longitude])
    hasSearched.value = Object.keys(params).length > 0
    buildLeafletMarkers(facilities)

    if (hasFocusCoordinates()) {
      focusMapOnSelectedFacility()
    } else if ((hasLocationQuery || params.max_distance_km) && positions.length) {
      if ((params.keyword && !data.distance_applied) || positions.length === 1) {
        map.setView(positions[0], 15, { animate: false })
      } else {
        map.fitBounds(L.latLngBounds(positions).pad(0.2), { animate: false, maxZoom: 15 })
      }
    }

    await nextTick()
    filterByViewport()
  } catch (err) {
    if (controller.signal.aborted) return
    console.error('Failed to load map facilities:', err)
    error.value = 'Failed to load map facilities.'
    preCreatedMarkers = []
    visibleSet.clear()
    visibleCount.value = 0
    emit('update:count', 0)
    clearMarkers()
  } finally {
    if (!controller.signal.aborted) {
      loading.value = false
      invalidateMapSize()
    }
  }
}

onMounted(async () => {
  await nextTick()
  initMap()
  invalidateMapSize()
  await fetchMarkers()
})

watch(
  () => [props.searchQuery, props.searchType, props.selectedCareTypes, props.selectedRemoteness,
    props.minBeds, props.maxBeds, props.distance, props.distanceFilterEnabled],
  async () => {
    await fetchMarkers()
  },
  { deep: true }
)

watch(
  () => [props.focusLat, props.focusLng],
  () => {
    if (map && hasFocusCoordinates()) {
      map.setView([props.focusLat, props.focusLng], 15)
    }
  }
)

watch(
  () => [props.userLat, props.userLng],
  () => {
    if (props.distanceFilterEnabled) fetchMarkers()
    else renderUserMarker()
  }
)

watch(
  () => props.isActive,
  (isActive) => {
    if (isActive) {
      invalidateMapSize()
      filterByViewport()
    }
  }
)

onBeforeUnmount(() => {
  markerRequest?.abort()
  if (map) {
    resetOverlay()
    map.remove()
    map = null
  }
  markersLayer = null
  userMarker = null
})
</script>

<style scoped src="./map-section.css"></style>

<style src="./leaflet-popup.css"></style>
