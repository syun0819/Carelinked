# CareLinked Cloudflare Worker API

This Worker is a free-tier replacement for the retired DigitalOcean FastAPI demo backend.
It keeps the frontend-facing API paths compatible with the existing Vue app:

- `GET /api/v1/facilities/recommended`
- `GET /api/v1/facilities/search`
- `GET /api/v1/facilities/map`
- `GET /api/v1/facilities/:id`
- `GET /api/v1/facilities/:id/similar`
- `GET /api/v1/search/autocomplete`
- `POST /api/v1/waittime/estimate`
- basic heatmap endpoints used by the map overlays

Wrangler bundles the public catalogue CSVs from `ai+ml/data/raw` and the LGA boundaries
from `frontend/public/data`. The Worker and Vite use the same catalogue handler for
search, comparison, facility details and the map. Deploy from a checkout of the full repo.


## Star Ratings

The facility detail API includes the [October 2026 Star Ratings extract](https://www.health.gov.au/resources/publications/star-ratings-quarterly-data-extract-october-2026) from the Australian Government Department of Health, Disability and Ageing. The data was extracted on 13 October 2026. It represents that reporting period. View current ratings on [My Aged Care](https://www.myagedcare.gov.au/find-a-provider).

The import matches unique residential services by service name, suburb, and state or territory. This extract matched 2,461 of the 2,590 residential services in the catalogue. Of the matched services, 2,389 have an overall rating. Individual resident survey scores are calculated from published response percentages.

To regenerate the bundled JSON, download the quarterly workbook to `data/input/` and run the exporter from the repository root.

```sh
python data/data_pipelines/export_catalogue_ratings.py data/input/star-ratings-quarterly-data-extract-october-2026.xlsx
```

## Local Development

```bash
cd cloudflare-worker
npm install
npm run dev
```

Point the frontend at the local Worker:

```bash
cd ../frontend
echo VITE_API_BASE_URL=http://localhost:8787 > .env.local
npm run dev
```

## Deploy

```bash
cd cloudflare-worker
npm install
npx wrangler login
npm run deploy
```

After deploy, set the frontend production environment variable to your Worker URL:

```text
VITE_API_BASE_URL=https://carelinked-api.<your-cloudflare-subdomain>.workers.dev
```

Alternatively, if you route `carelinked.page/api/*` to this Worker in Cloudflare, leave `VITE_API_BASE_URL` empty and the frontend will call same-origin `/api/...`.
