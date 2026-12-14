import { loadCatalogueApi } from '../server/catalogue-data.js'
import { servePublicApi } from '../../shared/catalogue/public-api.mjs'

let catalogueApi

export default {
  async fetch(request) {
    const url = new URL(request.url)

    if (!url.pathname.startsWith('/api/v1/')) {
      const route = url.searchParams.get('catalogueRoute')
      if (!route || !/^[\w-]+(?:\/[\w-]+)*\/?$/.test(route)) {
        return Response.json({ detail: 'Not found.' }, { status: 404 })
      }
      url.pathname = `/api/v1/${route}`
    }
    url.searchParams.delete('catalogueRoute')

    catalogueApi ??= loadCatalogueApi()
    const incoming = new Request(url, request)
    const response = await servePublicApi(incoming, await catalogueApi)
    if (response.ok && request.method === 'GET') response.headers.set('Cache-Control', 'public, max-age=60, s-maxage=300')
    return response
  },
}
