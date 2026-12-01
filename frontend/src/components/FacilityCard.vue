<template>
  <article class="facility-card" :class="{ 'card-selected': isInCompare }">
    <div class="facility-image-wrap">
      <img
        :src="facility.image"
        :alt="facility.name"
        class="facility-image"
      />
      <button
        class="compare-toggle"
        :class="{ selected: isInCompare }"
        @click.stop="toggleCompare"
        :disabled="!isInCompare && compareStore.isFull"
        :title="isInCompare ? 'Remove from compare' : compareStore.isFull ? 'Compare list full (max 3)' : 'Add to compare'"
      >
        <span class="compare-circle">
          <svg v-if="isInCompare" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </span>
        Compare
      </button>
      <div v-if="matchLabel" class="match-badge" :class="matchClass">
        <span aria-hidden="true">✦</span>
        {{ matchLabel }}
      </div>
    </div>

    <div class="facility-body">
      <div class="facility-top-row">
        <div class="facility-main-info">
          <h3>{{ facility.name }}</h3>
          <p class="facility-address">
            <svg class="location-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 21s7-6.1 7-12A7 7 0 0 0 5 9c0 5.9 7 12 7 12Z" />
              <circle cx="12" cy="9" r="2.5" />
            </svg>
            <span>{{ displayAddress }}</span>
          </p>

          <div class="tag-row">
            <span v-if="facility.careType" class="tag-chip" :class="careTypeClass">
              {{ facility.careType }}
            </span>
          </div>
        </div>

      </div>

      <div class="metrics-row">
        <div class="metric-block availability">
          <div class="metric-value" :class="availabilityClass">
            {{ availabilityLevel || 'N/A' }}
          </div>
          <div class="metric-caption">AVAILABILITY</div>
        </div>

        <div class="metric-block">
          <div class="metric-value beds-value">{{ facility.totalBeds ?? 0 }}</div>
          <div class="metric-caption">TOTAL BEDS</div>
        </div>
      </div>

      <div class="facility-footer">
        <p v-if="facility.distance !== null && facility.distance !== undefined" class="distance-line">
          <svg class="location-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 21s7-6.1 7-12A7 7 0 0 0 5 9c0 5.9 7 12 7 12Z" />
            <circle cx="12" cy="9" r="2.5" />
          </svg>
          <span>{{ facility.distance }} km away</span>
        </p>

        <div class="facility-actions">
          <SaveFacilityButton v-if="myListEnabled" :key="facility.id" :facility="facility" />
          <button class="details-btn" type="button" @click.stop="goToDetail">
            View details
          </button>
        </div>
      </div>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useCompareStore } from '../stores/compareStore'
import SaveFacilityButton from './SaveFacilityButton.vue'
import { myListEnabled } from '../constants/myListFeatures'

const props = defineProps({
  facility: {
    type: Object,
    required: true
  }
})

const router = useRouter()
const route = useRoute()
const compareStore = useCompareStore()

const isInCompare = computed(() => compareStore.has(props.facility.id))

const emit = defineEmits(['compare-added'])

function toggleCompare() {
  if (isInCompare.value) {
    compareStore.remove(props.facility.id)
  } else {
    compareStore.add(props.facility.id, props.facility.name)
    emit('compare-added', props.facility.name)
  }
}

const goToDetail = () => {
  router.push({
    path: `/facility/${props.facility.id}`,
    query: route.query
  })
}

const availabilityLevel = computed(() => {
  return props.facility.bedAvailability || 'Unknown'
})

const matchLabel = computed(() => {
  if (!props.facility.matchCategory) return ''
  if (props.facility.matchScore == null) return props.facility.matchCategory
  return `${props.facility.matchCategory} - ${formatMatchScore(props.facility.matchScore)}%`
})

function formatMatchScore(score) {
  const numericScore = Number(score)
  if (!Number.isFinite(numericScore)) return 'N/A'
  if (numericScore >= 100) return '100'
  return String(Math.floor(numericScore))
}

const matchClass = computed(() => {
  const category = props.facility.matchCategory || ''
  if (category === 'Strong Match') return 'match-strong'
  if (category === 'Moderate Match') return 'match-moderate'
  if (category === 'Lower Match') return 'match-lower'
  return 'match-unknown'
})

