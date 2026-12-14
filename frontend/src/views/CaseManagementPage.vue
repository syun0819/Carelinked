<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Header from '../components/layout/Header.vue'
import { caseRequest, contactStatuses } from '../services/casesApi'

const route = useRoute()
const router = useRouter()
const cases = ref([])
const options = ref(null)
const selectedCase = ref(null)
const matches = ref([])
const visibleCount = ref(8)
const form = ref(null)
const areaQuery = ref('')
const areaOptions = ref([])
const areaError = ref('')
const contact = ref(null)
const error = ref('')
const notice = ref('')
const loading = ref(true)
const detailLoading = ref(false)
const saving = ref(false)
const caseId = computed(() => route.params.caseId || '')

const pendingCount = computed(() => selectedCase.value?.facilities.filter(
  facility => facility.contactStatus !== 'replied',
).length ?? 0)

function reference(id) {
  return `CL-${id.slice(0, 8).toUpperCase()}`
}

const timeFormat = new Intl.DateTimeFormat('en-AU', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

async function loadWorkspace() {
  loading.value = true
  error.value = ''
  try {
    const [loadedOptions, loadedCases] = await Promise.all([
      caseRequest('/options'),
      caseRequest('/cases'),
    ])
    options.value = loadedOptions
    cases.value = loadedCases
  } catch (failure) {
    error.value = failure.message
  } finally {
    loading.value = false
  }
}

async function loadDetail(id, signal) {
  const [detail, recommendations] = await Promise.all([
    caseRequest(`/cases/${id}`, { signal }),
    caseRequest(`/cases/${id}/recommendations`, { signal }),
  ])
  if (caseId.value === id && !signal?.aborted) {
    selectedCase.value = detail
    matches.value = recommendations.results
  }
}

watch(caseId, async (id, _, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  selectedCase.value = null
  matches.value = []
  visibleCount.value = 8
  form.value = null
  contact.value = null
  error.value = ''
  notice.value = ''
  detailLoading.value = Boolean(id)
  if (!id) return
  try {
    await loadDetail(id, controller.signal)
  } catch (failure) {
    if (!controller.signal.aborted) error.value = failure.message
  } finally {
    if (!controller.signal.aborted) detailLoading.value = false
  }
}, { immediate: true })

watch([form, areaQuery], ([currentForm, query], _, onCleanup) => {
  areaOptions.value = []
  areaError.value = ''
  if (!currentForm || currentForm.area || query.trim().length < 2) return
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      areaOptions.value = await caseRequest('/areas?' + new URLSearchParams({ q: query }), {
        signal: controller.signal,
      })
    } catch (failure) {
      if (!controller.signal.aborted) areaError.value = failure.message
    }
  }, 200)
  onCleanup(() => {
    clearTimeout(timer)
    controller.abort()
  })
})

onMounted(loadWorkspace)

function openForm(item = null) {
  error.value = ''
  contact.value = null
  const area = item ? { id: item.areaId, label: item.areaLabel } : options.value.defaultArea
  form.value = {
    id: item?.id,
    area,
    careType: item?.careType ?? (options.value.careTypes.includes('Residential')
      ? 'Residential'
      : options.value.careTypes[0]),
    radiusKm: item?.radiusKm ?? 5,
  }
  areaQuery.value = area.label
}

function selectArea(area) {
  form.value.area = area
  areaQuery.value = area.label
  areaOptions.value = []
}

function updateAreaQuery(event) {
  form.value.area = null
  areaQuery.value = event.target.value
}

async function write(action, message) {
  const currentId = caseId.value
  let committed = false
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const newId = await action()
    committed = true
    if (newId) {
      await router.push({ name: 'CaseManagement', params: { caseId: newId } })
    } else {
      await loadDetail(currentId)
    }
    cases.value = await caseRequest('/cases')
    notice.value = message
  } catch (failure) {
    if (committed) {
      notice.value = message
      error.value = 'The page could not refresh. Reload to see the saved changes.'
      return
    }
    error.value = failure.message
    if (failure.status === 409 && currentId) {
      await loadDetail(currentId).catch(() => {})
    }
  } finally {
    saving.value = false
  }
}

