<template>
  <div class="compare-content-frame">
    <!-- Page header -->
    <div class="compare-header">
      <div class="compare-header-left">
        <h1 class="compare-title">Compare facilities</h1>
        <p class="compare-subtitle">Side-by-side view of quality, staffing, compliance and more.</p>
        <p class="compare-subtitle">Confirm current vacancies directly with each provider.</p>
      </div>
      <div class="compare-header-actions">
        <button class="action-btn-outline" @click="$emit('go-back')">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          {{ backLabel }}
        </button>
        <button class="action-btn-outline" @click="$emit('clear-all')">Clear all</button>
      </div>
    </div>

    <div v-if="!isFull" class="add-third-row">
      <button class="add-third-btn" @click="showAddPanel = !showAddPanel">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
        Add a 3rd facility
      </button>
    </div>

    <!-- Add the optional third facility without leaving compare mode -->
    <div v-if="showAddPanel && !isFull" class="table-add-panel">
      <div class="table-add-copy">
        <span class="table-add-kicker">Facility {{ nextFacilityNumber }}</span>
        <strong>Add another facility</strong>
      </div>
      <div class="table-add-search">
        <div class="slot-search-wrap">
          <svg class="slot-search-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
          <input
            v-model="slots[activeAddSlot].query"
            class="slot-search-input"
            aria-label="Search for another facility"
            :disabled="slots[activeAddSlot].adding"
            :placeholder="'Search facility ' + nextFacilityNumber + '…'"
            @input="$emit('slot-search', activeAddSlot)"
          />
          <div v-if="slots[activeAddSlot].loading" class="slot-spinner"></div>
        </div>

        <div v-if="slots[activeAddSlot].results.length > 0" class="slot-dropdown table-add-dropdown">
          <div
            v-for="r in slots[activeAddSlot].results"
            :key="r.id"
            class="slot-dropdown-item"
            @click="$emit('add-from-add-panel', r)"
          >
            <div class="dropdown-icon">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="6" width="18" height="15" rx="2"/>
                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </div>
            <div class="dropdown-info">
              <div class="dropdown-name">{{ r.name }}</div>
              <div class="dropdown-meta">
                <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-6.1 7-12A7 7 0 0 0 5 9c0 5.9 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/></svg>
                {{ r.suburb }}, {{ r.state }}
              </div>
            </div>
            <button class="dropdown-add-btn" type="button" :aria-label="`Add ${r.name} to comparison`"
              @click.stop="$emit('add-from-add-panel', r)">+</button>
          </div>
        </div>
        <p v-if="slots[activeAddSlot].message" class="slot-no-results" role="status">{{ slots[activeAddSlot].message }}</p>
      </div>
    </div>

    <!-- Table -->
    <div class="compare-table-wrap">
      <table class="compare-table">
      <colgroup>
        <col class="col-label" />
        <col v-for="(f, i) in facilities" :key="i" :style="{ width: facilityColWidth }" />
      </colgroup>

      <thead>
        <tr class="facility-header-row">
          <th class="label-cell"><span class="facility-label-head">FACILITY</span></th>
          <th v-for="f in facilities" :key="f.id" class="facility-cell">
            <div class="facility-card-head">
              <button class="remove-btn" @click="$emit('remove-facility', f.id)" aria-label="Remove">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
              <FacilityPhoto :facility="f" class="facility-thumb" />
              <div class="facility-name">{{ f.name }}</div>
              <div class="facility-location">{{ f.suburb }}, {{ f.state }} {{ f.postcode }}</div>
            </div>
          </th>
        </tr>
      </thead>

      <tbody>
        <tr class="compare-section-row">
          <td :colspan="sectionColspan">
            <button class="compare-section-toggle" type="button" @click="toggleCompareSection('overview')">
              <span class="compare-section-icon" :class="{ open: isSectionOpen('overview') }"></span>
              <span>Overview</span>
            </button>
          </td>
        </tr>
        <tr v-if="!isSectionOpen('overview')" class="compare-summary-row">
          <td class="label-cell summary-label-cell">Summary</td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <div class="section-summary">{{ sectionSummary('overview', f) }}</div>
          </td>
        </tr>

        <!-- Care type -->
        <tr v-if="isSectionOpen('overview')" class="compare-row">
          <td class="label-cell">
            <span class="label-with-help">
              <span>Care type</span>
              <button class="info-dot" type="button" :aria-label="fieldInfo.careType">
                i
                <span class="info-tooltip" role="tooltip">{{ fieldInfo.careType }}</span>
              </button>
            </span>
          </td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <span class="value-text">{{ f.careType || 'N/A' }}</span>
          </td>
        </tr>

        <!-- Service capacity -->
        <tr v-if="isSectionOpen('overview')" class="compare-row">
          <td class="label-cell">
            <span class="label-with-help">
              <span>Total service capacity</span>
              <button class="info-dot" type="button" :aria-label="fieldInfo.capacity">
                i
                <span class="info-tooltip" role="tooltip">{{ fieldInfo.capacity }}</span>
              </button>
            </span>
          </td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <span class="value-text">{{ formatCapacity(f.capacity) }}</span>
          </td>
        </tr>

        <!-- Availability (inside Overview) -->
        <tr v-if="isSectionOpen('overview')" class="compare-row">
          <td class="label-cell">
            <span class="label-with-help">
              <span>Estimated availability</span>
              <button class="info-dot" type="button" :aria-label="fieldInfo.availability">
                i
                <span class="info-tooltip" role="tooltip">{{ fieldInfo.availability }}</span>
              </button>
            </span>
          </td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <span class="value-text" :class="availabilityClass(f.bedAvailability)">{{ f.bedAvailability || 'Unknown' }}</span>
            <div v-if="f.availabilityCareType">{{ f.availabilityCareType }}</div>
            <div v-if="f.availabilityRecordedOn">Recorded {{ f.availabilityRecordedOn }}</div>
          </td>
        </tr>

        <tr class="compare-section-row">
          <td :colspan="sectionColspan">
            <button class="compare-section-toggle" type="button" @click="toggleCompareSection('qualityRatings')">
              <span class="compare-section-icon" :class="{ open: isSectionOpen('qualityRatings') }"></span>
              <span>Quality Ratings</span>
            </button>
          </td>
        </tr>
        <tr v-if="!isSectionOpen('qualityRatings')" class="compare-summary-row">
          <td class="label-cell summary-label-cell">Summary</td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <div class="section-summary">
              {{ sectionSummary('qualityRatings', f) }}
              <span v-if="isHighest(f, 'overallStarRating')" class="summary-badge">Highest</span>
            </div>
          </td>
        </tr>

        <template v-if="isSectionOpen('qualityRatings')">
          <tr v-for="row in qualityRatingRows" :key="row.key" class="compare-row">
            <td class="label-cell">
              <span class="label-with-help">
                <span>{{ row.label }}</span>
                <button class="info-dot" type="button" :aria-label="fieldInfo[row.help]">
                  i
                  <span class="info-tooltip" role="tooltip">{{ fieldInfo[row.help] }}</span>
                </button>
              </span>
            </td>
            <td v-for="f in facilities" :key="f.id" class="data-cell">
              <div class="stars-row">
                <template v-if="f[row.key] != null">
                  <span v-for="i in starsFor(f[row.key]).full" :key="'f'+i" class="star filled">★</span>
                  <span v-for="i in starsFor(f[row.key]).empty" :key="'e'+i" class="star empty">★</span>
                  <span class="star-num">{{ f[row.key].toFixed(1) }}</span>
                  <span v-if="row.key === 'overallStarRating' && isHighest(f, row.key)" class="best-badge">
                    <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    Highest rated
                  </span>
                </template>
                <span v-else class="na-text">N/A</span>
              </div>
            </td>
          </tr>
        </template>

        <tr class="compare-section-row">
          <td :colspan="sectionColspan">
            <button class="compare-section-toggle" type="button" @click="toggleCompareSection('staffingCompliance')">
              <span class="compare-section-icon" :class="{ open: isSectionOpen('staffingCompliance') }"></span>
              <span>Staffing & Compliance</span>
            </button>
          </td>
        </tr>
        <tr v-if="!isSectionOpen('staffingCompliance')" class="compare-summary-row">
          <td class="label-cell summary-label-cell">Summary</td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <div class="section-summary">{{ sectionSummary('staffingCompliance', f) }}</div>
          </td>
        </tr>

        <!-- RN care minutes -->
        <tr v-if="isSectionOpen('staffingCompliance')" class="compare-row">
          <td class="label-cell">
            <span class="label-with-help">
              <span>RN care minutes <span class="label-sub">(actual / target)</span></span>
              <button class="info-dot" type="button" :aria-label="fieldInfo.rnCareMinutes">
                i
                <span class="info-tooltip" role="tooltip">{{ fieldInfo.rnCareMinutes }}</span>
              </button>
            </span>
          </td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <span v-if="f.sRnCareMinutesActual != null || f.sRnCareMinutesTarget != null" class="value-text">
              {{ formatCareMinutes(f.sRnCareMinutesActual) }} / {{ formatCareMinutes(f.sRnCareMinutesTarget) }} mins
            </span>
            <span v-else class="na-text">N/A</span>
            <span v-if="f.rnMinutesMet != null" class="met-badge" :class="f.rnMinutesMet ? 'badge-met' : 'badge-unmet'">
              <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline v-if="f.rnMinutesMet" points="20 6 9 17 4 12"/>
                <circle v-else cx="12" cy="12" r="10"/><line v-if="!f.rnMinutesMet" x1="12" y1="8" x2="12" y2="12"/><line v-if="!f.rnMinutesMet" x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              {{ f.rnMinutesMet ? 'Met' : 'Not met' }}
            </span>
          </td>
        </tr>

        <!-- Total care minutes -->
        <tr v-if="isSectionOpen('staffingCompliance')" class="compare-row">
          <td class="label-cell">
            <span class="label-with-help">
              <span>Total care minutes <span class="label-sub">(actual / target)</span></span>
              <button class="info-dot" type="button" :aria-label="fieldInfo.totalCareMinutes">
                i
                <span class="info-tooltip" role="tooltip">{{ fieldInfo.totalCareMinutes }}</span>
              </button>
            </span>
          </td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <span v-if="f.sTotalCareMinutesActual != null || f.sTotalCareMinutesTarget != null" class="value-text">
              {{ formatCareMinutes(f.sTotalCareMinutesActual) }} / {{ formatCareMinutes(f.sTotalCareMinutesTarget) }} mins
            </span>
            <span v-else class="na-text">N/A</span>
            <span v-if="f.totalMinutesMet != null" class="met-badge" :class="f.totalMinutesMet ? 'badge-met' : 'badge-unmet'">
              <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline v-if="f.totalMinutesMet" points="20 6 9 17 4 12"/>
                <circle v-else cx="12" cy="12" r="10"/><line v-if="!f.totalMinutesMet" x1="12" y1="8" x2="12" y2="12"/><line v-if="!f.totalMinutesMet" x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              {{ f.totalMinutesMet ? 'Met' : 'Not met' }}
            </span>
          </td>
        </tr>

        <tr class="compare-section-row">
          <td :colspan="sectionColspan">
            <button class="compare-section-toggle" type="button" @click="toggleCompareSection('residentExperience')">
              <span class="compare-section-icon" :class="{ open: isSectionOpen('residentExperience') }"></span>
              <span>Resident Experience</span>
            </button>
          </td>
        </tr>
        <tr v-if="!isSectionOpen('residentExperience')" class="compare-summary-row">
          <td class="label-cell summary-label-cell">Summary</td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <div class="section-summary">{{ sectionSummary('residentExperience', f) }}</div>
          </td>
        </tr>

        <!-- Resident scores -->
        <tr v-if="isSectionOpen('residentExperience')" v-for="rs in residentScoreRows" :key="rs.key" class="compare-row">
          <td class="label-cell">
            <span class="label-with-help">
              <span>{{ rs.label }}</span>
              <button class="info-dot" type="button" :aria-label="fieldInfo[rs.key]">
                i
                <span class="info-tooltip" role="tooltip">{{ fieldInfo[rs.key] }}</span>
              </button>
            </span>
          </td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <div
              v-if="f[rs.key] != null"
              class="stars-row"
              :aria-label="`${rs.label} rating ${Number(f[rs.key]).toFixed(1)} out of 5`"
            >
              <span v-for="i in starsFor(f[rs.key]).full" :key="'f'+i" class="star filled">★</span>
              <span v-for="i in starsFor(f[rs.key]).empty" :key="'e'+i" class="star empty">★</span>
              <span class="star-num">{{ Number(f[rs.key]).toFixed(1) }}</span>
            </div>
            <span v-else class="na-text">N/A</span>
          </td>
        </tr>

        <tr class="compare-section-row">
          <td :colspan="sectionColspan">
            <button class="compare-section-toggle" type="button" @click="toggleCompareSection('providerFunding')">
              <span class="compare-section-icon" :class="{ open: isSectionOpen('providerFunding') }"></span>
              <span>Provider & Funding</span>
            </button>
          </td>
        </tr>
        <tr v-if="!isSectionOpen('providerFunding')" class="compare-summary-row">
          <td class="label-cell summary-label-cell">Summary</td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <div class="section-summary">{{ sectionSummary('providerFunding', f) }}</div>
          </td>
        </tr>

        <!-- Government funding -->
        <tr v-if="isSectionOpen('providerFunding')" class="compare-row">
          <td class="label-cell">
            <span class="label-with-help">
              <span>Government funding</span>
              <button class="info-dot" type="button" :aria-label="fieldInfo.governmentFunding">
                i
                <span class="info-tooltip" role="tooltip">{{ fieldInfo.governmentFunding }}</span>
              </button>
            </span>
          </td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <span class="value-text">{{ formatFunding(f.governmentFunding) }}</span>
          </td>
        </tr>

        <!-- Provider -->
        <tr v-if="isSectionOpen('providerFunding')" class="compare-row">
          <td class="label-cell">
            <span class="label-with-help">
              <span>Provider</span>
              <button class="info-dot" type="button" :aria-label="fieldInfo.provider">
                i
                <span class="info-tooltip" role="tooltip">{{ fieldInfo.provider }}</span>
              </button>
            </span>
          </td>
          <td v-for="f in facilities" :key="f.id" class="data-cell">
            <span class="value-text">{{ f.provider || 'N/A' }}</span>
          </td>
        </tr>
      </tbody>

      <tfoot>
        <tr>
          <td class="label-cell"></td>
          <td v-for="f in facilities" :key="f.id" class="data-cell footer-cell">
            <button class="view-btn" type="button" @click="$emit('go-to-detail', f.id)">View full details</button>
            <SaveFacilityButton v-if="myListEnabled" :facility="f" class="compare-save" />
          </td>
        </tr>
      </tfoot>
      </table>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import FacilityPhoto from '../facility/FacilityPhoto.vue'