const displayAddress = computed(() => {
  const locationParts = [props.facility.suburb, props.facility.postcode].filter(Boolean)
  const locationText = locationParts.join(' ')

  if (!props.facility.address) {
    return locationText || 'Location unavailable'
  }

  if (!locationText || props.facility.address.includes(locationText)) {
    return props.facility.address
  }

  return `${props.facility.address}, ${locationText}`
})

const careTypeClass = computed(() => {
  const type = (props.facility.careType || '').toLowerCase()

  if (type.includes('residential')) return 'tag-residential'
  if (type.includes('home care') || type.includes('hcp')) return 'tag-home-care'
  if (type.includes('transition')) return 'tag-transition'
  if (type.includes('restorative') || type.includes('strc')) return 'tag-restorative'
  if (type.includes('multi-purpose')) return 'tag-multi-purpose'
  if (type.includes('aboriginal') || type.includes('torres strait')) return 'tag-indigenous'

  return 'tag-default'
})

const availabilityClass = computed(() => {
  const v = availabilityLevel.value
  if (v === 'Likely Available') return 'availability-likely'
  if (v === 'Potentially Available') return 'availability-potential'
  if (v === 'Constrained by Market' || v === 'Constrained by Size') return 'availability-constrained'
  if (v === 'Highly Constrained') return 'availability-highly-constrained'
  if (v === 'Does Not Provide This Service') return 'availability-none'
  return 'availability-default'
})
</script>

<style scoped>
.facility-card {
  background: #ffffff;
  border: 1px solid #ddd8cf;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(31, 45, 42, 0.08);
  font-family: var(--font-sans);
  height: 100%;
  display: flex;
  flex-direction: column;
}

.facility-image-wrap {
  position: relative;
  height: 190px;
  overflow: hidden;
}

.compare-toggle {
  position: absolute;
  top: 10px;
  left: 10px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px 5px 6px;
  border-radius: 999px;
  border: none;
  background: rgba(255, 255, 255, 0.92);
  color: #24332f;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  backdrop-filter: blur(6px);
  box-shadow: 0 1px 4px rgba(0,0,0,0.18);
  transition: all 0.2s ease;
  z-index: 2;
}

.compare-circle {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid #9bb5aa;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all 0.2s ease;
}

.compare-toggle:hover:not(:disabled) .compare-circle {
  border-color: #3d6b59;
}

.compare-toggle:hover:not(:disabled):not(.selected) {
  background: rgba(255, 255, 255, 1);
}

.compare-toggle.selected {
  background: #3d6b59;
  color: #fff;
  box-shadow: 0 2px 8px rgba(61, 107, 89, 0.4);
}

.compare-toggle.selected .compare-circle {
  border-color: rgba(255,255,255,0.6);
  background: rgba(255,255,255,0.2);
}

.compare-toggle:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.facility-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.facility-body {
  padding: 18px 26px 0;
  flex: 1;
  display: flex;
  flex-direction: column;
}

.facility-top-row {
  display: flex;
  flex: 1;
  padding-bottom: 24px;
  box-sizing: border-box;
}

.facility-main-info {
  flex: 1;
  min-width: 0;
  text-align: left;
  display: flex;
  flex-direction: column;
}

.match-badge {
  position: absolute;
  top: 10px;
  right: 10px;
  border-radius: 999px;
  padding: 9px 16px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: #fff;
  font-size: 15px;
  font-weight: 800;
  line-height: 1.2;
  box-shadow: 0 4px 14px rgba(31, 45, 42, 0.24);
  z-index: 2;
  backdrop-filter: blur(5px);
}

.match-badge span {
  font-size: 18px;
  line-height: 1;
}

.match-strong {
  background: #1f9b54;
}

.match-moderate {
  background: #d37b22;
}

.match-lower {
  background: #b94a36;
}

.match-unknown {
  background: #65736e;
}