async function saveCase() {
  const draft = form.value
  if (!draft.area) return
  await write(async () => {
    const body = { areaId: draft.area.id, careType: draft.careType, radiusKm: draft.radiusKm, status: 'active' }
    if (draft.id) {
      await caseRequest(`/cases/${draft.id}`, {
        method: 'PUT', body: { ...body, version: selectedCase.value.version },
      })
    } else {
      const created = await caseRequest('/cases', { method: 'POST', body })
      form.value = null
      return created.id
    }
    form.value = null
    visibleCount.value = 8
  }, draft.id ? 'Search requirements saved.' : 'Case created.')
}

async function toggleCaseStatus() {
  const item = selectedCase.value
  const status = item.status === 'active' ? 'closed' : 'active'
  await write(() => caseRequest(`/cases/${item.id}`, {
    method: 'PUT',
    body: { areaId: item.areaId, careType: item.careType, radiusKm: item.radiusKm, status, version: item.version },
  }), status === 'closed' ? 'Case closed.' : 'Case reopened.')
}

async function shortlist(facilityId) {
  const { id, version } = selectedCase.value
  await write(() => caseRequest(`/cases/${id}/facilities/${facilityId}`, {
    method: 'POST', body: { version },
  }), 'Facility added to the shortlist.')
}

function openContact(facility) {
  contact.value = { id: facility.facilityId, status: facility.contactStatus, note: '' }
}

async function saveContact() {
  const { id, version } = selectedCase.value
  const draft = contact.value
  await write(async () => {
    await caseRequest(`/cases/${id}/facilities/${draft.id}`, {
      method: 'PATCH', body: { status: draft.status, note: draft.note, version },
    })
    contact.value = null
  }, 'Contact update recorded.')
}
</script>

