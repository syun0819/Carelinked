<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Header from '../components/Header.vue'
import CareTypeBadge from '../components/CareTypeBadge.vue'
import CompareBar from '../components/CompareBar.vue'
import PaginationBar from '../components/search/PaginationBar.vue'
import { caseRequest, contactStatuses } from '../services/casesApi'
import { savePendingFacility } from '../services/savedFacilities'
import { onlineMyList } from '../constants/myListFeatures'
import { useListAccountStore } from '../stores/listAccountStore'
import { useCompareStore } from '../stores/compareStore'

const router = useRouter()
const route = useRoute()
const listAccount = useListAccountStore()
const comparison = useCompareStore()
const items = ref([])
const expandedIds = ref(new Set())
const edit = ref(null)
const busy = ref(false)
const loading = ref(true)
const notice = ref('')
const error = ref('')
const pendingFailed = ref(false)
const filter = ref('all')
const sort = ref('follow-up')
const currentPage = ref(1)
const pageSize = 6
const listTitle = ref(null)
const today = ref('')
const dateFormat = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short' })
const followUpFormat = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeZone: 'UTC' })
const filters = [
  { value: 'all', label: 'All' },
  { value: 'follow-up', label: 'Needs follow-up' },
  { value: 'replied', label: 'Replied' },
]

function updateToday() {
  const now = new Date()
  const parts = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
  today.value = parts.map(part => String(part).padStart(2, '0')).join('-')
}

function followUpDate(date) {
  return followUpFormat.format(new Date(`${date}T00:00:00Z`))
}

function followUpStatus(date) {
  if (!date || date > today.value) return ''
  return date === today.value ? 'Due today' : 'Overdue'
}

function toggleLabel(item) {
  return [
    `${expandedIds.value.has(item.id) ? 'Collapse' : 'Expand'} ${item.name}`,
    contactStatuses[item.contactStatus],
    followUpStatus(item.followUpOn),
  ].filter(Boolean).join(', ')
}

function needsFollowUp(item) {
  return Boolean(item.followUpOn) || item.contactStatus !== 'replied'
}

const filteredItems = computed(() => {
  const filtered = items.value.filter(item => {
    if (filter.value === 'follow-up') return needsFollowUp(item)
    if (filter.value === 'replied') return item.contactStatus === 'replied'
    return true
  })

  return filtered.sort((a, b) => {
    if (sort.value === 'name') return a.name.localeCompare(b.name)
    if (sort.value === 'follow-up') {
      const dateA = a.followUpOn ?? ''
      const dateB = b.followUpOn ?? ''
      if (dateA && !dateB) return -1
      if (!dateA && dateB) return 1
      if (dateA !== dateB) return dateA.localeCompare(dateB)
      const pendingOrder = Number(needsFollowUp(b)) - Number(needsFollowUp(a))
      if (pendingOrder) return pendingOrder
    }
    return ((Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0)) || a.name.localeCompare(b.name)
  })
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredItems.value.length / pageSize)))
const visibleItems = computed(() => {
  const offset = (currentPage.value - 1) * pageSize
  return filteredItems.value.slice(offset, offset + pageSize)
})

watch([filter, sort], () => { currentPage.value = 1 }, { flush: 'sync' })
watch(totalPages, lastPage => {
  currentPage.value = Math.min(currentPage.value, lastPage)
})

async function handlePageChange(page) {
  currentPage.value = page
  await nextTick()
  listTitle.value?.scrollIntoView({ block: 'start' })
  listTitle.value?.focus({ preventScroll: true })
}

watch([() => route.query.facility, loading], async ([facilityKey, isLoading]) => {
  if (isLoading || typeof facilityKey !== 'string') return

  const item = items.value.find(saved => saved.facilityKey === facilityKey)
  if (!item) return

  if (!filteredItems.value.some(saved => saved.id === item.id)) filter.value = 'all'
  const index = filteredItems.value.findIndex(saved => saved.id === item.id)
  currentPage.value = Math.floor(index / pageSize) + 1
  expandedIds.value.add(item.id)
  await nextTick()
  if (route.query.facility !== facilityKey) return

  const entry = document.getElementById(`saved-facility-${item.id}`)
  entry?.scrollIntoView({ block: 'start' })
  entry?.querySelector('.saved-item-toggle')?.focus({ preventScroll: true })
}, { immediate: true })

