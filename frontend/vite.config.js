import { Readable } from 'node:stream'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

function localPublicApi() {
  async function mount(server) {
    const workerModule = new URL('../cloudflare-worker/src/fallback-api.js', import.meta.url)
    const { default: worker } = await import(workerModule.href)
    const catalogueModule = new URL('./server/catalogue-data.js', import.meta.url)
    const { loadCatalogueApi } = await import(catalogueModule.href)
    const catalogueApi = await loadCatalogueApi()

    server.middlewares.use(async (request, response, next) => {
      if (!request.url?.startsWith('/api/') && !request.url?.startsWith('/data/lga.geojson')) return next()

      try {
        const url = new URL(request.url, 'http://localhost')
        if (url.pathname === '/data/lga.geojson') url.pathname = '/api/v1/heatmap/lga-boundaries'
        if (!url.pathname.startsWith('/api/')) return next()
        const method = request.method ?? 'GET'
        const body = method === 'GET' || method === 'HEAD'
          ? {}
          : { body: Readable.toWeb(request), duplex: 'half' }
        const incoming = new Request(url, { method, headers: request.headers, ...body })
        const result = catalogueApi(incoming) ?? await worker.fetch(incoming)
        response.writeHead(result.status, Object.fromEntries(result.headers))
        response.end(Buffer.from(await result.arrayBuffer()))
      } catch (error) {
        server.config.logger.error(error.message)
        if (!response.headersSent) response.writeHead(502, { 'Content-Type': 'application/json' })
        response.end(JSON.stringify({ detail: 'The local facility API could not complete this request.' }))
      }
    })
  }

  return { name: 'local-public-api', configureServer: mount, configurePreviewServer: mount }
}

export default defineConfig({
  plugins: [vue(), localPublicApi()],
  server: {
    proxy: {
      '/case-api': 'http://127.0.0.1:5080',
    },
  },
})