<template>
  <Header />
  <main class="case-workspace">
    <div class="workspace-heading">
      <div>
        <RouterLink :to="{ name: 'MyList' }">My List</RouterLink>
        <h1>Search profiles</h1>
        <p>Find care facilities and keep track of outreach for each case.</p>
      </div>
      <button class="case-button primary" type="button" :disabled="!options || saving" @click="openForm()">
        New case
      </button>
    </div>
    <p class="demo-note">Local demo. Use fictional case details only.</p>

    <p v-if="error" class="request-error" role="alert">
      {{ error }}
      <button v-if="!options && !loading" class="case-button" type="button" @click="loadWorkspace">Retry</button>
    </p>
    <p v-if="notice" class="request-notice" role="status">{{ notice }}</p>

    <div class="workspace-layout">
      <aside class="case-list panel" aria-labelledby="cases-title">
        <h2 id="cases-title">Cases <span>{{ cases.length }}</span></h2>
        <p v-if="loading" class="muted">Loading cases…</p>
        <p v-else-if="!cases.length && options" class="muted">No cases yet.</p>
        <button
          v-for="item in cases" :key="item.id" type="button" class="case-list-item"
          :class="{ selected: item.id === caseId }" :aria-current="item.id === caseId ? 'true' : undefined"
          :disabled="saving" @click="router.push({ name: 'CaseManagement', params: { caseId: item.id } })"
        >
          <span class="list-reference">{{ reference(item.id) }} · {{ item.status === 'active' ? 'Open' : 'Closed' }}</span>
          <strong>{{ item.areaLabel }}</strong>
          <span>{{ item.careType }} · {{ item.candidateCount }} shortlisted</span>
        </button>
      </aside>

      <div class="case-content">
        <section v-if="form" class="panel detail-panel">
          <h2>{{ form.id ? 'Edit search requirements' : 'New case' }}</h2>
          <form class="case-form" @submit.prevent="saveCase">
            <label for="case-area">Preferred area</label>
            <input id="case-area" :value="areaQuery" placeholder="Suburb or postcode"
              autocomplete="off" @input="updateAreaQuery" required />
            <div v-if="areaOptions.length" class="area-options" role="group" aria-label="Matching areas">
              <button v-for="area in areaOptions" :key="area.id" type="button" @click="selectArea(area)">
                {{ area.label }}
              </button>
            </div>
            <p v-if="areaError" class="muted" role="alert">{{ areaError }}</p>
            <p v-else-if="!form.area" class="muted">Search by suburb or postcode, then select a result.</p>
            <div class="form-grid">
              <label>Care type
                <select v-model="form.careType" required>
                  <option v-for="type in options.careTypes" :key="type">{{ type }}</option>
                </select>
              </label>
              <label>Search radius (km)
                <input v-model.number="form.radiusKm" type="number" min="1" max="100" step="0.1" required />
              </label>
            </div>
            <p v-if="form.id" class="muted">Existing shortlisted facilities stay with the case.</p>
            <div class="case-actions">
              <button class="case-button primary" :disabled="saving || !form.area">Save case</button>
              <button class="case-button" type="button" :disabled="saving" @click="form = null">Cancel</button>
            </div>
          </form>
        </section>

        <section v-else-if="detailLoading" class="panel detail-panel" aria-busy="true">Loading case…</section>

        <template v-else-if="selectedCase">
          <section class="panel detail-panel">
            <div class="case-section-heading">
              <div>
                <span class="list-reference">{{ reference(selectedCase.id) }}</span>
                <h2>{{ selectedCase.areaLabel }}</h2>
                <p class="muted">{{ selectedCase.careType }} · {{ selectedCase.radiusKm }} km radius</p>
              </div>
              <span class="status-pill" :class="{ closed: selectedCase.status === 'closed' }">
                {{ selectedCase.status === 'active' ? 'Open' : 'Closed' }}
              </span>
            </div>
            <div class="case-actions">
              <button v-if="selectedCase.status === 'active'" class="case-button" type="button"
                :disabled="saving || !options" @click="openForm(selectedCase)">Edit requirements</button>
              <button class="case-button" type="button" :disabled="saving" @click="toggleCaseStatus">
                {{ selectedCase.status === 'active' ? 'Close case' : 'Reopen case' }}
              </button>
            </div>
          </section>

          <section class="panel detail-panel" aria-labelledby="shortlist-title">
            <div class="case-section-heading">
              <h2 id="shortlist-title">Shortlist</h2>
              <span v-if="selectedCase.status === 'active' && pendingCount" class="list-reference">{{ pendingCount }} to follow up</span>
            </div>
            <p v-if="!selectedCase.facilities.length" class="muted">Add a facility from the matching results to start tracking outreach.</p>
            <article v-for="facility in selectedCase.facilities" :key="facility.facilityId" class="facility-row">
              <div class="facility-heading">
                <div>
                  <h3><RouterLink class="facility-link" :to="{ name: 'CaseFacilityDetail', params: { caseId, id: facility.facilityId } }">{{ facility.name }}</RouterLink></h3>
                  <p class="muted">{{ facility.suburb }}, {{ facility.state }} {{ facility.postcode }} · {{ facility.distanceKmAtSelection }} km when added</p>
                </div>
                <span class="status-pill closed">{{ contactStatuses[facility.contactStatus] }}</span>
              </div>
              <p v-if="facility.latestNote" class="contact-note">{{ facility.latestNote }}</p>
              <form v-if="contact?.id === facility.facilityId && selectedCase.status === 'active'"
                class="case-form contact-form" @submit.prevent="saveContact">
                <label>Contact status
                  <select v-model="contact.status">
                    <option v-for="(label, status) in contactStatuses" :key="status" :value="status">{{ label }}</option>
                  </select>
                </label>
                <label>Contact note {{ contact.status === 'replied' ? '(required)' : '(optional)' }}
                  <textarea v-model="contact.note" :required="contact.status === 'replied'" maxlength="500" rows="3"
                    placeholder="For example, no places available this week." />
                </label>
                <div class="case-actions">
                  <button class="case-button primary" :disabled="saving">Save contact update</button>
                  <button class="case-button" type="button" :disabled="saving" @click="contact = null">Cancel</button>
                </div>
              </form>
              <button v-else-if="selectedCase.status === 'active'" class="case-button" type="button"
                :disabled="saving" @click="openContact(facility)">Update contact</button>
            </article>
          </section>

          <section class="panel detail-panel" aria-labelledby="matches-title">
            <div class="case-section-heading">
              <h2 id="matches-title">Matching facilities</h2>
              <span class="list-reference">{{ matches.length }} found</span>
            </div>
            <p class="muted">Sorted by straight-line distance from the selected area's centre. Contact facilities to confirm availability.</p>
            <p v-if="!matches.length" class="muted">No facilities match these requirements. Try a wider radius or another care type.</p>
            <article v-for="facility in matches.slice(0, visibleCount)" :key="facility.id" class="facility-row facility-heading">
              <div>
                <h3><RouterLink class="facility-link" :to="{ name: 'CaseFacilityDetail', params: { caseId, id: facility.id } }">{{ facility.name }}</RouterLink></h3>
                <p class="muted">{{ facility.suburb }}, {{ facility.state }} {{ facility.postcode }}</p>
                <p class="match-reason">{{ facility.careType }} · {{ facility.distanceKm }} km away</p>
              </div>
              <span v-if="facility.shortlisted" class="status-pill">Shortlisted</span>
              <button v-else-if="selectedCase.status === 'active'" class="case-button" type="button" :disabled="saving"
                @click="shortlist(facility.id)">Add to shortlist</button>
            </article>
            <button v-if="matches.length > visibleCount" class="case-button more-results" type="button"
              @click="visibleCount += 8">Show more results</button>
          </section>

          <section class="panel detail-panel" aria-labelledby="activity-title">
            <h2 id="activity-title">Activity</h2>
            <ol class="activity-list">
              <li v-for="activity in selectedCase.activities" :key="activity.id">
                <strong>{{ activity.action }}</strong>
                <p>{{ activity.detail }}</p>
                <span class="muted">{{ activity.actor }} · {{ timeFormat.format(new Date(activity.occurredAt)) }}</span>
              </li>
            </ol>
          </section>
        </template>

        <section v-else class="panel detail-panel">
          <h2>{{ caseId ? 'Case unavailable' : 'Select a case' }}</h2>
          <p class="muted">Open a case from the list to view its requirements, shortlist and activity.</p>
        </section>
      </div>
    </div>
  </main>
