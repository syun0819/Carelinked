import assert from 'node:assert/strict'
import { mkdtemp, rm, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { startApi } from './api-test-host.mjs'

test('case requirements, shortlist, contact history and persistence', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'carelinked-cases-'))
  const database = join(directory, 'workflow.db')
  let server
  try {
    const configuration = { CaseManagement__Mode: 'Local', CaseManagement__DatabasePath: database }
    server = await startApi(configuration)
    let cookie = ''
    const primaryAccount = { email: 'family@example.test', password: 'example-only-password' }

    function headers(method, body, session = cookie) {
      return {
        ...(session ? { Cookie: session } : {}),
        ...(method === 'GET' ? {} : { 'X-Carelinked-Request': 'my-list' }),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      }
    }

    async function request(path, status = 200, method = 'GET', body, session = cookie) {
      const response = await fetch(`${server.origin}/case-api${path}`, {
        method,
        headers: headers(method, body, session),
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(5000),
      })
      const text = await response.text()
      assert.equal(response.status, status, `${method} ${path}: ${text}`)
      const newCookie = response.headers.get('set-cookie')
      if (newCookie) cookie = newCookie.split(';', 1)[0]
      return text ? JSON.parse(text) : undefined
    }

    await request('/my-list', 401)
    await request('/cases', 401)
    assert.equal((await request('/account/register', 200, 'POST', primaryAccount)).email, primaryAccount.email)
    assert.equal((await request('/account/session')).email, primaryAccount.email)
    const firstCookie = cookie

    const sampleFacility = { facilityKey: '4', name: 'Adelaide Community Support', address: 'Adelaide', careType: 'Home Care' }
    const csrfDenied = await fetch(`${server.origin}/case-api/my-list`, {
      method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(sampleFacility),
    })
    assert.equal(csrfDenied.status, 403)
    await request('/my-list', 204, 'POST', sampleFacility)
    await request('/my-list', 204, 'POST', sampleFacility)
    const savedItems = await request('/my-list')
    assert.equal(savedItems.length, 1)
    const saved = savedItems[0]
    const savedPath = `/my-list/${saved.id}`
    const followUpOn = '2027-01-15'
    await request(savedPath, 204, 'PATCH', { status: 'awaiting_reply', note: 'Called reception.', version: saved.version, followUpOn })
    const scheduled = (await request('/my-list'))[0]
    assert.equal(scheduled.followUpOn, followUpOn)
    assert.equal(scheduled.contacts[0].followUpOn, followUpOn)
    assert.equal(scheduled.contacts[0].note, 'Called reception.')
    await request(savedPath, 204, 'PATCH', { status: 'awaiting_reply', version: scheduled.version })
    assert.equal((await request('/my-list'))[0].followUpOn, followUpOn)
    const secondaryAccount = { email: 'another@example.test', password: 'another-example-password' }
    await request('/account/register', 200, 'POST', secondaryAccount, '')
    const secondCookie = cookie
    assert.deepEqual(await request('/my-list'), [])
    assert.deepEqual(await request('/cases'), [])
    await request(savedPath, 404, 'PATCH', { status: 'awaiting_reply', note: 'Wrong owner.', version: 2 })
    await request(savedPath, 404, 'DELETE')
    cookie = firstCookie

    const options = await request('/options')
    assert.equal(options.defaultArea.label, 'Box Hill, VIC 3128')
    const areas = await request('/areas?q=Box%20Hill')
    assert.ok(areas.some(area => area.label === 'Box Hill, NSW 2765'))
    assert.equal((await request('/cases')).length, 5)

    const requirements = { areaId: options.defaultArea.id, careType: 'Residential', radiusKm: 5, status: 'active' }
    await request('/cases', 400, 'POST', { ...requirements, areaId: -1 })
    const created = await request('/cases', 201, 'POST', requirements)
    const path = `/cases/${created.id}`
    await request(path, 404, 'GET', undefined, secondCookie)
    await request(`${path}/recommendations`, 404, 'GET', undefined, secondCookie)
    await request(path, 404, 'PUT', { ...requirements, version: 2 }, secondCookie)
    let detail = await request(path)
    const originalVersion = detail.version
    const nearby = await request(`${path}/recommendations`)
    assert.equal(nearby.total, 27)
    assert.ok(nearby.results.every(item => item.careType === 'Residential' && item.distanceKm <= 5))
    assert.ok(nearby.results.every((item, index, all) => !index || item.distanceKm >= all[index - 1].distanceKm))

    await request(path, 204, 'PUT', { ...requirements, radiusKm: 10, version: detail.version })
    const wider = await request(`${path}/recommendations`)
    const outside = wider.results.find(item => item.distanceKm > 5)
    assert.ok(outside)
    detail = await request(path)
    await request(path, 409, 'PUT', { ...requirements, version: originalVersion })
    await request(path, 204, 'PUT', { ...requirements, version: detail.version })
    detail = await request(path)
    await request(`${path}/facilities/${outside.id}`, 400, 'POST', { version: detail.version })

    const [first, second] = nearby.results
    const profile = await request(`/facilities/${first.id}`)
    assert.equal(profile.id, first.id)
    assert.equal(profile.service_name, first.name)
    assert.equal(profile.care_type, first.careType)
    assert.ok(profile.physical_address)
    await request('/facilities/00000000-0000-0000-0000-000000000000', 404)
    const firstPath = `${path}/facilities/${first.id}`
    const secondPath = `${path}/facilities/${second.id}`
    const concurrentWrites = await Promise.all(
      [firstPath, firstPath].map(url => fetch(`${server.origin}/case-api${url}`, {
        method: 'POST', headers: headers('POST', { version: detail.version }),
        body: JSON.stringify({ version: detail.version }), signal: AbortSignal.timeout(5000),
      })),
    )
    assert.deepEqual(concurrentWrites.map(response => response.status).sort(), [204, 409])
    await Promise.all(concurrentWrites.map(response => response.text()))
    detail = await request(path)
    await request(firstPath, 409, 'POST', { version: detail.version })
    await request(secondPath, 204, 'POST', { version: detail.version })
    detail = await request(path)
    await request(firstPath, 400, 'PATCH', { status: 'replied', note: '  ', version: detail.version })
    await request(firstPath, 204, 'PATCH', { status: 'replied', note: 'No available places.', version: detail.version })
    detail = await request(path)
    await request(secondPath, 204, 'PATCH', { status: 'awaiting_reply', version: detail.version })
    detail = await request(path)
    assert.equal(detail.status, 'active')
    assert.deepEqual(detail.facilities.map(item => item.contactStatus), ['replied', 'awaiting_reply'])
    assert.equal(detail.activities.filter(item => item.action === 'Facility shortlisted').length, 2)
    assert.equal(detail.activities.filter(item => item.action === 'Contact updated').length, 2)
    assert.equal((await request(`${path}/recommendations`)).results.filter(item => item.shortlisted).length, 2)

    await request(path, 204, 'PUT', { ...requirements, status: 'closed', version: detail.version })
    await request(secondPath, 409, 'PATCH', { status: 'replied', note: 'Followed up.', version: detail.version + 1 })
    await server.stop()
    server = await startApi(configuration)
    await request('/account/login', 401, 'POST', { ...primaryAccount, password: 'incorrect-password' }, '')
    await request('/account/login', 200, 'POST', primaryAccount, '')
    const savedAfterRestart = (await request('/my-list'))[0]
    assert.equal(savedAfterRestart.contacts[0].note, 'Called reception.')
    assert.equal(savedAfterRestart.followUpOn, followUpOn)
    await request(savedPath, 204, 'PATCH', { status: 'awaiting_reply', version: savedAfterRestart.version, followUpOn: null })
    const cleared = (await request('/my-list'))[0]
    assert.equal(cleared.followUpOn, null)
    assert.equal(cleared.contacts[1].followUpOn, followUpOn)
    const persisted = await request(path)
    assert.equal(persisted.status, 'closed')
    assert.equal(persisted.facilities[0].latestNote, 'No available places.')
    assert.ok(persisted.activities.some(item => item.detail.endsWith('No available places.')))
    assert.equal((await request('/cases')).length, 6)
    await request(path, 204, 'PUT', { ...requirements, version: persisted.version })
    assert.equal((await request(path)).status, 'active')
    await request(savedPath, 204, 'DELETE')
    assert.deepEqual(await request('/my-list'), [])
    await request('/account/logout', 204, 'POST')
    await request('/my-list', 401, 'GET', undefined, '')
  } finally {
    await server?.stop()
    for (const suffix of ['', '-shm', '-wal', '-journal']) {
      await rm(database + suffix, { force: true })
    }
    await rmdir(directory)
  }
})
