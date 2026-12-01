<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Header from '../components/Header.vue'
import { caseRequest } from '../services/casesApi'
import { onlineMyList, searchProfilesEnabled } from '../constants/myListFeatures'
import { useListAccountStore } from '../stores/listAccountStore'

const route = useRoute()
const router = useRouter()
const listAccount = useListAccountStore()
const email = ref('')
const password = ref('')
const registering = ref(false)
const busy = ref(false)
const error = ref('')
const heading = computed(() => registering.value ? 'Create your account' : 'Sign in to My List')

async function submit() {
  error.value = ''
  busy.value = true
  try {
    const account = await caseRequest(registering.value ? '/account/register' : '/account/login', {
      method: 'POST', body: { email: email.value, password: password.value },
    })
    listAccount.setAccount(account)
    const destination = route.query.redirect
    const validDestination = searchProfilesEnabled && typeof destination === 'string'
      && (destination === '/cases' || destination.startsWith('/cases/'))
    await router.replace(validDestination ? destination : '/my-list')
  } catch (failure) {
    error.value = failure.status === 429 ? 'Too many attempts. Try again in a minute.' : failure.message
  } finally {
    busy.value = false
  }
}

function switchMode() {
  registering.value = !registering.value
  password.value = ''
  error.value = ''
}
</script>

<template>
  <Header />
  <main class="my-list-page sign-in-page">
    <section class="list-panel">
      <h1>{{ heading }}</h1>
      <p>Save care facilities and keep your contact notes together.</p>
      <p v-if="route.query.api" class="list-error" role="status">My List is temporarily unavailable. Please try again.</p>
      <form class="list-form" @submit.prevent="submit">
        <label>Email
          <input v-model="email" type="email" autocomplete="username" maxlength="254" required />
        </label>
        <label>Password
          <input v-model="password" type="password" :autocomplete="registering ? 'new-password' : 'current-password'"
            :minlength="registering ? 10 : undefined" maxlength="128" required />
        </label>
        <p v-if="registering">
          Use at least 10 characters. {{ onlineMyList ? 'Use a test email for this demo.' : 'This is a local demo account.' }}
        </p>
        <p v-if="error" class="list-error" role="alert">{{ error }}</p>
        <button class="list-button primary" type="submit" :disabled="busy">
          {{ registering ? 'Create account' : 'Sign in' }}
        </button>
      </form>
      <button class="list-button" type="button" :disabled="busy" @click="switchMode">
        {{ registering ? 'Use an existing account' : 'Create a new account' }}
      </button>
      <RouterLink class="list-link" to="/find-bed">Back to Find Care</RouterLink>
    </section>
  </main>
</template>

<style scoped src="./myList.css"></style>
