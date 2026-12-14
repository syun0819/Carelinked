# CareLinked

CareLinked helps people find and compare aged care services in Australia. The bundled catalogue contains 3,015 service records and supports search by location and care type, map browsing, and side-by-side comparisons.

[Browse aged care services](https://carelinked-one.vercel.app/find-bed) · [Open My List](https://carelinked-one.vercel.app/my-list) · [Try My List locally](#my-list)

## My contribution

CareLinked started as a team project at Monash University. I worked on the Vue frontend and connected the search, map, and comparison pages to the API.

After the course, I built **My List** so users could save facilities, track contact status, keep notes, and set follow-up dates. Its ASP.NET Core API uses EF Core and PostgreSQL in development and in the cloud. The HTTP integration tests check account isolation, sign-in across sessions, and persistence after an API restart.

[Saved facilities API](case-management/SavedFacilities.cs) · [PostgreSQL workflow test](case-management/tests/online-workflow.test.mjs) · [GitHub Actions](.github/workflows/my-list.yml)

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

## How the site is set up

- [`frontend/`](frontend/) contains the Vue app and Vite development setup. On the public Vercel site, a Vercel function handles facilities, search, and heatmap routes. The remaining `/api/v1` routes go to Cloudflare Workers.
- [`cloudflare-worker/`](cloudflare-worker/) serves the public API on Cloudflare and contains the catalogue handler shared by Vite, Vercel, and the Worker.
- [`case-management/`](case-management/) contains the My List API, PostgreSQL migrations, and HTTP integration tests. The original SQLite course demo is available separately.
- [`ai+ml/data/raw/`](ai+ml/data/raw/) contains the CSV inputs used by the public catalogue.

Availability and wait times are estimates. Confirm current availability directly with the provider.

<details>
<summary>Original FastAPI service</summary>

The course-version Python API lives in [`backend/`](backend/). To run it separately, use Python 3.11 and create a `.env` file in `backend/` with `DB_HOST`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` for the project's PostgreSQL database. See the [database settings](backend/app/core/config.py) for port and SSL options.

```sh
cd backend
python -m venv .venv
```

Activate the virtual environment with `source .venv/bin/activate` on macOS or Linux, or `.\.venv\Scripts\Activate.ps1` in PowerShell. Then install the dependencies and start the API.

```sh
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

The API docs are at `http://localhost:8000/docs`.

</details>

## Contributing and license

Make changes on a branch and open a pull request into `main`.

The repository includes an [MIT license](LICENSE).
