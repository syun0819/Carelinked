import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { caseRequest } from '../services/casesApi'
import { saveFacility } from '../services/savedFacilities'

export const useListAccountStore = defineStore('listAccount', () => {
  const account = ref(null)
  const savedFacilityKeys = ref(new Set())
  const savingFacilityKeys = ref(new Set())
  const savedFacilitiesStatus = ref('checking')
  let revision = 0
  let listRequest
  let savedDuringRead

  watch(() => account.value?.email, () => {
    listRequest = undefined
    savedDuringRead = undefined
    savedFacilityKeys.value = new Set()
    savingFacilityKeys.value = new Set()
    savedFacilitiesStatus.value = 'checking'
  }, { flush: 'sync' })

  function refreshSavedFacilities() {
    if (listRequest) return listRequest

    savedFacilitiesStatus.value = 'checking'
    const newSaves = new Set()
    savedDuringRead = newSaves
    const request = caseRequest('/my-list').then(items => {
      if (listRequest !== request) return
      savedFacilityKeys.value = new Set([...items.map(item => String(item.facilityKey)), ...newSaves])
      savedFacilitiesStatus.value = 'ready'
    }).catch(error => {
      if (listRequest !== request) return
      if (error.status === 401) savedFacilityKeys.value = new Set()
      savedFacilitiesStatus.value = error.status === 401 ? 'ready' : 'error'
    }).finally(() => {
      if (listRequest !== request) return
      listRequest = undefined
      savedDuringRead = undefined
    })
    listRequest = request
    return request
  }

  async function saveToMyList(facility) {
    const key = facility.facilityKey
    const saving = savingFacilityKeys.value
    if (savedFacilitiesStatus.value !== 'ready' || saving.has(key) || savedFacilityKeys.value.has(key)) return

    saving.add(key)
    try {
      await saveFacility(facility)
      if (saving === savingFacilityKeys.value) {
        savedFacilityKeys.value.add(key)
        savedDuringRead?.add(key)
      }
    } catch (error) {
      if (saving === savingFacilityKeys.value) throw error
    } finally {
      saving.delete(key)
    }
  }

  function setAccount(value) {
    revision += 1
    account.value = value
  }

  async function refresh() {
    const current = revision
    try {
      const session = await caseRequest('/account/session')
      if (current === revision) account.value = session
    } catch (error) {
      if (current === revision && error.status === 401) account.value = null
      throw error
    }
    return account.value
  }

  async function signOut() {
    await caseRequest('/account/logout', { method: 'POST' })
    setAccount(null)
  }

  return {
    account, setAccount, refresh, signOut,
    savedFacilityKeys, savingFacilityKeys, savedFacilitiesStatus, refreshSavedFacilities, saveToMyList,
  }
})