import SaveFacilityButton from '../my-list/SaveFacilityButton.vue'
import { myListEnabled } from '../../constants/myListFeatures'
import { fieldInfo, residentScoreRows, qualityRatingRows } from './comparisonFields'
import { availabilityClass, starsFor, formatCareMinutes, formatCapacity, sectionSummary, formatFunding } from './comparisonValues'

const props = defineProps({
  facilities: { type: Array, required: true },
  slots: { type: Array, required: true },
  isFull: { type: Boolean, required: true },
  backLabel: { type: String, default: 'Back to search' },
})
defineEmits(['remove-facility', 'go-back', 'clear-all', 'go-to-detail', 'add-from-add-panel', 'slot-search'])

const facilityColWidth = computed(() =>
  `calc((100% - 160px) / ${props.facilities.length || 1})`
)
const sectionColspan = computed(() => props.facilities.length + 1)
const activeAddSlot = computed(() => Math.min(props.facilities.length, props.slots.length - 1))
const nextFacilityNumber = computed(() => props.facilities.length + 1)

const showAddPanel = ref(false)

const collapsedSections = ref(new Set([
  'overview',
  'qualityRatings',
  'staffingCompliance',
  'residentExperience',
  'providerFunding'
]))

function isSectionOpen(key) {
  return !collapsedSections.value.has(key)
}

function toggleCompareSection(key) {
  const next = new Set(collapsedSections.value)
  next.has(key) ? next.delete(key) : next.add(key)
  collapsedSections.value = next
}

function isHighest(facility, key) {
  if (props.facilities.length < 3) return false
  if (facility[key] == null) return false
  const vals = props.facilities.map(f => f[key] ?? -Infinity)
  const max = Math.max(...vals)
  return facility[key] === max
}

</script>

<style scoped src="./compare-table.css"></style>
