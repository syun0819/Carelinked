import { createLocalMapApi } from '../local-map-data.js'
import worker from '../../cloudflare-worker/src/index.js'

let catalogueApi

export default {
  async fetch(request) {
    const url = new URL(request.url)
    if (url.hostname !== 'carelinked-one.vercel.app') {
      return Response.json({ detail: 'Not found.' }, { status: 404 })
    }
    if (request.method !== 'GET') {
      return Response.json({ detail: 'Method not allowed.' }, { status: 405, headers: { Allow: 'GET' } })
    }

    if (!url.pathname.startsWith('/api/v1/')) {
      const route = url.searchParams.get('catalogueRoute')
      if (!route || !/^(facilities|search|heatmap)\/[\w/-]+$/.test(route)) {
        return Response.json({ detail: 'Not found.' }, { status: 404 })
      }
      url.pathname = `/api/v1/${route}`
    }
    url.searchParams.delete('catalogueRoute')

    catalogueApi ??= createLocalMapApi()
    const incoming = new Request(url, request)
    const response = (await catalogueApi)(incoming) ?? await worker.fetch(incoming)
    if (response.ok) response.headers.set('Cache-Control', 'public, max-age=60, s-maxage=300')
    return response
  },
}