</template>

<style scoped>
.case-workspace { max-width: 76rem; margin: 0 auto; padding: 7.5rem 1.5rem 4rem; color: #173832; }
.workspace-heading, .case-section-heading, .facility-heading {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem;
}
.workspace-heading { align-items: center; margin-bottom: 1.15rem; }
.workspace-heading h1 { font-size: clamp(2rem, 5vw, 3rem); letter-spacing: -.045em; }
.workspace-heading p, .muted { color: #52675f; }
.demo-note, .request-notice, .request-error { padding: .75rem 1rem; border-radius: .55rem; margin-bottom: 1rem; }
.demo-note, .request-notice { background: #edf5f0; color: #254c3e; }
.request-error { background: #fceceb; color: #812e2a; }
.workspace-layout { display: grid; grid-template-columns: minmax(14rem, 19rem) minmax(0, 1fr); gap: 1.25rem; align-items: start; }
.panel { border: 1px solid #d7e2dc; background: #fff; border-radius: .85rem; }
.case-list { padding: 1rem; display: grid; gap: .55rem; }
.case-list h2 { display: flex; justify-content: space-between; padding: 0 .45rem .3rem; }
.case-list h2 span { color: #52675f; font-size: .9rem; align-self: center; }
.case-list-item { display: grid; gap: .25rem; text-align: left; padding: .75rem; border: 1px solid transparent; border-radius: .55rem; background: #f6f8f6; color: inherit; cursor: pointer; }
.case-list-item.selected, .case-list-item:hover { background: #e9f3ed; border-color: #95b9a7; }
.case-list-item span, .list-reference { color: #52675f; font-size: .85rem; }
.case-content { display: grid; gap: 1rem; min-width: 0; }
.detail-panel { padding: clamp(1rem, 3vw, 1.6rem); }
.detail-panel h2, .case-list h2 { margin: 0; font-size: 1.25rem; }
.case-workspace p { margin: .3rem 0 .7rem; }
.case-workspace .demo-note, .case-workspace .request-error, .case-workspace .request-notice { margin-bottom: 1rem; }
.case-actions { display: flex; gap: .55rem; flex-wrap: wrap; margin-top: .65rem; }
.case-button { border: 1px solid #a6bcb1; padding: .55rem .85rem; border-radius: .5rem; background: #fff; color: #173832; font: inherit; font-weight: 650; cursor: pointer; }
.case-button:hover { background: #edf5f0; }
.case-button.primary { background: #225b46; border-color: #225b46; color: #fff; }
.case-button.primary:hover { background: #174633; }
.case-button:disabled, .case-list-item:disabled { opacity: .55; cursor: default; }
.case-form { display: grid; gap: .55rem; margin-top: 1rem; }
.case-form label { display: grid; gap: .3rem; font-weight: 650; }
.case-form input, .case-form select, .case-form textarea {
  width: 100%; min-width: 0; border: 1px solid #a6bcb1; border-radius: .45rem;
  padding: .6rem .7rem; background: #fff; color: inherit; font: inherit;
}
.case-form textarea { resize: vertical; }
.form-grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: .75rem; }
.area-options { display: grid; max-height: 12rem; overflow: auto; border: 1px solid #d7e2dc; border-radius: .45rem; }
.area-options button { text-align: left; padding: .5rem .7rem; background: white; border: 0; color: inherit; font: inherit; cursor: pointer; }
.area-options button:hover, .area-options button:focus-visible { background: #edf5f0; }
.status-pill { flex-shrink: 0; background: #e6f3eb; color: #215540; border-radius: 2rem; padding: .25rem .65rem; font-size: .8rem; }
.status-pill.closed { background: #edf0ee; color: #435951; }
.facility-row { padding: .85rem 0; border-top: 1px solid #e0e9e3; overflow-wrap: anywhere; }
.facility-row h3 { margin: 0; font-size: 1rem; }
.facility-link { color: #225b46; text-decoration: underline; text-underline-offset: .18em; }
.facility-link:hover { color: #173832; }
.facility-row .case-button { flex-shrink: 0; }
.facility-row p, .activity-list p { margin: .2rem 0; }
.match-reason { color: #285d47; font-size: .875rem; }
.contact-note { padding: .45rem .6rem; background: #f3f7f4; border-radius: .35rem; }
.contact-form { max-width: 36rem; }
.more-results { margin-top: .5rem; }
.activity-list { list-style: none; margin: .65rem 0 0; padding: 0; }
.activity-list li { border-top: 1px solid #e0e9e3; padding: .7rem 0; overflow-wrap: anywhere; }
.activity-list span { font-size: .85rem; }
@media (max-width: 710px) {
  .case-workspace { padding: 6rem .85rem 2rem; }
  .workspace-layout { grid-template-columns: 1fr; }
  .case-list { max-height: 15rem; overflow-y: auto; }
  .facility-heading { flex-wrap: wrap; gap: .55rem; }
}
@media (max-width: 390px) {
  .form-grid { grid-template-columns: 1fr; }
}
</style>
