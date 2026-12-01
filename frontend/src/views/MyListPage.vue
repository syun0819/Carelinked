<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Header from '../components/Header.vue'
import { caseRequest, contactStatuses } from '../services/casesApi'
import { savePendingFacility } from '../services/savedFacilities'
import { onlineMyList, searchProfilesEnabled } from '../constants/myListFeatures'

const router = useRouter()
const account = ref(null)
const items = ref([])
const edit = ref(null)
const busy = ref(false)
const loading = ref(true)
const notice = ref('')
const error = ref('')
const pendingFailed = ref(false)
const dateFormat = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short' })

async function showError(failure) {
  if (failure.status === 401) {
    await router.replace({ name: 'ListSignIn' })
    return
  }
  error.value = failure.message
}

async function load() {
  loading.value = true
  error.value = ''
  pendingFailed.value = false
  try {
    account.value = await caseRequest('/account/session')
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
onMounted(load)

function editContact(item) {
  edit.value = { id: item.id, status: item.contactStatus, version: item.version, note: '' }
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
  const { id, status, note, version } = edit.value
  await changeList(() => caseRequest(`/my-list/${id}`, {
    method: 'PATCH', body: { status, note, version },
  }), 'Contact update saved.')
}

async function remove(item) {
  if (window.confirm(`Remove ${item.name} and its contact history from My List?`)) {
    await changeList(() => caseRequest(`/my-list/${item.id}`, { method: 'DELETE' }), 'Facility removed.')
  }
}

async function signOut() {
  busy.value = true
  error.value = ''
  try {
    await caseRequest('/account/logout', { method: 'POST' })
    items.value = []
    account.value = null
    await router.replace({ name: 'ListSignIn' })
  } catch (failure) {
    await showError(failure)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Header />
  <main class="my-list-page">
    <header class="list-heading">
      <div>
        <h1>My List</h1>
        <p v-if="account">{{ account.email }}</p>
      </div>
      <div class="list-actions">
        <RouterLink class="list-button primary" to="/find-bed">Find Care</RouterLink>
        <button v-if="account" class="list-button" type="button" :disabled="busy" @click="signOut">Sign out</button>
      </div>
    </header>
    <RouterLink v-if="searchProfilesEnabled" class="list-link" :to="{ name: 'CaseManagement' }">Search profiles</RouterLink>
    <p v-if="onlineMyList">Portfolio demo. Use sample contact notes.</p>
    <p v-if="error" class="list-error" role="alert">{{ error }}</p>
    <button v-if="pendingFailed && !loading" class="list-button" type="button" @click="load">Retry saving facility</button>
    <p v-if="notice" class="list-notice" role="status">{{ notice }}</p>
    <p v-if="loading" aria-live="polite">Loading saved facilities…</p>
    <section v-else class="list-panel" aria-labelledby="saved-facilities-title">
      <h2 id="saved-facilities-title">Saved facilities</h2>
      <p v-if="!items.length && !error">Your list is empty. Select “Save facility” in Find Care to add one.</p>

      <article v-for="item in items" :key="item.id" class="saved-item">
        <div class="list-heading">
          <div>
            <h3><RouterLink class="list-link" :to="{ name: 'FacilityDetail', params: { id: item.facilityKey } }">{{ item.name }}</RouterLink></h3>
            <p>{{ [item.address, item.careType].filter(Boolean).join(' · ') }}</p>
          </div>
          <span class="list-status">{{ contactStatuses[item.contactStatus] }}</span>
        </div>
        <p v-if="item.latestNote" class="saved-note">{{ item.latestNote }}</p>
        <details v-if="item.contacts.length">
          <summary>Contact history</summary>
          <ul>
            <li v-for="entry in item.contacts" :key="entry.id">
              <time :datetime="entry.occurredAt">{{ dateFormat.format(new Date(entry.occurredAt)) }}</time>
              · {{ contactStatuses[entry.status] }}<span v-if="entry.note"> · {{ entry.note }}</span>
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
            <textarea v-model="edit.note" :required="edit.status === 'replied'" maxlength="500" rows="3" />
          </label>
          <div class="list-actions">
            <button class="list-button primary" :disabled="busy">Save contact update</button>
            <button class="list-button" type="button" :disabled="busy" @click="edit = null">Cancel</button>
          </div>
        </form>
        <div v-else class="list-actions">
          <button class="list-button" type="button" :disabled="busy" @click="editContact(item)">Update contact</button>
          <button class="list-button" type="button" :disabled="busy" @click="remove(item)">Remove</button>
        </div>
      </article>
    </section>
  </main>
</template>

<style scoped src="./myList.css"></style>
