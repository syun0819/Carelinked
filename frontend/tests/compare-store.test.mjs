import assert from 'node:assert/strict'
import test from 'node:test'
import { createPinia } from 'pinia'
import { useCompareStore } from '../src/stores/compareStore.js'

function useStorage(t, storage) {
  const property = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  t.after(() => {
    if (property) Object.defineProperty(globalThis, 'localStorage', property)
    else delete globalThis.localStorage
  })
}

test('a comparison can start after malformed JSON or an unexpected stored shape', t => {
  let saved = '{'
  useStorage(t, { getItem: () => saved, setItem: (_key, value) => { saved = value } })
  for (const invalid of ['{', 'null', '{"id":"facility"}']) {
    saved = invalid
    const store = useCompareStore(createPinia())
    assert.deepEqual(store.items, [])
    store.add('new', 'New facility')
    assert.deepEqual(JSON.parse(saved), [{ id: 'new', name: 'New facility' }])
  }
})

test('valid saved facilities survive alongside bad entries or duplicate IDs', t => {
  const saved = [null, { id: 'one', name: 'One' }, { id: 'one', name: 'Duplicate' }, { id: 'bad-name' },
    { id: 2, name: 'Two' }, { id: 'three', name: 'Three' }, { id: 'four', name: 'Four' }]
  useStorage(t, { getItem: () => JSON.stringify(saved) })
  const store = useCompareStore(createPinia())
  assert.deepEqual(store.facilityIds, ['one', 2, 'three'])
  assert.equal(store.isFull, true)
})

test('comparisons still work when browser storage is blocked', t => {
  function blocked() {
    throw new Error('Storage unavailable')
  }
  useStorage(t, { getItem: blocked, setItem: blocked })
  const store = useCompareStore(createPinia())
  store.add('one', 'One')
  assert.deepEqual(store.facilityIds, ['one'])
  store.remove('one')
  assert.equal(store.count, 0)
})
