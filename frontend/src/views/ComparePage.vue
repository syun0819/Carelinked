<template>
  <div class="compare-page">
    <Header />
    <div class="compare-container page-animate">
      <div v-if="loading" class="state-box">
        <div class="loading-spinner"></div>
        <p>Loading facilities…</p>
      </div>
      <div v-if="!loading && failedFacilities.length" class="state-box state-warning">
        <p role="status">Some selected facilities could not be loaded.</p>
        <ul>
          <li v-for="item in failedFacilities" :key="item.id">
            {{ item.name }}
            <button class="state-back" type="button" :aria-label="`Remove ${item.name} from comparison`"
              @click="removeFacility(item.id)">Remove</button>
          </li>
        </ul>
        <button class="state-back" type="button" @click="loadSelectedFacilities">Retry unavailable facilities</button>
      </div>
      <ComparePicker
        v-if="!loading && (!comparisonStarted || facilities.length < 2)"
        :slots="slots"
        :facilities="facilities"
        @slot-search="onSlotSearch"
        @add-from-slot="addFromSlot"
        @remove-facility="removeFacility"
        @go-back="goBack"
        @clear-selection="clearSelection"
      />
      <CompareTable
        v-else-if="!loading"
        :facilities="facilities"
        :slots="slots"
        :is-full="compareStore.isFull"
        :back-label="fromMyList ? 'Back to My List' : 'Back to search'"
        @remove-facility="removeFacility"
        @go-back="goBack"
        @clear-all="clearAll"
        @go-to-detail="goToDetail"
        @add-from-add-panel="addFromAddPanel"
        @slot-search="onSlotSearch"
      />
    </div>
    <FooterSection />
  </div>
</template>

