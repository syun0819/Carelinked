<template>
  <header class="header">
    <router-link to="/" class="logo">
      <img :src="logo" alt="CareLinked logo" class="logo-img" />
      <div class="logo-text">
        <div class="brand">CareLinked</div>
        <div class="sub">AUSTRALIA</div>
      </div>
    </router-link>

    <div class="header-actions">
      <nav class="nav" aria-label="Main navigation">
        <router-link to="/find-bed" class="nav-item" :class="{ active: isListSearchActive }">
          Find Care
        </router-link>
        <router-link :to="{ path: '/find-bed', query: { view: 'map' } }" class="nav-item" :class="{ active: isMapSearchActive }">
          Map Search
        </router-link>
        <router-link to="/wait-estimator" class="nav-item" active-class="active">
          Wait Time Benchmarks
        </router-link>
        <router-link :to="compareDestination" class="nav-item nav-compare" active-class="active">
          Compare
          <span v-if="compareStore.count > 0" class="compare-badge">{{ compareStore.count }}</span>
        </router-link>
        <button class="nav-item nav-link-btn" @click="goToSection('#how-it-works')">
          How It Works
        </button>
      </nav>

      <button class="hamburger" type="button" :aria-expanded="menuOpen" aria-label="Menu" @click="toggleNavigation">
        <span></span>
        <span></span>
        <span></span>
      </button>

      <div v-if="myListEnabled" ref="accountArea" class="account-area"
        @focusout="onAccountFocusOut" @keydown.esc.stop.prevent="closeAccount(true)">
        <button ref="accountTrigger" class="account-trigger" type="button" :aria-expanded="accountOpen"
          aria-controls="account-menu" aria-label="Account" @click="toggleAccount">
          <svg viewBox="0 0 24 24" class="account-icon" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <circle cx="12" cy="8" r="3.1" />
            <path d="M5.5 20v-1a6.5 6.5 0 0 1 13 0v1" stroke-linecap="round" />
          </svg>
          <span class="account-label">Account</span>
          <svg viewBox="0 0 16 16" class="account-chevron" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
            <path d="m4 6 4 4 4-4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <div v-show="accountOpen" id="account-menu" class="account-menu">
          <p v-if="loadingAccount" class="account-message" role="status">Checking sign-in…</p>
          <template v-else-if="listAccount.account">
            <p class="account-email">{{ listAccount.account.email }}</p>
            <router-link class="account-item" :to="{ name: 'MyList' }" @click="closeAccount()">My List</router-link>
            <router-link class="account-item" :to="{ name: 'ListAccount' }" @click="closeAccount()">Account settings</router-link>
            <button class="account-item account-sign-out" type="button" :disabled="signingOut" @click="signOut">
              {{ signingOut ? 'Signing out…' : 'Sign out' }}
            </button>
          </template>
          <router-link v-else class="account-item" :to="{ name: 'ListSignIn' }" @click="closeAccount()">Sign in</router-link>
          <p v-if="accountError" class="account-message account-error" role="alert">{{ accountError }}</p>
        </div>
      </div>
    </div>

    <!-- Mobile drawer -->
    <div class="mobile-drawer" :class="{ open: menuOpen }">
      <div class="drawer-header">
        <span class="drawer-title">Menu</span>
        <button class="drawer-close" @click="menuOpen = false">✕</button>
      </div>
      <nav class="drawer-nav" aria-label="Mobile navigation">
        <router-link to="/find-bed" class="drawer-item" :class="{ active: isListSearchActive }" @click="menuOpen = false">Find Care</router-link>
        <router-link :to="{ path: '/find-bed', query: { view: 'map' } }" class="drawer-item" :class="{ active: isMapSearchActive }" @click="menuOpen = false">Map Search</router-link>
        <router-link to="/wait-estimator" class="drawer-item" @click="menuOpen = false">Wait Time Benchmarks</router-link>
        <router-link :to="compareDestination" class="drawer-item" @click="menuOpen = false">
          Compare
          <span v-if="compareStore.count > 0" class="compare-badge">{{ compareStore.count }}</span>
        </router-link>
        <button class="drawer-item drawer-btn" @click="goToSectionMobile('#how-it-works')">How It Works</button>
      </nav>
    </div>

    <!-- Overlay -->
    <div class="drawer-overlay" :class="{ open: menuOpen }" @click="menuOpen = false"></div>
  </header>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCompareStore } from '../../stores/compareStore'
