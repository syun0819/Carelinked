import { estimateWaitTime } from './wait-time-demo.mjs'

export async function servePublicApi(request, catalogue) {
  const path = new URL(request.url).pathname.replace(/\/$/, '')
  if (request.method === 'OPTIONS') return new Response(null)

  if (path === '/health' && request.method === 'GET') {
    return Response.json({ ok: true, service: 'carelinked-worker' })
  }
  if (path === '/api/v1/waittime/estimate' && request.method === 'POST') {
    return Response.json(await estimateWaitTime(request), { headers: { 'Cache-Control': 'no-store' } })
  }
  if (request.method !== 'GET') {
    const allow = path === '/api/v1/waittime/estimate' ? 'POST, OPTIONS' : 'GET, OPTIONS'
    return Response.json({ detail: 'Method not allowed.' }, { status: 405, headers: { Allow: allow } })
  }
  return catalogue(request) ?? Response.json({ detail: 'Not found.' }, { status: 404 })
}