async function showError(failure) {
  if (failure.status === 401) {
    listAccount.setAccount(null)
    items.value = []
    await router.replace({ name: 'ListSignIn', query: { redirect: route.fullPath } })
    return
  }
  error.value = failure.message
}

async function load() {
  loading.value = true
  error.value = ''
  pendingFailed.value = false
  try {
    try {
      if (await savePendingFacility()) notice.value = 'Facility saved to My List.'
    } catch (failure) {
      pendingFailed.value = true
      await showError(failure)
    }
    items.value = await caseRequest('/my-list')
  } catch (failure) {
    await showError(failure)
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  updateToday()
  window.addEventListener('focus', updateToday)
  load()
})
onBeforeUnmount(() => window.removeEventListener('focus', updateToday))

function toggleFacility(id) {
  if (expandedIds.value.has(id)) expandedIds.value.delete(id)
  else expandedIds.value.add(id)
}

function editContact(item) {
  edit.value = {
    id: item.id, status: item.contactStatus, originalStatus: item.contactStatus,
    version: item.version, note: '', followUpOn: item.followUpOn ?? '',
  }
}

async function changeList(action, message) {
  error.value = ''
  notice.value = ''
  busy.value = true
  try {
    await action()
    edit.value = null
    notice.value = message
    items.value = await caseRequest('/my-list')
  } catch (failure) {
    await showError(failure)
    if (failure.status === 409) {
      edit.value = null
      items.value = await caseRequest('/my-list').catch(() => items.value)
    }
  } finally {
    busy.value = false
  }
}

async function saveContact() {
  const { id, status, note, version, followUpOn } = edit.value
  await changeList(() => caseRequest(`/my-list/${id}`, {
    method: 'PATCH', body: { status, note, version, followUpOn: followUpOn || null },
  }), 'Contact update saved.')
}

async function remove(item) {
  if (window.confirm(`Remove ${item.name} and its contact history from My List?`)) {
    await changeList(async () => {
      await caseRequest(`/my-list/${item.id}`, { method: 'DELETE' })
      expandedIds.value.delete(item.id)
    }, 'Facility removed.')
  }
}

</script>

