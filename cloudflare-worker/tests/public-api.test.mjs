import assert from 'node:assert/strict'
import test from 'node:test'
import { unstable_dev } from 'wrangler'
import vercel from '../../frontend/api/catalogue.js'

test('the Worker and Vercel return the same published catalogue', async t => {
  const worker = await unstable_dev('src/worker.js', {
    logLevel: 'error',
    experimental: { disableExperimentalWarning: true },
  })
  t.after(() => worker.stop())

  for (const path of [
    'facilities/search?limit=1',
    'facilities/search?care_type=Short-Term+Restorative+Care+(STRC)',
    'facilities/map?limit=3',
    'heatmap/lga-boundaries',
    'heatmap/demand',
    'heatmap/crime',
  ]) {
    const [actual, expected] = await Promise.all([
      worker.fetch(`/api/v1/${path}`),
      vercel.fetch(new Request(`http://localhost/api/v1/${path}`)),
    ])
    assert.equal(actual.status, 200, path)
    assert.equal(actual.status, expected.status, path)
    assert.equal(await actual.text(), await expected.text(), path)
  }
})
