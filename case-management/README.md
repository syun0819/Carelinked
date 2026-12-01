# CareLinked My List

The local demo uses the existing Vue app and an ASP.NET Core API with EF Core and SQLite. Visitors can browse Find Care and sign in when they save a facility. Each account owns its saved facilities, contact updates, and search profiles. The first locally registered account receives the existing search profiles and five fictional profiles on a fresh database. New profile activity records the signed-in account.

## Run locally

Start the API from the repository root with a .NET 10 or later SDK and the .NET 10 ASP.NET Core runtime.

```powershell
dotnet run --project case-management/Carelinked.Cases.csproj
```

Start Vue in a separate terminal.

```powershell
cd frontend
npm install
npm run dev
```

Open [My List](http://localhost:5173/my-list) or start at Find Care and select **Save facility**. Create a local account using a test email and a password of at least 10 characters. If Vite selects another port, use the address it prints and append `/my-list`. Vite forwards `/case-api` to the local API on port 5080. SQLite data stays in the project's ignored `case-data` directory and persists across restarts.

Try saving two facilities from Find Care, adding a follow-up date and contact note, and signing in from another browser session to see the same dates. Filter for facilities that need follow-up or select two or three saved facilities for a side-by-side comparison. To continue the Box Hill, VIC 3128 case with Residential care and a 5 km radius, open the local [Search profiles page](http://localhost:5173/cases) directly.

## Integration test

Build the API and run the integration test from the repository root. It starts the API with a temporary database, validates the workflow over HTTP, restarts the API to verify persistence, and cleans up its fixture database.

```powershell
dotnet build case-management/Carelinked.Cases.csproj
node --test case-management/tests/workflow.test.mjs
```

## Cloud preview

The online service uses PostgreSQL and applies EF Core migrations on startup. Online mode creates an empty set of accounts and lists. It serves My List through the existing public Find Care catalogue. Search profiles, SQLite, and the legacy first-account ownership assignment are available in local mode.

1. In Render, create a **Blueprint** from the preview branch and select the root `render.yaml`. It creates a Docker web service and a PostgreSQL database in the same region. The service receives the private database URL through `CaseManagement__PostgresUrl`. Wait for the web service's `/healthz` endpoint to return HTTP 200.
2. In the Vercel project, set `VITE_MY_LIST_ENABLED=true` and `CARELINKED_CASE_API_ORIGIN=https://YOUR-RENDER-SERVICE.onrender.com` in the **Preview** environment for the same branch and redeploy. The origin should contain only the scheme and hostname. The frontend uses the same Vercel origin for its private API requests.
3. In the Vercel preview, save a facility from Find Care, create a test account and add a fictional contact note. Sign in with the same account on another device and verify that the note is present. Verify a second account sees an empty list. Restart the Render service and verify the original login and list still work.
4. For a lasting release, provision a separate persistent service and database before setting the corresponding variables in Vercel's Production environment. The default Render Blueprint is for a temporary preview. Render Free PostgreSQL expires after 30 days.

Keep database credentials in Render. Cloud PostgreSQL also stores the ASP.NET Core Data Protection key ring so HTTPS sign-in cookies survive instance restarts. Use separate databases for preview and production.

For a local cloud-mode integration check, set `CARELINKED_TEST_POSTGRES` to a disposable PostgreSQL connection string, build the .NET project, and run `node --test case-management/tests/online-workflow.test.mjs` from the repository root. The test registers two accounts, verifies isolation, and checks that login and data survive an API restart.
