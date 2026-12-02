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
const showPassword = ref(false)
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
    const validDestination = typeof destination === 'string' && (
      destination.startsWith('/my-list?')
      || (searchProfilesEnabled && (destination === '/cases' || destination.startsWith('/cases/')))
    )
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
  showPassword.value = false
  error.value = ''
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
          <p v-if="route.query.api" class="sign-in-error" role="status">
            My List is temporarily unavailable. Please try again.
          </p>
          <form class="sign-in-form" @submit.prevent="submit">
            <div class="sign-in-field">
              <label for="list-email">Email address</label>
              <input id="list-email" v-model="email" name="email" type="email" autocomplete="username"
                placeholder="you@example.com" maxlength="254" required />
            </div>
            <div class="sign-in-field">
              <label for="list-password">Password</label>
              <div class="sign-in-password">
                <input id="list-password" v-model="password" name="password" :type="showPassword ? 'text' : 'password'"
                  :autocomplete="registering ? 'new-password' : 'current-password'"
                  :aria-describedby="registering ? 'list-password-hint' : undefined"
                  :minlength="registering ? 10 : undefined" maxlength="128" required />
                <button type="button" class="sign-in-toggle" aria-controls="list-password"
                  :aria-label="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword">
                  {{ showPassword ? 'Hide' : 'Show' }}
                </button>
              </div>
              <p v-if="registering" id="list-password-hint" class="sign-in-hint">
                Use at least 10 characters. {{ onlineMyList ? 'Use a test email for this demo.' : 'This is a local demo account.' }}
              </p>
            </div>
            <p v-if="error" class="sign-in-error" role="alert">{{ error }}</p>
            <button class="sign-in-submit" type="submit" :disabled="busy">
              {{ registering ? (busy ? 'Creating account…' : 'Create account') : (busy ? 'Signing in…' : 'Sign in') }}
            </button>
          </form>
          <div class="sign-in-switch">
            <span>{{ registering ? 'Already have an account?' : 'New to My List?' }}</span>
            <button type="button" :disabled="busy" @click="switchMode">
              {{ registering ? 'Sign in' : 'Create an account' }}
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

<style scoped>
.sign-in-page {
  flex: 1;
  display: grid;
  align-items: center;
  padding: 6rem 1.5rem 2.5rem;
  background: radial-gradient(ellipse at 85% 0%, #e8eee4, transparent 60%), #f7f4ee;
  color: #263c33;
  text-align: left;
}

.sign-in-layout {
  width: min(100%, 58rem);
  margin-inline: auto;
}

.sign-in-back {
  display: inline-flex;
  min-height: 2.5rem;
  align-items: center;
  gap: .5rem;
  margin-bottom: .6rem;
  color: #315c4b;
  font-size: .85rem;
  font-weight: 800;
  text-decoration: none;
}

.sign-in-card {
  display: grid;
  grid-template-columns: 1fr 1fr;
  min-height: 28rem;
  overflow: hidden;
  border: 1px solid #dbe3da;
  border-radius: 1.25rem;
  background: #fff;
  box-shadow: 0 18px 48px #253e2e16;
}

.sign-in-panel {
  align-self: center;
  min-width: 0;
  padding: clamp(1.5rem, 4vw, 3.25rem);
}

.sign-in-panel h1 {
  margin: 0 0 1.75rem;
  font-size: clamp(1.85rem, 3.6vw, 2.6rem);
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: -.04em;
}

.sign-in-form {
  display: grid;
  gap: 1.05rem;
}

.sign-in-field {
  display: grid;
  gap: .35rem;
}

.sign-in-field label {
  font-size: .875rem;
  font-weight: 800;
}

.sign-in-field input {
  width: 100%;
  min-height: 2.9rem;
  border: 1px solid #899d92;
  border-radius: .6rem;
  padding: .6rem .85rem;
  background: #fafbf9;
  color: #22332e;
  font-size: max(16px, .9rem);
}

.sign-in-field input::placeholder {
  color: #62766c;
}

.sign-in-field input:focus {
  border-color: #2a644e;
  outline: 2px solid #2a644e;
  outline-offset: -1px;
}

.sign-in-password {
  position: relative;
}

.sign-in-password input {
  padding-inline-end: 4.5rem;
}

.sign-in-toggle,
.sign-in-switch button {
  border: 0;
  border-radius: .3rem;
  background: transparent;
  color: #245943;
  cursor: pointer;
  font-size: .85rem;
  font-weight: 800;
}

.sign-in-toggle {
  position: absolute;
  inset-block: .2rem;
  inset-inline-end: .25rem;
  min-width: 3.75rem;
  padding: 0 .55rem;
}

.sign-in-toggle:hover {
  background: #eaf1eb;
}

.sign-in-hint,
.sign-in-error {
  margin: 0;
  font-size: .85rem;
  line-height: 1.45;
}

.sign-in-hint {
  color: #50665a;
}

.sign-in-error {
  padding: .65rem .8rem;
  border-radius: .55rem;
  background: #faece9;
  color: #812e2a;
  overflow-wrap: anywhere;
}

.sign-in-panel > .sign-in-error {
  margin-bottom: 1rem;
}

.sign-in-submit {
  min-height: 2.9rem;
  margin-top: .2rem;
  padding: .55rem .9rem;
  border: 0;
  border-radius: .6rem;
  background: #245943;
  color: #fff;
  cursor: pointer;
  font-weight: 800;
}

.sign-in-submit:hover:enabled {
  background: #173f31;
}

.sign-in-switch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0 .35rem;
  border-top: 1px solid #dde5dc;
  margin-top: 1.25rem;
  padding-top: .85rem;
  color: #50665a;
  font-size: .85rem;
}

.sign-in-switch button {
  min-height: 2rem;
  padding: .15rem .2rem;
  text-decoration: underline;
  text-underline-offset: .2em;
}

.sign-in-back:hover {
  text-decoration: underline;
  text-underline-offset: .2em;
}

.sign-in-card button:focus-visible,
.sign-in-back:focus-visible {
  outline: 2px solid #2a644e;
  outline-offset: 3px;
}

.sign-in-card button:disabled {
  opacity: .7;
  cursor: wait;
}

.sign-in-intro {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: clamp(1.5rem, 4vw, 2.75rem);
  background:
    linear-gradient(180deg, #142e2500 32%, #142e25ba 70%, #142e25 100%),
    #244b3b url('../assets/hero-aged-care.jpg') center 47% / cover no-repeat;
  color: #f5faf6;
}

.sign-in-intro h2 {
  max-width: 12ch;
  margin: 0 0 .65rem;
  color: inherit;
  font-size: clamp(1.65rem, 3.4vw, 2.6rem);
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: -.035em;
}

.sign-in-intro p {
  max-width: 30ch;
  line-height: 1.45;
}

@media (max-width: 700px) {
  .sign-in-page {
    align-items: start;
    padding: 5.5rem 1rem 2rem;
  }

  .sign-in-layout {
    max-width: 29rem;
  }

  .sign-in-card {
    grid-template-columns: minmax(0, 1fr);
    min-height: 0;
  }

  .sign-in-intro {
    padding: 1.25rem 1.5rem;
    background: #e7efe7;
    color: #263c33;
  }

  .sign-in-intro h2 {
    max-width: none;
    margin-bottom: .3rem;
    font-size: 1.1rem;
    letter-spacing: 0;
  }

  .sign-in-intro p {
    max-width: none;
    font-size: .875rem;
  }
}
</style>
