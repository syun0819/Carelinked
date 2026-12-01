import { Readable } from 'node:stream'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

function localPublicApi() {
  async function mount(server) {
    const workerModule = new URL('../cloudflare-worker/src/index.js', import.meta.url)
    const { default: worker } = await import(workerModule.href)
    const localMapModule = new URL('./local-map-data.js', import.meta.url)
    const { createLocalMapApi } = await import(localMapModule.href)
    const localMapApi = await createLocalMapApi()

    server.middlewares.use(async (request, response, next) => {
      if (!request.url?.startsWith('/api/')) return next()

      try {
        const method = request.method ?? 'GET'
        const body = method === 'GET' || method === 'HEAD'
          ? {}
          : { body: Readable.toWeb(request), duplex: 'half' }
        const url = new URL(request.url, 'http://localhost')
        const incoming = new Request(url, { method, headers: request.headers, ...body })
        const result = localMapApi(incoming) ?? await worker.fetch(incoming)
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
