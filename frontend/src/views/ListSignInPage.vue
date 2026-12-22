<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Header from '../components/layout/Header.vue'
import { caseRequest } from '../services/casesApi'
import { useListAccountStore } from '../stores/listAccountStore'

const route = useRoute()
const router = useRouter()
const listAccount = useListAccountStore()
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const registering = ref(false)
const busy = ref(false)
const error = ref('')
const pendingEmail = ref('')
const sessionRetry = ref(false)
const heading = computed(() => registering.value ? 'Create your account' : 'Sign in to My List')

async function continueSignIn() {
  try {
    await listAccount.confirmSignIn(pendingEmail.value)
  } catch (failure) {
    password.value = ''
    showPassword.value = false
    registering.value = false
    sessionRetry.value = failure.status !== 401
    error.value = sessionRetry.value
      ? 'Your credentials were accepted, but we could not check your session. Try the session check again.'
      : 'Your credentials were accepted, but we could not keep you signed in. Allow cookies for this site and sign in again.'
    if (!sessionRetry.value) pendingEmail.value = ''
    return
  }

  if (route.name !== 'ListSignIn') {
    listAccount.consumeConfirmedNavigation()
    return
  }
  const destination = route.query.redirect
  const resolved = typeof destination === 'string' && destination.startsWith('/')
    && !destination.startsWith('//') ? router.resolve(destination) : null
  await router.replace(resolved?.meta.requiresListAccount ? resolved.fullPath : { name: 'MyList' })
}

async function submit() {
  if (busy.value) return
  error.value = ''
  busy.value = true
  try {
    if (!sessionRetry.value) {
      const account = await caseRequest(registering.value ? '/account/register' : '/account/login', {
        method: 'POST', body: { email: email.value, password: password.value },
        signal: AbortSignal.timeout(25000),
      })
      pendingEmail.value = account.email
    }
    if (route.name === 'ListSignIn') await continueSignIn()
  } catch (failure) {
    error.value = failure.message
  } finally {
    busy.value = false
  }
}

function switchMode() {
  registering.value = !registering.value
  password.value = ''
  showPassword.value = false
  error.value = ''
  pendingEmail.value = ''
  sessionRetry.value = false
}

function restartSignIn() {
  sessionRetry.value = false
  error.value = ''
  pendingEmail.value = ''
}
</script>

<template>
  <Header />
  <main class="sign-in-page">
    <div class="sign-in-layout">
      <RouterLink class="sign-in-back" to="/find-bed">
        <span aria-hidden="true">←</span> Back to Find Care
      </RouterLink>

      <div class="sign-in-card">
        <section class="sign-in-panel" aria-labelledby="sign-in-title">
          <h1 id="sign-in-title">{{ heading }}</h1>
          <p v-if="route.query.passwordChanged" class="sign-in-hint" role="status">
            Password updated. Sign in with your new password.
          </p>
          <p v-if="route.query.api && !error" class="sign-in-error" role="status">
            My List is temporarily unavailable. Please try again.
          </p>
          <form class="sign-in-form" @submit.prevent="submit">
            <div v-if="!sessionRetry" class="sign-in-field">
              <label for="list-email">Email address</label>
              <input id="list-email" v-model="email" name="email" type="email" autocomplete="username"
                placeholder="you@example.com" maxlength="254" required />
            </div>
            <div v-if="!sessionRetry" class="sign-in-field">
              <label for="list-password">Password</label>
              <div class="sign-in-password">
                <input id="list-password" v-model="password" name="password" :type="showPassword ? 'text' : 'password'"
                  :autocomplete="registering ? 'new-password' : 'current-password'"
                  :aria-describedby="registering ? 'list-password-hint' : undefined"
                  :minlength="registering ? 15 : undefined" maxlength="128" required />
                <button type="button" class="sign-in-toggle" aria-controls="list-password"
                  :aria-label="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword">
                  {{ showPassword ? 'Hide' : 'Show' }}
                </button>
              </div>
              <p v-if="registering" id="list-password-hint" class="sign-in-hint">
                Use at least 15 characters and a password unique to CareLinked.
              </p>
              <RouterLink v-else class="sign-in-back" :to="{ name: 'ListForgotPassword' }">Forgot password?</RouterLink>
            </div>
            <p v-if="error" class="sign-in-error" role="alert">{{ error }}</p>
            <button class="sign-in-submit" type="submit" :disabled="busy">
              {{ sessionRetry ? (busy ? 'Checking session…' : 'Retry session check')
                : registering ? (busy ? 'Creating account…' : 'Create account') : (busy ? 'Signing in…' : 'Sign in') }}
            </button>
          </form>
          <div v-if="!sessionRetry" class="sign-in-switch">
            <span>{{ registering ? 'Already have an account?' : 'New to My List?' }}</span>
            <button type="button" :disabled="busy" @click="switchMode">
              {{ registering ? 'Sign in' : 'Create an account' }}
            </button>
          </div>
          <div v-else class="sign-in-switch">
            <button type="button" :disabled="busy" @click="restartSignIn">
              Return to sign in
            </button>
          </div>
        </section>

        <div class="sign-in-intro">
          <h2>Keep track of your care options</h2>
          <p>Save care facilities and keep your contact notes together.</p>
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped src="./listAccount.css"></style>
