<script setup>
import { computed, ref } from 'vue'
import Header from '../components/layout/Header.vue'
import FooterSection from '../components/layout/FooterSection.vue'

const reportUrl = 'https://www.aihw.gov.au/reports/aged-care/aged-care-services-access/contents/people-approved-for-a-home-care-package-in-2019-20'
const benchmarks = [
  { id: 'residential', label: 'Permanent residential aged care only', days: 41 },
  { id: 'home', label: 'Home care package only', days: 249 },
  { id: 'both', label: 'Home care package and permanent residential aged care', days: 267 },
]

const selected = ref(benchmarks[0].id)
const benchmark = computed(() => benchmarks.find(item => item.id === selected.value))
</script>

<template>
  <div class="wait-page">
    <Header />

    <main class="wait-main page-animate">
      <header class="wait-intro">
        <h1>Aged Care Wait Time Benchmarks</h1>
        <p>See how long people in an Australian study took to receive the care they were approved for.</p>
      </header>

      <div class="wait-grid">
        <section class="wait-card benchmark-card" aria-labelledby="wait-result-title">
          <label for="approved-care">Choose an approved care type</label>
          <select id="approved-care" v-model="selected">
            <option v-for="item in benchmarks" :key="item.id" :value="item.id">{{ item.label }}</option>
          </select>

          <div class="benchmark-result" aria-live="polite" aria-atomic="true">
            <h2 id="wait-result-title">Historical median</h2>
            <p class="benchmark-value"><strong>{{ benchmark.days }}</strong> days</p>
            <p>{{ benchmark.label }}</p>
          </div>
        </section>

        <section class="wait-card wait-context" aria-labelledby="wait-context-title">
          <h2 id="wait-context-title">What this figure means</h2>
          <p>AIHW measured the time from approval to receiving care at the approved level. The study followed people approved in 2019–20 through June 2022.</p>
          <p>Your own wait can vary. Ask your provider about current vacancies and their waiting list.</p>
          <a :href="reportUrl" target="_blank" rel="noreferrer">Read the AIHW report</a>
        </section>
      </div>

      <RouterLink class="find-care-link" to="/find-bed">Find aged care</RouterLink>
    </main>

    <FooterSection />
  </div>
</template>

<style scoped>
.wait-page {
  min-height: 100svh;
  background: var(--bg);
}

.wait-main {
  width: min(100%, 62rem);
  margin-inline: auto;
  padding: 7.5rem 1.5rem 3.5rem;
}

.wait-intro {
  margin: 0 auto 2rem;
  max-width: 37rem;
}

.wait-intro h1 {
  margin: 0 0 .65rem;
  font-size: clamp(2rem, 4.5vw, 3.05rem);
  font-weight: 800;
  line-height: 1.12;
}

.wait-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  text-align: left;
}

.wait-card {
  padding: clamp(1.25rem, 3.5vw, 2rem);
  border: 1px solid #d7e2dc;
  border-radius: 1rem;
  background: #fff;
  color: #42574f;
}

.benchmark-card {
  background: #edf3ed;
}

.benchmark-card label {
  display: block;
  color: #22332e;
  font-weight: 800;
}

.benchmark-card select {
  width: 100%;
  margin-top: .4rem;
  padding: .65rem .75rem;
  border: 1px solid #899d92;
  border-radius: .55rem;
  background: #fff;
  color: #22332e;
}

.benchmark-result {
  margin-top: 1.4rem;
}

.benchmark-result h2,
.wait-context h2 {
  margin: 0 0 .45rem;
  font-size: 1.15rem;
  font-weight: 800;
}

.benchmark-value {
  margin: 0 0 .35rem;
  color: #225b46;
}

.benchmark-value strong {
  font-size: clamp(2.75rem, 6vw, 4rem);
  line-height: 1.05;
}

.wait-context p {
  margin-bottom: .85rem;
}

.wait-context a {
  color: #225b46;
  font-weight: 750;
  text-underline-offset: .18em;
}

.find-care-link {
  display: inline-block;
  margin-top: 1.5rem;
  padding: .65rem 1rem;
  border-radius: .55rem;
  background: #245943;
  color: #fff;
  font-weight: 800;
  text-decoration: none;
}

.find-care-link:hover {
  background: #173f31;
}

@media (max-width: 680px) {
  .wait-main {
    padding: 6rem 1rem 2.5rem;
  }

  .wait-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