import { useListAccountStore } from '../../stores/listAccountStore'
import { myListEnabled } from '../../constants/myListFeatures'

const router = useRouter()
const route = useRoute()
const menuOpen = ref(false)
const compareStore = useCompareStore()
const compareDestination = computed(() => ({
  path: '/compare',
  query: {
    mode: compareStore.isInitialSelectionFull ? 'results' : 'select',
    ...(route.name === 'MyList' ? { from: 'my-list' } : {}),
  },
}))
const listAccount = useListAccountStore()
const accountArea = ref(null)
const accountTrigger = ref(null)
const accountOpen = ref(false)
const loadingAccount = ref(false)
const signingOut = ref(false)
const accountError = ref('')

const isListSearchActive = computed(() => (
  route.path === '/find-bed' && route.query.view !== 'map'
))

const isMapSearchActive = computed(() => (
  route.path === '/find-bed' && route.query.view === 'map'
))

function closeAccount(restoreFocus = false) {
  if (!accountOpen.value) return
  accountOpen.value = false
  if (restoreFocus) accountTrigger.value?.focus()
}

async function toggleAccount() {
  if (accountOpen.value) {
    closeAccount()
    return
  }

  menuOpen.value = false
  accountOpen.value = true
  if (loadingAccount.value || signingOut.value) return
  loadingAccount.value = true
  accountError.value = ''
  try {
    await listAccount.refresh()
  } catch (error) {
    if (error.status !== 401) accountError.value = 'Could not check your account. Please try again.'
  } finally {
    loadingAccount.value = false
  }
}

async function signOut() {
  signingOut.value = true
  accountError.value = ''
  try {
    await listAccount.signOut()
    closeAccount(true)
    if (route.meta.requiresListAccount) await router.replace({ name: 'ListSignIn' })
  } catch {
    accountError.value = 'Could not sign out. Please try again.'
  } finally {
    signingOut.value = false
  }
}

function toggleNavigation() {
  closeAccount()
  menuOpen.value = !menuOpen.value
}

function onAccountFocusOut(event) {
  if (event.relatedTarget && !accountArea.value?.contains(event.relatedTarget)) closeAccount()
}

function onOutsidePointerDown(event) {
  if (!accountArea.value?.contains(event.target)) closeAccount()
}

if (myListEnabled) {
  onMounted(() => document.addEventListener('pointerdown', onOutsidePointerDown))
  onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutsidePointerDown))
  watch(() => route.fullPath, () => closeAccount())
}

function goToSection(hash) {
  router.push({ path: '/', hash })
}

function goToSectionMobile(hash) {
  menuOpen.value = false
  router.push({ path: '/', hash })
}
const logo = import.meta.env.BASE_URL + 'CareLinkLogo.png'
</script>

<style scoped>
.header {
  position: fixed;
  width: 100%;
  padding: 16px 80px;
  background: white;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-sizing: border-box;
  z-index: 3000;
  border-bottom: 1px solid #f0ece4;
}

.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  color: inherit;
}

.logo-img {
  width: 36px;
  height: 36px;
  object-fit: contain;
}

.logo-text {
  display: flex;
  flex-direction: column;
  line-height: 1;
}

.brand {
  font-weight: 700;
  font-size: 16px;
  color: #1f2d2a;
  font-family: var(--font-display);
}

.sub {
  font-size: 8px;
  color: #6f7f78;
  letter-spacing: 1px;
}

.nav {
  display: flex;
  align-items: center;
  gap: 32px;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 24px;
}

.account-area {
  position: relative;
}

.account-trigger {
  min-height: 38px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 11px;
  border: 1px solid #d7e2dc;
  border-radius: 999px;
  background: #fff;
  color: #2d6a5f;
  font: inherit;
  font-size: 14px;
  font-weight: 650;
  cursor: pointer;
}

