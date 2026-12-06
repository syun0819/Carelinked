<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { rememberPendingFacility } from '../services/savedFacilities'
import { useListAccountStore } from '../stores/listAccountStore'

const props = defineProps({
  facility: { type: Object, required: true },
  sidebar: Boolean,
})
const router = useRouter()
const listAccount = useListAccountStore()
const error = ref('')
const facilityKey = computed(() => String(props.facility.id))
const saved = computed(() => listAccount.savedFacilityKeys.has(facilityKey.value))
const saving = computed(() => listAccount.savingFacilityKeys.has(facilityKey.value))
const buttonClass = computed(() => props.sidebar ? 'action-btn' : 'save-facility-button')

watch(() => listAccount.account?.email, () => {
  error.value = ''
  listAccount.refreshSavedFacilities()
}, { immediate: true })

async function save() {
  error.value = ''
  const facility = {
    facilityKey: facilityKey.value,
    name: props.facility.name,
    address: props.facility.address,
    careType: props.facility.careType,
  }
  try {
    await listAccount.saveToMyList(facility)
  } catch (failure) {
    if (failure.status === 401) {
      rememberPendingFacility(facility)
      await router.push({ name: 'ListSignIn' })
    } else {
      error.value = failure.message
    }
  }
}
</script>

<template>
  <div class="save-facility">
    <RouterLink v-if="saved" :class="[buttonClass, 'saved-facility-link']"
      :to="{ name: 'MyList', query: { facility: facilityKey } }">
      <svg v-if="sidebar" class="action-btn-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m5 12 4 4L19 6" />
      </svg>
      {{ sidebar ? 'Saved to My List' : 'View My List' }}
    </RouterLink>
    <button v-else :class="buttonClass" type="button" :disabled="saving" @click="save">
      <svg v-if="sidebar" class="action-btn-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 4h12v16l-6-4-6 4z" />
      </svg>
      {{ saving ? 'Saving…' : sidebar ? 'Save facility' : 'Save' }}
    </button>
    <p v-if="error" class="save-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.save-facility { min-width: 0; }
.save-facility-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  min-height: var(--save-facility-min-height, auto);
  background: #fff;
  border: 1px solid #a6bcb1;
  border-radius: 999px;
  color: #225b46;
  font: inherit;
  font-size: .9rem;
  font-weight: 650;
  line-height: var(--save-facility-line-height, inherit);
  padding: var(--save-facility-padding, .5rem .7rem);
  text-decoration: none;
  text-align: center;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.save-facility-button:hover:not(:disabled) { background: #edf5f0; }
.save-facility-button:disabled { cursor: wait; }
.save-error { color: #812e2a; margin: .35rem 0; font-size: .85rem; }
</style>
