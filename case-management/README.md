# CareLinked My List

The My List API uses ASP.NET Core, EF Core, and PostgreSQL. The local, preview, and production deployments use the same API and migrations with separate databases. Visitors can browse Find Care and sign in when they save a facility. Each account owns its saved facilities and contact updates.

## Run locally

Use Docker with Compose and Node.js 22.12 or later. Start the API and PostgreSQL from the repository root.

```powershell
docker compose up --build -d
```

Start Vue in a separate terminal.

```powershell
cd frontend
npm ci
npm run dev
```

Check the API at `http://127.0.0.1:5080/healthz`, then open [My List](http://localhost:5173/my-list) or select **Save facility** in Find Care. Create a local account using a test email and a unique password of at least 15 characters. If Vite selects another port, use the address it prints and append `/my-list`. Vite forwards `/case-api` to port 5080. The local PostgreSQL volume persists across restarts and `docker compose down`.

Try saving two facilities from Find Care, adding a follow-up date and contact note, and signing in from another browser session to see the same dates. Filter for facilities that need follow-up or select two or three saved facilities for a side-by-side comparison.

## Import an existing SQLite list

If you used the previous local version, start with an empty Compose PostgreSQL database and close the legacy API. From the repository root, use Python to make a standalone copy of `case-management/case-data/carelinked.db`. The copy uses SQLite's rollback journal so the import container can read it from a read-only mount without creating sidecar files. These commands use PowerShell.

```powershell
@'
import sqlite3
from contextlib import closing
from pathlib import Path

source = Path('case-management/case-data/carelinked.db').resolve()
snapshot = source.with_name('my-list-import.db')
if snapshot.exists():
    raise SystemExit(f'Import copy already exists at {snapshot}')

with closing(sqlite3.connect(source.as_uri() + '?mode=ro', uri=True)) as original:
    with closing(sqlite3.connect(snapshot)) as copy:
        original.backup(copy)
        copy.execute('PRAGMA journal_mode = DELETE').fetchone()
'@ | python -
```

```powershell
docker compose stop cases
docker compose run --rm --build --volume "${PWD}/case-management/case-data:/legacy:ro" cases import-sqlite /legacy/my-list-import.db
docker compose up -d
```

The import copies accounts, password hashes, saved facilities, follow-up dates, and contact history in one transaction. It refuses a target that already contains My List data. Sign in again with your existing account and compare your list with the original. The SQLite file stays available for the course demo, including its search profiles and activity history. If an older backup lacks follow-up columns, open a writable copy with the legacy demo first so it can upgrade the schema.

## Integration tests

GitHub Actions runs the PostgreSQL workflow and the SQLite import test against separate temporary PostgreSQL databases. The workflow checks account isolation, sign-in across sessions, session revocation after a password change, and persistence after an API restart. The import test checks that the original login, saved facility, and contact history work after import and that a second import is rejected. The account security test runs against temporary SQLite with a development email outbox and checks verification, password recovery, single-use links, session revocation, and login limits. Tests disable the external password screening call and cover the built-in blocklist.

To run these tests manually, use the .NET 10 SDK and Node.js 22.12 or later. Set `CARELINKED_TEST_POSTGRES` to a connection string for a disposable PostgreSQL database and `CARELINKED_IMPORT_TEST_POSTGRES` to a separate empty database. Each test skips when its setting is absent. The tests leave their records in PostgreSQL.

```powershell
dotnet build case-management/Carelinked.Cases.csproj
node --test case-management/tests/online-workflow.test.mjs case-management/tests/legacy-import.test.mjs case-management/tests/account-security.test.mjs
```

## Legacy course demo

The Box Hill search profiles and fictional cases use the original SQLite demo. To open them, stop the Compose `cases` service and run these commands from the repository root. The first terminal starts the legacy API. The second enables the demo routes in Vite.

```powershell
$env:CaseManagement__Mode = 'Local'
dotnet run --project case-management/Carelinked.Cases.csproj
```

```powershell
cd frontend
$env:VITE_CASE_DEMO_ENABLED = 'true'
npm run dev
```

Open `/cases` on the Vite URL. On a fresh SQLite database, the first account receives five fictional cases. Remove `VITE_CASE_DEMO_ENABLED` and restart Vite when returning to the standard My List setup.

## Cloud preview

The API applies the PostgreSQL migrations on startup and a fresh deployment starts with an empty set of accounts and lists. It serves My List through the existing public Find Care catalogue.

1. In Render, create a **Blueprint** from the preview branch and select the root `render.yaml`. It creates a Docker web service and a PostgreSQL database in the same region. The service receives the private database URL through `CaseManagement__PostgresUrl`. Wait for the web service's `/healthz` endpoint to return HTTP 200.
2. In the Vercel project, set `VITE_MY_LIST_ENABLED=true` and `CARELINKED_CASE_API_ORIGIN=https://YOUR-RENDER-SERVICE.onrender.com` in the **Preview** environment for the same branch and redeploy. The origin should contain only the scheme and hostname. The frontend uses the same Vercel origin for its private API requests.
3. In the Vercel preview, save a facility from Find Care, create a test account and add a fictional contact note. Sign in with the same account on another device and verify that the note is present. Verify a second account sees an empty list. Restart the Render service and verify the original login and list still work.
4. For a lasting release, provision a separate persistent service and database before setting the corresponding variables in Vercel's Production environment. The default Render Blueprint is for a temporary preview. [Render Free Postgres expires after 30 days.](https://render.com/docs/free#free-postgres)

Keep database credentials in Render. Cloud PostgreSQL also stores the ASP.NET Core Data Protection key ring so HTTPS sign-in cookies survive instance restarts. Use separate databases for preview and production.

### Account email and login limits

Set these environment variables on the case API to enable email verification and password recovery. Use a Resend API key and a sender from a verified sending domain.

| Variable | Value |
| --- | --- |
| `AccountMail__PublicOrigin` | The public HTTPS frontend origin for that deployment, such as `https://carelinked-one.vercel.app` |
| `AccountMail__From` | A verified sender address, such as `CareLinked <accounts@example.com>` |
| `AccountMail__ResendApiKey` | The Resend API key, stored as a backend secret |

Disable click tracking for account email so confirmation and reset links go directly to the site. Users send a verification link from **Account → Account settings**. To confirm, they open the link and sign in to the same account if prompted. Password recovery is available after verification. Users with an existing unverified account can sign in with their original password, verify their address, or change their password from account settings. Imported SQLite accounts must verify in the destination deployment. A successful change or reset requires everyone using that account to sign in again.

For a local mail test, set `ASPNETCORE_ENVIRONMENT=Development`, `AccountMail__PublicOrigin=http://localhost:5173` (or the actual Vite origin), and `AccountMail__DevelopmentOutbox` to a private local directory. Open the link from the corresponding message file in that directory. This outbox is enabled only in Development.

New passwords are checked against Pwned Passwords by default. The API sends a five-character hash prefix with response padding. Sign-in for existing passwords does not depend on this service.

The API limits login and registration separately by source IP and temporarily limits repeated failed sign-ins for each normalized email address. These limits are per API instance. If the API is behind a reverse proxy, configure the IP addresses it trusts to forward visitor addresses with `AccountSecurity__Forwarding__KnownProxies__0` (and subsequent indexes) or trusted CIDRs with `AccountSecurity__Forwarding__KnownNetworks__0`. Set `AccountSecurity__Forwarding__Limit` to the number of trusted proxy hops. For proxy setups without a trusted client IP chain, the app uses the immediate connection address and visitors may share its quota.
