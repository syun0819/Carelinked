import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { promisify } from 'node:util'
import { assembly, startApi } from './api-test-host.mjs'

const connection = process.env.CARELINKED_IMPORT_TEST_POSTGRES
const run = promisify(execFile)

test('SQLite import keeps accounts, follow-ups and history and rejects a second import', { skip: !connection }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'carelinked-import-'))
  const database = join(directory, 'my-list.db')
  const credentials = { email: 'import@example.test', password: 'example-only-password' }
  const postgres = { CaseManagement__Mode: 'Online', ConnectionStrings__Carelinked: connection }
  let server
  try {
    server = await startApi({ CaseManagement__Mode: 'Local', CaseManagement__DatabasePath: database })
    async function request(method, path, expectedStatus, body, cookie) {
      const response = await fetch(`${server.origin}/case-api${path}`, {
        method,
        headers: {
          'X-Carelinked-Request': 'my-list',
          ...(body && { 'Content-Type': 'application/json' }),
          ...(cookie && { Cookie: cookie }),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      })
      const content = await response.text()
      assert.equal(response.status, expectedStatus, content)
      return { content: content ? JSON.parse(content) : null, cookie: response.headers.get('set-cookie')?.split(';', 1)[0] }
    }

    const { cookie } = await request('POST', '/account/register', 200, credentials)
    await request('POST', '/my-list', 204, {
      facilityKey: '4', name: 'Example care provider', address: 'Adelaide', careType: 'Home Care',
    }, cookie)
    const { content: [original] } = await request('GET', '/my-list', 200, undefined, cookie)
    const note = 'Check back next month.'
    const followUpOn = '2027-01-15'
    await request('PATCH', `/my-list/${original.id}`, 204, { status: 'awaiting_reply', version: original.version, note, followUpOn }, cookie)
    await server.stop()
    server = undefined

    const backup = await readFile(database)
    const importDatabase = () => run('dotnet', [assembly, 'import-sqlite', database], {
      env: { ...process.env, ...postgres }, timeout: 30000,
    })
    const { stdout } = await importDatabase()
    assert.match(stdout, /Imported 1 accounts, 1 saved facilities, and 1 contact records/)
    await assert.rejects(importDatabase(), /Import requires an empty PostgreSQL My List database/)
    assert.deepEqual(await readFile(database), backup)

    server = await startApi(postgres)
    const login = await request('POST', '/account/login', 200, credentials)
    const { content: [saved] } = await request('GET', '/my-list', 200, undefined, login.cookie)
    assert.equal(saved.id, original.id)
    assert.equal(saved.followUpOn, followUpOn)
    assert.equal(saved.contacts[0].note, note)
    assert.equal(saved.contacts[0].followUpOn, followUpOn)
    assert.equal(saved.contacts.length, 1)
  } finally {
    await server?.stop()
    await rm(directory, { recursive: true, force: true })
  }
})
