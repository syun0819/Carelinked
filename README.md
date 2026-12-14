# CareLinked

CareLinked helps people search and compare aged care services in Australia. The public site has 3,015 service records that can be browsed by location and care type.

[Browse aged care services](https://carelinked-one.vercel.app/find-bed) · [Open My List](https://carelinked-one.vercel.app/my-list)

## My contribution

CareLinked started as a team project at Monash University. I worked on the Vue frontend and connected the search, map, and comparison pages to the API.

After the course, I built My List so users could save facilities, keep contact notes, and set follow-up dates. The API uses ASP.NET Core and EF Core, with SQLite locally and PostgreSQL in the cloud. I wrote HTTP tests to check that each account sees only its own list and that saved records survive an API restart.

[Local setup and tests](case-management/README.md) · [Saved facilities API](case-management/SavedFacilities.cs) · [Integration tests](case-management/tests)

## Run locally

Use Node.js 22.12 or later. Clone the full repository so Vite can load the catalogue data and shared API code.

```sh
git clone https://github.com/syun0819/Carelinked.git
cd Carelinked/frontend
npm ci
npm run dev
```

Open the URL printed by Vite and go to `/find-bed`. The dev server serves the public API from the bundled data. This flow needs only Node.js.

To use My List, also start its API from the repository root in a second terminal. This requires the .NET 10 SDK (or later) and the ASP.NET Core 10 runtime.

```sh
dotnet run --project case-management/Carelinked.Cases.csproj
```

Open `/my-list` on the Vite URL and create a local test account. Vite sends `/case-api` requests to port 5080. See [My List setup and tests](case-management/README.md) for the demo steps, integration tests, and PostgreSQL preview.

## How the site is set up

- [`frontend/`](frontend/) contains the Vue app, the catalogue data loader, and the Vercel routing. The public Vercel site serves catalogue requests through its own function and forwards other public API requests to Cloudflare Workers.
- [`cloudflare-worker/`](cloudflare-worker/) serves the public API on Cloudflare. See the [Worker setup](cloudflare-worker/README.md) to run or deploy it separately.
- [`case-management/`](case-management/) contains the My List API, database migrations, and HTTP integration tests. It uses SQLite for local development and PostgreSQL for the cloud setup.
- [`ai+ml/data/raw/`](ai+ml/data/raw/) contains the CSV inputs used by the public catalogue.

<details>
<summary>Original FastAPI service</summary>

The course-version Python API lives in [`backend/`](backend/). To run it separately, use Python 3.11 and create a `.env` file in `backend/` with `DB_HOST`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` for the project's PostgreSQL database. See the [database settings](backend/app/core/config.py) for port and SSL options.

```sh
cd backend
python -m venv .venv
```

Activate the virtual environment (`source .venv/bin/activate` on macOS/Linux or `.\.venv\Scripts\Activate.ps1` in PowerShell), then run:

```sh
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

The API docs are at `http://localhost:8000/docs`.

</details>

## Changes

Make changes on a branch and open a pull request into `main`.
