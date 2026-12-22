import assert from 'node:assert/strict'
import test from 'node:test'
import { caseRequest } from '../src/services/casesApi.js'

test('a reset link removes its token from the URL and retains it only for the reset page', async t => {
  const state = { back: null }
  const replaceState = t.mock.fn()
  const previous = globalThis.window
  t.after(() => {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  })
  globalThis.window = {
    location: { pathname: '/my-list/reset-password', search: '', hash: '#token=sample%2Dtoken' },
    history: { state, replaceState },
  }
  const { accountLinkToken, clearAccountLink } = await import('../src/services/accountLink.js')
  assert.deepEqual(replaceState.mock.calls[0].arguments, [state, '', '/my-list/reset-password'])
  assert.equal(accountLinkToken('/my-list/verify-email'), null)
  assert.equal(accountLinkToken('/my-list/reset-password'), 'sample-token')
  clearAccountLink()
  assert.equal(accountLinkToken('/my-list/reset-password'), null)
})

test('account requests use Retry-After and accept an empty recovery acknowledgement', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, {
    status: 429, headers: { 'Retry-After': '23' },
  }))
  await assert.rejects(caseRequest('/account/login', { method: 'POST' }), {
    status: 429, message: 'Too many attempts. Try again in 23 seconds.',
  })
  fetch.mock.mockImplementation(async () => new Response(null, { status: 202 }))
  assert.equal(await caseRequest('/account/forgot-password', { method: 'POST' }), undefined)
})
