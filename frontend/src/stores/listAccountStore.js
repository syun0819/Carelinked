import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { caseRequest } from '../services/casesApi'
import { saveFacility } from '../services/savedFacilities'

export const useListAccountStore = defineStore('listAccount', () => {
  const account = ref(null)
  const savedFacilityKeys = ref(new Set())
  const savingFacilityKeys = ref(new Set())
  let revision = 0
  let listRequest
  let savedDuringRead
  let confirmedNavigation = false

  watch(() => account.value?.email, () => {
    listRequest = undefined
    savedDuringRead = undefined
    savedFacilityKeys.value = new Set()
    savingFacilityKeys.value = new Set()
  }, { flush: 'sync' })

  function refreshSavedFacilities() {
    if (listRequest) return listRequest

    const newSaves = new Set()
    savedDuringRead = newSaves
    const request = caseRequest('/my-list', { signal: AbortSignal.timeout(10000) }).then(items => {
      if (listRequest !== request) return
      savedFacilityKeys.value = new Set([...items.map(item => String(item.facilityKey)), ...newSaves])
    }).catch(error => {
      if (listRequest !== request) return
      if (error.status === 401) savedFacilityKeys.value = new Set(newSaves)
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
    if (saving.has(key) || savedFacilityKeys.value.has(key)) return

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
    confirmedNavigation = false
    account.value = value
  }

  async function refresh() {
    const current = revision
    try {
      const session = await caseRequest('/account/session', { signal: AbortSignal.timeout(15000) })
      if (!session?.email) throw new Error('Invalid account session.')
      if (current === revision) account.value = session
    } catch (error) {
      if (current === revision && error.status === 401) account.value = null
      throw error
    }
    return account.value
  }

  async function confirmSignIn(email) {
    // Supersede earlier session probes, including requests from the account menu.
    setAccount(null)
    const session = await refresh()
    if (session?.email !== email) {
      const error = new Error('Could not establish a session for this account.')
      error.status = 401
      throw error
    }
    confirmedNavigation = true
  }

  function consumeConfirmedNavigation() {
    const confirmed = confirmedNavigation
    confirmedNavigation = false
    return confirmed
  }

  async function signOut() {
    await caseRequest('/account/logout', { method: 'POST' })
    setAccount(null)
  }

  return {
    account, setAccount, refresh, confirmSignIn, consumeConfirmedNavigation, signOut,
    savedFacilityKeys, savingFacilityKeys, refreshSavedFacilities, saveToMyList,
  }
})