<script setup>
import { ref, reactive, computed, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Header from '../components/layout/Header.vue'
import FooterSection from '../components/layout/FooterSection.vue'
import ComparePicker from '../components/compare/ComparePicker.vue'
import CompareTable from '../components/compare/CompareTable.vue'
import { useCompareStore } from '../stores/compareStore'
import { myListEnabled } from '../constants/myListFeatures'
import { getCompareAutocomplete, getFacilityDetail } from '../services/facilitiesApi'
import { mapFacilityDetail } from '../utils/facilityMappers'

const router = useRouter()
const route = useRoute()
const compareStore = useCompareStore()
const fromMyList = computed(() => myListEnabled && route.query.from === 'my-list')

const shouldShowResults = computed(() =>
  route.query.mode === 'results' &&
  compareStore.count >= compareStore.initialSelectionLimit
)
const facilities = ref([])
const loading = ref(shouldShowResults.value && compareStore.items.length > 0)
const failedFacilities = ref([])
const comparisonStarted = ref(shouldShowResults.value)
const pendingAdds = new Map()
let detailLoad

// Per-slot search state
const slots = reactive(Array.from({ length: compareStore.maxItems }, () => ({
  query: '', results: [], loading: false, adding: false, message: '',
})))
const slotTimers = []
const slotRequests = []

function cancelSlotSearch(idx) {
  clearTimeout(slotTimers[idx])
  slotRequests[idx]?.abort()
}

function onSlotSearch(idx) {
  cancelSlotSearch(idx)
  const slot = slots[idx]
  const q = slot.query.trim()
  slot.results = []
  slot.loading = q.length >= 2
  slot.message = q.length === 1 ? 'Enter at least 2 characters.' : ''
  if (!slot.loading) return

  const request = new AbortController()
  slotRequests[idx] = request
  slotTimers[idx] = setTimeout(async () => {
    try {
      const data = await getCompareAutocomplete(q, { signal: request.signal })
      if (request.signal.aborted) return
      slot.results = (data.facilities || [])
        .filter(r => !compareStore.has(r.id))
        .map(r => ({
          id: r.id,
          name: r.name,
          suburb: r.suburb || '',
          state: r.state || '',
          postcode: r.postcode || '',
        }))
      if (!slot.results.length) slot.message = 'No matching facilities found.'
    } catch {
      if (!request.signal.aborted) slot.message = 'Search unavailable. Try again.'
    } finally {
      if (!request.signal.aborted) slot.loading = false
    }
  }, 250)
}

async function addFromSlot(idx, r) {
  const slot = slots[idx]
  if (slot.adding || pendingAdds.has(r.id) || compareStore.has(r.id)
    || compareStore.count + pendingAdds.size >= compareStore.maxItems) return

  cancelSlotSearch(idx)
  const request = new AbortController()
  pendingAdds.set(r.id, request)
  slot.adding = true
  slot.loading = true
  slot.results = []
  slot.message = ''
  try {
    const detail = await getFacilityDetail(r.id, { signal: request.signal }).then(mapFacilityDetail)
    if (request.signal.aborted || compareStore.has(r.id) || compareStore.isFull) return
    compareStore.add(r.id, r.name)
    facilities.value = [...facilities.value, detail]
    slot.query = ''
    if (facilities.value.length >= compareStore.initialSelectionLimit) {
      comparisonStarted.value = true
      router.replace({ path: '/compare', query: { ...route.query, mode: 'results' } })
    }
  } catch {
    if (!request.signal.aborted) {
      slot.results = [r]
      slot.message = 'Could not load this facility. Select it again to retry.'
    }
  } finally {
    if (pendingAdds.get(r.id) === request) {
      pendingAdds.delete(r.id)
      slot.adding = false
      slot.loading = false
    }
  }
}

async function addFromAddPanel(r) {
  const activeAddSlot = Math.min(facilities.value.length, slots.length - 1)
  await addFromSlot(activeAddSlot, r)
}

onUnmounted(() => {
  slots.forEach((_, idx) => cancelSlotSearch(idx))
  cancelDetailRequests()
})

function cancelDetailRequests() {
  detailLoad?.abort()
  pendingAdds.forEach(request => request.abort())
  pendingAdds.clear()
}

async function loadSelectedFacilities() {
  detailLoad?.abort()
  const selections = [...compareStore.items]
  const cached = new Map(facilities.value.map(item => [item.id, item]))
  comparisonStarted.value = shouldShowResults.value
  if (selections.every(({ id }) => cached.has(id))) {
    facilities.value = selections.map(({ id }) => cached.get(id))
    failedFacilities.value = []
    loading.value = false
    return
  }
  const request = new AbortController()
  detailLoad = request
  loading.value = true
  const results = await Promise.allSettled(selections.map(({ id }) =>
    cached.get(id) ?? getFacilityDetail(id, { signal: request.signal }).then(mapFacilityDetail)
  ))
  if (request.signal.aborted) return
  facilities.value = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
  failedFacilities.value = selections.filter((_, idx) => results[idx].status === 'rejected')
  loading.value = false
}

watch(() => route.query.mode, loadSelectedFacilities, { immediate: true })

function removeFacility(id) {
  compareStore.remove(id)
  facilities.value = facilities.value.filter(f => f.id !== id)
  failedFacilities.value = failedFacilities.value.filter(f => f.id !== id)
}

function clearSelection() {
  cancelDetailRequests()
  compareStore.clear()
  facilities.value = []
  failedFacilities.value = []
  comparisonStarted.value = false
  loading.value = false
  slots.forEach((slot, idx) => {
    cancelSlotSearch(idx)
    slot.query = ''
    slot.results = []
    slot.loading = false
    slot.adding = false
    slot.message = ''
  })
}

function clearAll() {
  clearSelection()
  if (fromMyList.value) goBack()
}

function goBack() {
  router.push(fromMyList.value ? '/my-list' : '/find-bed')
}

function goToDetail(id) {
  router.push(`/facility/${id}`)
}
</script>

<style scoped>
.compare-page {
  background: #f7f4ee;
  min-height: 100vh;
}

.compare-container {
  max-width: 1300px;
  margin: 0 auto;
  padding: 110px 32px 80px;
}

.state-back {
  border: 1px solid #a6bcb1;
  border-radius: .5rem;
  padding: .55rem .8rem;
  background: #fff;
  color: #225b46;
  font: inherit;
  cursor: pointer;
}

.state-box.state-warning {
  margin-bottom: 1rem;
  padding: 1rem;
  border: 1px solid #ded5bf;
  border-radius: .75rem;
  background: #faf5e9;
  color: #50432b;
}

.state-warning ul {
  margin: 0;
  padding-left: 1.25rem;
  text-align: left;
}

.state-warning li + li {
  margin-top: .4rem;
}

/* ── Global loading ── */
.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 80px 0;
  color: #7f8d87;
}

.loading-spinner {
  width: 36px;
  height: 36px;
  border: 3px solid #ddd5ca;
  border-top-color: #3d6b59;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

/* ── Responsive ── */
@media (min-width: 769px) and (max-width: 1100px) {
  .compare-container { padding: 100px 20px 60px; }
}

@media (max-width: 768px) {
  .compare-container { padding: 90px 16px 60px; }
}
</style>