<template>
  <Header />
  <main class="my-list-page saved-list-page" :class="{ 'has-comparison': comparison.count > 0 }">
    <header class="list-heading">
      <div>
        <h1>My List</h1>
      </div>
      <div class="list-actions">
        <RouterLink class="list-button primary" to="/find-bed">Find Care</RouterLink>
      </div>
    </header>
    <p v-if="onlineMyList">Portfolio demo. Use sample contact notes.</p>
    <p v-if="error" class="list-error" role="alert">{{ error }}</p>
    <button v-if="pendingFailed && !loading" class="list-button" type="button" @click="load">Retry saving facility</button>
    <p v-if="notice" class="list-notice" role="status">{{ notice }}</p>
    <p v-if="loading" aria-live="polite">Loading saved facilities…</p>
    <section v-else class="list-panel" aria-labelledby="saved-facilities-title">
      <h2 id="saved-facilities-title" ref="listTitle" tabindex="-1">Saved facilities</h2>
      <p v-if="!items.length && !error">Your list is empty. Select “Save facility” in Find Care to add one.</p>

      <div v-if="items.length" class="saved-list-controls">
        <div class="list-filters" role="group" aria-label="Filter saved facilities">
          <button v-for="option in filters" :key="option.value" class="list-button" type="button"
            :aria-pressed="filter === option.value" @click="filter = option.value">
            {{ option.label }}
          </button>
        </div>
        <label class="saved-list-sort">Sort by
          <select v-model="sort">
            <option value="follow-up">Next follow-up</option>
            <option value="recent">Recently updated</option>
            <option value="name">Name</option>
          </select>
        </label>
      </div>
      <p v-if="items.length && !filteredItems.length">No saved facilities match this filter.</p>

      <article v-for="item in visibleItems" :id="`saved-facility-${item.id}`" :key="item.id" class="saved-item">
        <h3 class="saved-item-heading">
          <button class="saved-item-toggle" type="button" :aria-expanded="expandedIds.has(item.id)"
            :aria-controls="`saved-details-${item.id}`"
            :aria-label="toggleLabel(item)"
            @click="toggleFacility(item.id)">
            <span class="saved-item-name">{{ item.name }}</span>
            <span class="saved-item-statuses">
              <span class="list-status">{{ contactStatuses[item.contactStatus] }}</span>
              <span v-if="followUpStatus(item.followUpOn)" class="follow-up-status"
                :class="{ overdue: item.followUpOn < today }">{{ followUpStatus(item.followUpOn) }}</span>
            </span>
            <svg viewBox="0 0 16 16" class="saved-item-chevron" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <path d="m4 6 4 4 4-4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </h3>
        <div v-show="expandedIds.has(item.id)" :id="`saved-details-${item.id}`" class="saved-item-details">
          <p v-if="item.address" class="saved-address">
            <svg viewBox="0 0 24 24" class="saved-location-icon" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
              <path d="M12 21s7-6.1 7-12A7 7 0 0 0 5 9c0 5.9 7 12 7 12Z" />
              <circle cx="12" cy="9" r="2.5" />
            </svg>
            <span>{{ item.address }}</span>
          </p>
          <p v-if="item.careType"><CareTypeBadge :care-type="item.careType" /></p>
          <p v-if="item.followUpOn" class="saved-follow-up">
            Next follow-up <time :datetime="item.followUpOn">{{ followUpDate(item.followUpOn) }}</time>
          </p>
          <p v-if="item.latestNote" class="saved-note">{{ item.latestNote }}</p>
          <details v-if="item.contacts.length">
            <summary>Contact history</summary>
            <ul>
              <li v-for="entry in item.contacts" :key="entry.id">
                <time :datetime="entry.occurredAt">{{ dateFormat.format(new Date(entry.occurredAt)) }}</time>
                · {{ contactStatuses[entry.status] }}<span v-if="entry.note"> · {{ entry.note }}</span>
                <span v-if="entry.followUpOn"> · Follow-up {{ followUpDate(entry.followUpOn) }}</span>
              </li>
            </ul>
          </details>
          <form v-if="edit?.id === item.id" class="list-form" @submit.prevent="saveContact">
            <label>Contact status
              <select v-model="edit.status">
                <option v-for="(label, status) in contactStatuses" :key="status" :value="status">{{ label }}</option>
              </select>
            </label>
            <label>Contact note
              <textarea v-model="edit.note" :required="edit.status === 'replied' && edit.status !== edit.originalStatus"
                maxlength="500" rows="3" />
            </label>
            <label>Next follow-up date
              <input v-model="edit.followUpOn" type="date" />
            </label>
            <div class="list-actions">
              <button class="list-button primary" :disabled="busy">Save contact update</button>
              <button v-if="edit.followUpOn" class="list-button" type="button" :disabled="busy"
                @click="edit.followUpOn = ''">Clear date</button>
              <button class="list-button" type="button" :disabled="busy" @click="edit = null">Cancel</button>
            </div>
          </form>
          <div v-else class="list-actions">
            <RouterLink class="list-button" :to="{ name: 'FacilityDetail', params: { id: item.facilityKey } }"
              :aria-label="`View facility details for ${item.name}`">
              View facility details
            </RouterLink>
            <button class="list-button" type="button" :disabled="busy" @click="editContact(item)">Update contact</button>
            <button class="list-button" type="button" :aria-pressed="comparison.has(item.facilityKey)"
              :disabled="busy || (comparison.isFull && !comparison.has(item.facilityKey))"
              @click="comparison.toggle(item.facilityKey, item.name)">
              {{ comparison.has(item.facilityKey) ? 'Remove from comparison' : 'Add to compare' }}
            </button>
            <button class="list-button" type="button" :disabled="busy" @click="remove(item)">Remove</button>
          </div>
        </div>
      </article>
      <PaginationBar
        aria-label="Saved facility pages"
        :current-page="currentPage"
        :page-size="pageSize"
        :total="filteredItems.length"
        @page-change="handlePageChange"
      />
    </section>
  </main>
  <CompareBar />
</template>

<style scoped src="./myList.css"></style>
