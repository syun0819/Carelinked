import { createRouter, createWebHistory } from 'vue-router'
import Home from '../views/Home.vue'
import FindBedPage from '../views/FindBedPage.vue'
import FacilityDetailPage from '../views/FacilityDetailPage.vue'
import PasswordPage from '../views/PasswordPage.vue'
import WaitEstimatorPage from '../views/WaitEstimatorPage.vue'
import { useListAccountStore } from '../stores/listAccountStore'
import { myListEnabled, searchProfilesEnabled } from '../constants/myListFeatures'

const routes = [
  { path: '/', component: Home },
  { path: '/find-bed', component: FindBedPage},
  { path: '/wait-estimator', component: WaitEstimatorPage },
  {
    path: '/facility/:id',
    name: 'FacilityDetail',
    component: FacilityDetailPage,
    props: true
  },
  { path: '/password', component: PasswordPage },
  { path: '/compare', component: () => import('../views/ComparePage.vue') }
]

if (myListEnabled) {
  routes.push({
    path: '/my-list',
    name: 'MyList',
    component: () => import('../views/MyListPage.vue'),
    meta: { requiresListAccount: true },
  }, {
    path: '/my-list/sign-in',
    name: 'ListSignIn',
    component: () => import('../views/ListSignInPage.vue'),
  })
}

if (searchProfilesEnabled) {
  routes.push({
    path: '/cases/:caseId?',
    name: 'CaseManagement',
    component: () => import('../views/CaseManagementPage.vue'),
    meta: { requiresListAccount: true },
  }, {
    path: '/cases/:caseId/facilities/:id',
    name: 'CaseFacilityDetail',
    component: FacilityDetailPage,
    meta: { caseCatalog: true, requiresListAccount: true },
  })
}

function scrollToHashTarget(hash, behavior = 'auto') {
  const target = document.querySelector(hash)
  if (!target) return

  const top = target.getBoundingClientRect().top + window.scrollY - 110
  window.scrollTo({
    top,
    behavior
  })
}

function keepHashTargetAligned(hash) {
  const delays = [0, 100, 300, 700, 1200, 2000]

  delays.forEach((delay, index) => {
    setTimeout(() => {
      scrollToHashTarget(hash, index === delays.length - 1 ? 'smooth' : 'auto')
    }, delay)
  })
}

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (to.hash) {
      return false
    }
    return { top: 0, behavior: 'instant' }
  }
})

router.beforeEach(async to => {
  if (!to.meta.requiresListAccount) return
  try {
    if (!await useListAccountStore().refresh()) {
      return { name: 'ListSignIn', query: { redirect: to.fullPath } }
    }
  } catch (error) {
    return {
      name: 'ListSignIn',
      query: { redirect: to.fullPath, ...(error.status !== 401 ? { api: 'unavailable' } : {}) },
    }
  }
})

router.afterEach((to) => {
  if (to.hash) {
    keepHashTargetAligned(to.hash)
  }
})

export default router
