<script setup>
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { rememberPendingFacility, saveFacility } from '../services/savedFacilities'
import { useListAccountStore } from '../stores/listAccountStore'

const props = defineProps({ facility: { type: Object, required: true } })
const router = useRouter()
const listAccount = useListAccountStore()
const saving = ref(false)
const saved = ref(false)
const error = ref('')
watch(() => listAccount.account?.email, (_, previous) => {
  if (previous) saved.value = false
})

async function save() {
  const facility = {
    facilityKey: String(props.facility.id),
    name: props.facility.name,
    address: props.facility.address,
    careType: props.facility.careType,
  }
  error.value = ''
  saving.value = true
  try {
    await saveFacility(facility)
    saved.value = true
  } catch (failure) {
    if (failure.status === 401) {
      rememberPendingFacility(facility)
      await router.push({ name: 'ListSignIn' })
    } else {
      error.value = failure.message
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="save-facility">
    <RouterLink v-if="saved" class="save-facility-button" :to="{ name: 'MyList' }">Saved · View My List</RouterLink>
    <button v-else class="save-facility-button" type="button" :disabled="saving" @click="save">
      {{ saving ? 'Saving…' : 'Save facility' }}
    </button>
    <p v-if="error" class="save-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.save-facility { align-self: flex-start; }
.save-facility-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--save-facility-min-height, auto);
  background: #fff;
  border: 1px solid #a6bcb1;
  border-radius: .5rem;
  color: #225b46;
  font: inherit;
  font-size: .9rem;
  font-weight: 650;
  line-height: var(--save-facility-line-height, inherit);
  padding: var(--save-facility-padding, .5rem .7rem);
  text-decoration: none;
  cursor: pointer;
}
.save-facility-button:hover { background: #edf5f0; }
.save-error { color: #812e2a; margin: .35rem 0; font-size: .85rem; }
</style>
