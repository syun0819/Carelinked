import { defineStore } from 'pinia'
import { ref } from 'vue'
import { caseRequest } from '../services/casesApi'

export const useListAccountStore = defineStore('listAccount', () => {
  const account = ref(null)
  let revision = 0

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

  return { account, setAccount, refresh, signOut }
})
