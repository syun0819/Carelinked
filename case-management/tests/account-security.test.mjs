import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import test from 'node:test'
import { startApi } from './api-test-host.mjs'

test('verified recovery, password rotation and login limits', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'carelinked-accounts-'))
  const outbox = join(directory, 'mail')
  let api
  try {
    api = await startApi({
      CaseManagement__Mode: 'Local',
      CaseManagement__DatabasePath: join(directory, 'cases.db'),
      ASPNETCORE_ENVIRONMENT: 'Development',
      DOTNET_ENVIRONMENT: 'Development',
      AccountMail__PublicOrigin: 'http://localhost:5173',
      AccountMail__DevelopmentOutbox: outbox,
    })

    async function request(path, expected, { body, cookie, method = 'POST' } = {}) {
      const response = await fetch(`${api.origin}/case-api/account${path}`, {
        method,
        headers: {
          ...(method === 'POST' ? { 'X-Carelinked-Request': 'my-list' } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10000),
      })
      assert.equal(response.status, expected, `${method} ${path}`)
      return response
    }

    const getCookie = response => response.headers.get('set-cookie').split(';', 1)[0]
    const session = (cookie, status = 200) => request('/session', status, { method: 'GET', cookie })
    const credentials = { email: 'account-security@example.test', password: 'local-workflow-only-passphrase' }

    await request('/register', 400, { body: { ...credentials, password: '123456789012345' } })
    await request('/register', 400, { body: { ...credentials, password: 'short-password' } })
    const initial = getCookie(await request('/register', 200, { body: credentials }))
    assert.equal((await (await session(initial)).json()).emailVerified, false)
    await request('/forgot-password', 202, { body: { email: 'not-registered@example.test' } })
    await request('/forgot-password', 202, { body: { email: credentials.email } })
    await request('/send-verification', 202, { cookie: initial })
    const verification = await mailToken('/my-list/verify-email')
    await request('/verify-email', 401, { body: { token: verification } })
    await request('/verify-email', 204, { cookie: initial, body: { token: verification } })
    await request('/verify-email', 400, { cookie: initial, body: { token: verification } })
    assert.equal((await (await session(initial)).json()).emailVerified, true)

    const sibling = getCookie(await request('/login', 200, { body: credentials }))
    const changed = 'different-local-test-passphrase'
    await request('/change-password', 400, { cookie: initial, body: {
      currentPassword: 'incorrect current password', newPassword: changed,
    } })
    await request('/change-password', 204, { cookie: initial, body: {
      currentPassword: credentials.password, newPassword: changed,
    } })
    await session(initial, 401)
    await session(sibling, 401)
    await request('/login', 401, { body: credentials })
    const beforeReset = getCookie(await request('/login', 200, { body: { ...credentials, password: changed } }))

    await request('/forgot-password', 202, { body: { email: credentials.email } })
    const reset = await mailToken('/my-list/reset-password')
    const newPassword = 'new-recovery-workflow-passphrase'
    await request('/reset-password', 400, { body: { token: verification, newPassword } })
    await request('/reset-password', 204, { body: { token: reset, newPassword } })
    await request('/reset-password', 400, { body: { token: reset, newPassword } })
    await session(beforeReset, 401)
    await session(getCookie(await request('/login', 200, { body: { ...credentials, password: newPassword } })))

    for (let attempt = 0; attempt < 8; attempt++) {
      await request('/login', 401, { body: { ...credentials, password: changed } })
    }
    const limited = await request('/login', 429, { body: { ...credentials, password: newPassword } })
    assert.ok(Number(limited.headers.get('retry-after')) > 0)
    const other = { email: 'other-account@example.test', password: newPassword }
    await request('/register', 200, { body: other })
    await request('/login', 200, { body: other })
  } finally {
    await api?.stop()
    await rm(directory, { recursive: true, force: true })
  }

  async function mailToken(path) {
    for (let attempt = 0; attempt < 100; attempt++) {
      const files = await readdir(outbox).catch(error => {
        if (error.code !== 'ENOENT') throw error
        return []
      })
      for (const file of files) {
        const message = await readFile(join(outbox, file), 'utf8')
        const link = message.split('\n').find(line => line.includes(`${path}#token=`))
        if (link) return new URLSearchParams(new URL(link).hash.slice(1)).get('token')
      }
      await setTimeout(50)
    }
    assert.fail(`No account email received for ${path}`)
  }
})
