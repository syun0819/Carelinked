# CareLinked public API

The Cloudflare Worker serves facility search, map data, details, autocomplete, and wait-time estimates. The public Vercel site handles catalogue requests with its own function and forwards other public API calls to the Worker.

Both paths use [`src/catalogue-api.js`](src/catalogue-api.js). The Worker bundles the catalogue CSVs from `ai+ml/data/raw` and council boundaries from `frontend/public/data`. Run it from a checkout of the full repository.

## Run the Worker locally

```sh
cd cloudflare-worker
npm ci
npm run dev
```

The frontend can run on its own with Vite's bundled catalogue. To test it against the local Worker, add this to `frontend/.env.local` and restart the frontend:

```dotenv
VITE_API_BASE_URL=http://localhost:8787
```

## Deploy the Worker

From `cloudflare-worker/`, install the locked dependencies with `npm ci`, sign in with `npx wrangler login`, and run `npm run deploy`. The public site's routing is set in [`frontend/vercel.ts`](../frontend/vercel.ts). For a separate frontend deployment that calls your Worker directly, set `VITE_API_BASE_URL` to your Worker URL.

For the account and saved-facility API, see the [My List setup](../case-management/README.md).
