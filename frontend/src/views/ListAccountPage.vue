<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Header from '../components/layout/Header.vue'
import { accountLinkToken, clearAccountLink } from '../services/accountLink'
import { caseRequest } from '../services/casesApi'
import { useListAccountStore } from '../stores/listAccountStore'

const route = useRoute()
const router = useRouter()
const listAccount = useListAccountStore()
const email = ref('')
const currentPassword = ref('')
const newPassword = ref('')
const confirmation = ref('')
const busy = ref(false)
const error = ref('')
const notice = ref('')

const settings = computed(() => route.name === 'ListAccount')
const forgot = computed(() => route.name === 'ListForgotPassword')
const verifying = computed(() => route.name === 'ListVerifyEmail')
const token = computed(() => accountLinkToken(route.path))
const title = computed(() => settings.value ? 'Account settings' : forgot.value ? 'Forgot your password?'
  : verifying.value ? 'Verify your email' : 'Reset your password')

watch(() => route.name, () => {
  currentPassword.value = ''
  newPassword.value = ''
  confirmation.value = ''
  error.value = ''
  notice.value = ''
})

async function perform(action) {
  if (busy.value) return
  const page = route.name
  error.value = ''
  notice.value = ''
  busy.value = true
  try {
    const message = await action()
    if (route.name === page && message) notice.value = message
  } catch (failure) {
    if (route.name !== page) return
    if (failure.status === 401 && route.meta.requiresListAccount) {
      listAccount.setAccount(null)
      await router.replace({ name: 'ListSignIn', query: { redirect: route.fullPath } })
      return
    }
    error.value = failure.message
  } finally {
    busy.value = false
  }
}

function post(path, body) {
  return caseRequest(path, { method: 'POST', body, signal: AbortSignal.timeout(20000) })
}

function sendVerification() {
  return perform(async () => {
    await post('/account/send-verification')
    return 'Check your inbox for the verification link. It may take a moment to arrive.'
  })
}

function requestReset() {
  return perform(async () => {
    await post('/account/forgot-password', { email: email.value })
    return 'If the address belongs to a verified account, a password reset link will be sent.'
  })
}

function verifyEmail() {
  return perform(async () => {
    await post('/account/verify-email', { token: token.value })
    clearAccountLink()
    if (listAccount.account) listAccount.setAccount({ ...listAccount.account, emailVerified: true })
    if (route.name === 'ListVerifyEmail') await router.replace({ name: 'ListAccount' })
  })
}

function updatePassword() {
  return perform(async () => {
    const changing = settings.value
    const page = route.name
    if (newPassword.value !== confirmation.value) throw new Error('The new passwords do not match.')
    await post(changing ? '/account/change-password' : '/account/reset-password', {
      newPassword: newPassword.value,
      ...(changing ? { currentPassword: currentPassword.value } : { token: token.value }),
    })
    clearAccountLink()
    listAccount.setAccount(null)
    if (route.name === page || route.meta.requiresListAccount) {
      await router.replace({ name: 'ListSignIn', query: { passwordChanged: 'true' } })
    }
  })
}
</script>

<template>
  <Header />
  <main class="sign-in-page">
    <div class="sign-in-layout account-settings-layout">
      <RouterLink class="sign-in-back" :to="{ name: route.meta.requiresListAccount ? 'MyList' : 'ListSignIn' }">
        {{ route.meta.requiresListAccount ? 'Back to My List' : 'Back to sign in' }}
      </RouterLink>
      <section class="sign-in-card account-settings-card" aria-labelledby="account-title">
        <div class="sign-in-panel">
          <h1 id="account-title">{{ title }}</h1>
          <p v-if="error" class="sign-in-error" role="alert">{{ error }}</p>
          <p v-if="notice" class="sign-in-hint account-feedback" role="status">{{ notice }}</p>

          <section v-if="settings" class="account-email-settings" aria-labelledby="account-email-title">
            <h2 id="account-email-title">Email address</h2>
            <p class="account-address">{{ listAccount.account?.email }}</p>
            <p v-if="listAccount.account?.emailVerified" class="sign-in-hint">Email verified.</p>
            <template v-else-if="listAccount.account?.emailAvailable">
              <p class="sign-in-hint">Verify your email so you can reset your password if you forget it.</p>
              <button class="sign-in-secondary" type="button" :disabled="busy" @click="sendVerification">
                Send verification email
              </button>
            </template>
            <p v-else class="sign-in-hint">Email verification is currently unavailable.</p>
          </section>

          <form v-if="forgot" class="sign-in-form" @submit.prevent="requestReset">
            <div class="sign-in-field">
              <label for="recovery-email">Email address</label>
              <input id="recovery-email" v-model="email" type="email" autocomplete="username" name="email"
                maxlength="254" required />
            </div>
            <button type="submit" class="sign-in-submit" :disabled="busy">
              {{ busy ? 'Requesting link…' : 'Send reset link' }}
            </button>
          </form>

          <template v-else-if="verifying">
            <template v-if="token">
              <p class="sign-in-hint account-address">Signed in as {{ listAccount.account?.email }}.</p>
              <button class="sign-in-submit" type="button" :disabled="busy" @click="verifyEmail">
                {{ busy ? 'Verifying…' : 'Verify email' }}
              </button>
            </template>
            <p v-else class="sign-in-hint">
              Open the verification link from your email.
              <RouterLink :to="{ name: 'ListAccount' }">Request a new verification email</RouterLink>
            </p>
          </template>

          <form v-else-if="settings || token" class="sign-in-form" @submit.prevent="updatePassword">
            <h2 v-if="settings">Change password</h2>
            <div v-if="settings" class="sign-in-field">
              <label for="current-password">Current password</label>
              <input id="current-password" v-model="currentPassword" name="current-password" type="password"
                autocomplete="current-password" maxlength="128" required />
            </div>
            <div class="sign-in-field">
              <label for="new-password">New password</label>
              <input id="new-password" v-model="newPassword" name="new-password" type="password"
                autocomplete="new-password" aria-describedby="new-password-hint" minlength="15" maxlength="128" required />
              <p id="new-password-hint" class="sign-in-hint">
                Use at least 15 characters and a password unique to CareLinked.
              </p>
            </div>
            <div class="sign-in-field">
              <label for="confirm-password">Confirm new password</label>
              <input id="confirm-password" v-model="confirmation" name="confirm-password" type="password"
                autocomplete="new-password" maxlength="128" required />
            </div>
            <p class="sign-in-hint">Updating your password signs you out on all devices.</p>
            <button type="submit" class="sign-in-submit" :disabled="busy">
              {{ busy ? 'Saving password…' : 'Save new password' }}
            </button>
            <RouterLink v-if="!settings && error" class="sign-in-back" :to="{ name: 'ListForgotPassword' }">
              Request a new reset link
            </RouterLink>
          </form>
          <p v-else class="sign-in-hint">
            Open the reset link from your email.
            <RouterLink :to="{ name: 'ListForgotPassword' }">Request a new reset link</RouterLink>
          </p>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped src="./listAccount.css"></style>
