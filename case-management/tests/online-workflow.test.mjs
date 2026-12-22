import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { startApi } from './api-test-host.mjs'

const connection = process.env.CARELINKED_TEST_POSTGRES

test('online My List persists across sessions, owners and API restarts', { skip: !connection }, async () => {
  const configuration = {
    ASPNETCORE_ENVIRONMENT: 'Production',
    DOTNET_ENVIRONMENT: 'Production',
    ConnectionStrings__Carelinked: connection,
  }
  let server = await startApi(configuration)
  try {
    async function request(path, status = 200, { method = 'GET', body, cookie } = {}) {
      const response = await fetch(server.origin + path, {
        method,
        headers: {
          ...(method === 'GET' ? {} : { 'X-Carelinked-Request': 'my-list' }),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(8000),
      })
      const text = await response.text()
      assert.equal(response.status, status, `${method} ${path}: ${text}`)
      return { body: text ? JSON.parse(text) : undefined, headers: response.headers }
    }

    async function signIn(action, credentials, status = 200) {
      const result = await request(`/case-api/account/${action}`, status, { method: 'POST', body: credentials })
      if (status !== 200) return
      const cookie = result.headers.get('set-cookie')
      assert.match(cookie, /; secure/i)
      assert.match(cookie, /; httponly/i)
      return cookie.split(';', 1)[0]
    }

    await request('/healthz')
    await request('/case-api/cases', 404)
    const unauthorized = await request('/case-api/my-list', 401)
    assert.match(unauthorized.headers.get('cache-control'), /no-store/)

    const identity = randomUUID()
    const first = { email: `primary-${identity}@example.test`, password: 'cloud-test-password-1' }
    const second = { email: `other-${identity}@example.test`, password: 'cloud-test-password-2' }
    const deviceOne = await signIn('register', first)
    await signIn('register', first, 409)
    const record = { facilityKey: '4', name: 'Adelaide Community Support', address: 'Adelaide', careType: 'Home Care' }
    const listPath = '/case-api/my-list'
    await request(listPath, 204, { method: 'POST', body: record, cookie: deviceOne })
    await request(listPath, 204, { method: 'POST', body: record, cookie: deviceOne })
    const list = await request(listPath, 200, { cookie: deviceOne })
    assert.equal(list.body.length, 1)
    const itemPath = `${listPath}/${list.body[0].id}`
    const followUpOn = '2027-01-15'
    await request(itemPath, 204, {
      method: 'PATCH', body: { status: 'replied', note: 'Example reply.', version: list.body[0].version, followUpOn }, cookie: deviceOne,
    })
    const deviceTwo = await signIn('login', first)
    const otherAccount = await signIn('register', second)
    assert.deepEqual((await request(listPath, 200, { cookie: otherAccount })).body, [])
    await request(itemPath, 404, { method: 'DELETE', cookie: otherAccount })
    assert.equal((await request(listPath, 200, { cookie: deviceTwo })).body[0].latestNote, 'Example reply.')
    assert.equal((await request(listPath, 200, { cookie: deviceTwo })).body[0].followUpOn, followUpOn)

    await server.stop()
    server = await startApi(configuration)
    const persisted = await request(listPath, 200, { cookie: deviceOne })
    assert.equal(persisted.body[0].contacts[0].note, 'Example reply.')
    assert.equal(persisted.body[0].contacts[0].followUpOn, followUpOn)
    await request(itemPath, 204, {
      method: 'PATCH', body: { status: 'replied', version: persisted.body[0].version, followUpOn: null }, cookie: deviceTwo,
    })
    assert.equal((await request(listPath, 200, { cookie: deviceOne })).body[0].followUpOn, null)

    const replacement = 'cloud-updated-test-password'
    await request('/case-api/account/change-password', 204, {
      method: 'POST', cookie: deviceOne, body: { currentPassword: first.password, newPassword: replacement },
    })
    await request('/case-api/account/session', 401, { cookie: deviceTwo })
    await signIn('login', first, 401)
    const updatedSession = await signIn('login', { ...first, password: replacement })
    await request(listPath, 200, { cookie: updatedSession })
  } finally {
    await server.stop()
  }
})
