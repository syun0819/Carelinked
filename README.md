# CareLinked

CareLinked helps people find and compare aged care services in Australia. The bundled catalogue contains 3,015 service records and supports search by location and care type, map browsing, and side-by-side comparisons.

[Browse aged care services](https://carelinked-one.vercel.app/find-bed) · [Open My List](https://carelinked-one.vercel.app/my-list) · [Try My List locally](#my-list)

## My contribution

CareLinked started as a team project at Monash University. I worked on the Vue frontend and connected the search, map, and comparison pages to the API.

After the course, I built **My List** so users could save facilities, track contact status, keep notes, and set follow-up dates. Its ASP.NET Core API uses EF Core and PostgreSQL in development and in the cloud. The HTTP integration tests check account isolation, sign-in across sessions, and persistence after an API restart.

[Saved facilities API](case-management/Features/SavedFacilities/SavedFacilities.cs) · [PostgreSQL workflow test](case-management/tests/online-workflow.test.mjs) · [GitHub Actions](.github/workflows/my-list.yml)

## Project structure

| What you want to find | Start here |
| --- | --- |
| Vue pages and page URLs | [Pages](frontend/src/views/) and [router](frontend/src/router/index.js) |
| Search, map, comparison, and facility detail UI | [Search](frontend/src/components/search/), [map](frontend/src/components/map/), [comparison](frontend/src/components/compare/), and [facility details](frontend/src/components/facility-detail/) |
| Service records, availability, map demand, and public API routes | [Shared catalogue](shared/catalogue/) and [public API checks](.github/workflows/public-catalogue.yml) |
| Published facility data, map boundaries, and Star Ratings | [Catalogue data and update instructions](data/) |
| My List accounts, saved facilities, and database migrations | [Features](case-management/Features/) and [persistence](case-management/Persistence/) |
| Deployment configuration | [Vercel](frontend/vercel.ts), [Cloudflare Worker](cloudflare-worker/wrangler.toml), [Render](render.yaml), and [local Compose](compose.yaml) |
| Original FastAPI, notebooks, and clustering work | [Course archive](legacy/) |

Vite, Vercel, and Cloudflare Workers use the same catalogue data and search logic. My List uses a separate ASP.NET Core API backed by PostgreSQL. See the [My List README](case-management/README.md) for database setup, the SQLite import, and integration tests.

## Run locally

### Find Care

Use Node.js 22.12 or later. Clone the full repository so Vite can load the catalogue data and shared API code.

```sh
git clone https://github.com/syun0819/Carelinked.git
cd Carelinked/frontend
npm ci
npm run dev
```

Open `/find-bed` at the URL Vite prints, usually `http://localhost:5173/find-bed`. Vite serves the public catalogue from the repository data.

### My List

Keep Vite running. With Docker and Compose available, start the API and PostgreSQL from the repository root in a second terminal.

```sh
docker compose up --build -d
```

Open `/my-list` at the Vite URL and create a test account. Then save a facility from Find Care, add a contact note, and set a follow-up date. Vite proxies `/case-api` to port 5080, and a local PostgreSQL volume keeps your list across container restarts.

[My List walkthrough](case-management/README.md#run-locally) · [Import a SQLite list](case-management/README.md#import-an-existing-sqlite-list) · [Set up a cloud preview](case-management/README.md#cloud-preview)

Availability and wait times are estimates. Confirm current availability directly with the provider.

## Contributing and license

Make changes on a branch and open a pull request into `main`.

The repository includes an [MIT license](LICENSE).