.account-icon { width: 20px; height: 20px; }
.account-chevron { width: 13px; height: 13px; }

.account-trigger:hover,
.account-trigger[aria-expanded="true"],
.account-item:hover {
  background: #edf5f0;
}

.account-menu {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  z-index: 1;
  width: min(15rem, calc(100vw - 3rem));
  padding: 6px;
  border: 1px solid #d7e2dc;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 12px 28px rgb(31 45 42 / 12%);
}

.account-email, .account-message {
  margin: 0;
  padding: 9px 11px;
  color: #52675f;
  font-size: 13px;
  text-align: left;
  overflow-wrap: anywhere;
}

.account-email { font-weight: 650; }
.account-error { color: #812e2a; }

.account-item {
  display: block;
  width: 100%;
  padding: 9px 11px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #1f2d2a;
  font: inherit;
  font-size: 14px;
  font-weight: 650;
  text-decoration: none;
  text-align: left;
  cursor: pointer;
}

.account-sign-out { color: #812e2a; }
.account-item:disabled { opacity: .55; cursor: default; }
.account-trigger:focus-visible, .account-item:focus-visible { outline: 2px solid #2d6a5f; outline-offset: 1px; }

.nav-item {
  font-size: 15px;
  color: #2D6A5F;
  text-decoration: none;
  cursor: pointer;
  font-family: var(--font-sans);
  background: none;
  border: none;
  padding: 0;
  line-height: 1.2;
}

.nav-item.active {
  color: #1f2d2a;
  font-weight: 600;
}

.nav-link-btn:hover,
.nav-item:hover {
  color: #2f4e44;
}

.nav-compare {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.compare-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: #3d6b59;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}

/* Hamburger */
.hamburger {
  display: none;
  flex-direction: column;
  gap: 5px;
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;
  z-index: 1100;
}

.hamburger span {
  display: block;
  width: 24px;
  height: 2px;
  background: #1f2d2a;
  border-radius: 2px;
}

/* Mobile drawer */
.mobile-drawer {
  position: fixed;
  top: 0;
  right: -100%;
  width: 75%;
  max-width: 300px;
  height: 100vh;
  background: white;
  z-index: 1200;
  padding: 24px;
  box-sizing: border-box;
  transition: right 0.3s ease;
  box-shadow: -4px 0 20px rgba(0,0,0,0.1);
}

.mobile-drawer.open {
  right: 0;
}

.drawer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 32px;
}

.drawer-title {
  font-size: 18px;
  font-weight: 700;
  color: #1f2d2a;
  font-family: var(--font-display);
}

.drawer-close {
  background: none;
  border: none;
  font-size: 20px;
  cursor: pointer;
  color: #6f7f78;
  padding: 0;
}

.drawer-nav {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.drawer-item {
  display: block;
  padding: 14px 16px;
  font-size: 16px;
  font-weight: 500;
  color: #1f2d2a;
  text-decoration: none;
  border-radius: 10px;
  font-family: var(--font-sans);
  transition: background 0.2s;
  background: none;
  border: none;
  cursor: pointer;
  text-align: left;
  width: 100%;
}

.drawer-item:hover,
.drawer-item.active,
.drawer-item.router-link-active {
  background: #f0ece4;
  color: #2f4e44;
  font-weight: 600;
}

/* Overlay */
.drawer-overlay {
  display: none;
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.3);
  z-index: 1100;
}

.drawer-overlay.open {
  display: block;
}

@media (min-width: 961px) and (max-width: 1150px) {
  .header {
    padding-inline: 28px;
  }

  .nav {
    gap: 20px;
  }
}

/* Mobile breakpoint */
@media (max-width: 960px) {
  .header {
    padding: 16px 24px;
  }

  .nav {
    display: none;
  }

  .hamburger {
    display: flex;
  }

  .header-actions {
    gap: 12px;
  }

  .account-trigger {
    width: 38px;
    justify-content: center;
    padding: 0;
  }

  .account-label, .account-chevron {
    display: none;
  }
}
</style>