.facility-top-row h3 {
  margin: 0;
  font-size: 20px;
  line-height: 1.25;
  font-weight: 800;
  color: #24332f;
  font-family: var(--font-display);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.facility-address {
  margin: 8px 0 0;
  color: #5f736b;
  font-size: 14px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  display: flex;
  align-items: flex-start;
  gap: 7px;
}

.location-icon {
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
  margin-top: 2px;
  color: #6f9181;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.tag-row {
  display: flex;
  gap: 10px;
  margin-top: auto;
  margin-bottom: 0;
  flex-wrap: wrap;
}

.tag-chip {
  background: #eef5ef;
  color: #4f6f60;
  border-radius: 999px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.1;
  white-space: nowrap;
}

.tag-residential {
  background: #e4efe8;
  color: #376c57;
}

.tag-home-care {
  background: #e7eff5;
  color: #416987;
}

.tag-transition {
  background: #f0ebf9;
  color: #6752a1;
}

.tag-restorative {
  background: #f7eadf;
  color: #9a6228;
}

.tag-multi-purpose {
  background: #ecefe7;
  color: #617053;
}

.tag-indigenous {
  background: #f3e8dc;
  color: #8a5931;
}

.tag-default {
  background: #eef5ef;
  color: #4f6f60;
}

.metrics-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  margin-top: auto;
  padding: 0;
  border-top: 1px solid #ece7dd;
  border-bottom: 1px solid #ece7dd;
}

.metric-block {
  min-height: 62px;
  padding: 12px 8px 3px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  box-sizing: border-box;
}

.metric-block.availability {
  padding-top: 12px;
}

.metric-block + .metric-block {
  border-left: 1px solid #ece7dd;
}

.metric-value {
  font-size: 18px;
  line-height: 1.1;
  font-weight: 700;
  font-family: var(--font-display);
  display: flex;
  align-items: center;
  justify-content: center;
}

.metric-block.availability .metric-value {
  max-width: 100%;
  font-size: 16px;
  white-space: nowrap;
}

.beds-value {
  color: #24332f;
}

.metric-caption {
  margin-top: 2px;
  font-size: 9px;
  color: #4f655d;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  font-weight: 600;
}

.availability-likely {
  color: #4f7a62;
}

.availability-potential {
color: #c9a200;
}

.availability-constrained {
  color: #d9822b;
}

.availability-highly-constrained {
  color: #c53b2c;
}

.availability-none {
  color: #9e9e9e;
}

.metric-block.availability .availability-none {
  font-size: 12px;
}

.availability-default {
  color: #4f6a63;
}

.facility-footer {
  display: grid;
  gap: 8px;
  padding: 12px 0 14px;
}

.facility-actions {
  --facility-action-height: 46px;
  --save-facility-min-height: var(--facility-action-height);
  --save-facility-padding: 0 .7rem;
  --save-facility-line-height: 1.2;
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.facility-actions > * {
  min-width: 0;
}

.distance-line {
  margin: 0;
  color: #4d645c;
  font-size: 16px;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-wrap: anywhere;
}

.details-btn {
  margin-left: auto;
  min-height: var(--facility-action-height);
  border: none;
  background: #557067;
  color: white;
  border-radius: 999px;
  padding: 0 clamp(14px, 3vw, 28px);
  font-weight: 600;
  font-size: 15px;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.btn-arrow {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.details-btn:hover {
  background: #486158;
}

.details-arrow {
  font-size: 20px;
  line-height: 1;
  transform: translateY(-1px);
}

@media (max-width: 768px) {
  .facility-image-wrap {
    height: 180px;
  }

  .match-badge {
    top: 10px;
    right: 10px;
    max-width: calc(100% - 20px);
    padding: 8px 12px;
    font-size: 13px;
  }

  .facility-body {
    padding: 18px 18px 0;
  }

  .facility-top-row {
    min-height: auto;
    padding-bottom: 18px;
  }

}

.card-selected {
  border-color: #3d6b59;
  box-shadow: 0 0 0 2px #3d6b59, 0 0 18px rgba(61, 107, 89, 0.35);
  transition: box-shadow 0.3s ease, border-color 0.3s ease;
}

.facility-card {
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.facility-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 8px 24px rgba(31, 45, 42, 0.15);
}

.facility-card.card-selected:hover {
  box-shadow: 0 0 0 2px #3d6b59, 0 8px 24px rgba(61, 107, 89, 0.4);
}
</style>
