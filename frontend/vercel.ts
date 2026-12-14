const myListEnabled = process.env.VITE_MY_LIST_ENABLED === 'true'
const caseRewrites = []

if (myListEnabled) {
  const configuredOrigin = process.env.CARELINKED_CASE_API_ORIGIN
  if (!configuredOrigin) {
    throw new Error('CARELINKED_CASE_API_ORIGIN is required when My List is enabled.')
  }
  const origin = new URL(configuredOrigin)
  if (origin.protocol !== 'https:' || origin.username || origin.password
      || origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('CARELINKED_CASE_API_ORIGIN must be an HTTPS origin.')
  }
  caseRewrites.push({
    source: '/case-api/:path*',
    destination: `${origin.origin}/case-api/:path*`,
  })
}

export const config = {
    "rewrites": [
      ...caseRewrites,
      { "source": "/data/lga.geojson", "destination": "/api/catalogue?catalogueRoute=heatmap/lga-boundaries" },
      {
        "source": "/api/v1/:group(facilities|search|heatmap)/:path*",
        "destination": "/api/catalogue?catalogueRoute=:group/:path*"
      },
      {
        "source": "/api/v1/(.*)",
        "destination": "https://carelinked-api.carelinked-yujie.workers.dev/api/v1/$1"
      },
      { "source": "/(.*)", "destination": "/index.html" }
    ],
    "headers": [
      {
        "source": "/(.*)",
        "headers": [
          { "key": "X-Frame-Options", "value": "SAMEORIGIN" },
          { "key": "X-Content-Type-Options", "value": "nosniff" },
          { "key": "Strict-Transport-Security", "value": "max-age=63072000; includeSubDomains" },
          { "key": "Content-Security-Policy", "value": "default-src 'self'; script-src 'self' 'unsafe-inline' cdn.jsdelivr.net cdnjs.cloudflare.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' fonts.googleapis.com; font-src 'self' fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://carelinked-api.carelinked-yujie.workers.dev https://o4511408645734400.ingest.us.sentry.io https://o4511408645734400.ingest.sentry.io; worker-src 'self' blob:;" },
          { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" }
        ]
      }
    ]
  }
