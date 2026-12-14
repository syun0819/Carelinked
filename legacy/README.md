# Course archive

| Directory | Contents |
| --- | --- |
| [`fastapi/`](fastapi/) | Original Python API and its tests |
| [`data/`](data/) | Original PostgreSQL schemas, SQL permissions, data notebooks, and historical CSVs |
| [`clustering/`](clustering/) | Availability clustering scripts, manual labels, and experiment results |

Historical notebooks keep their working-directory layout. Start them from [`data/notebooks/`](data/notebooks/) so relative input paths resolve. Some notebooks require the original source files or a course database. For clustering, put a fresh SQL export in `clustering/data/raw/`. The feature builder can also use the published services and residential demand CSVs under [`../data/catalogue/`](../data/catalogue/).

## Run the original FastAPI service

The course-version Python API lives in [`fastapi/`](fastapi/). To run it separately, use Python 3.11 and create a `.env` file in `legacy/fastapi/` with `DB_HOST`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` for the project's PostgreSQL database. See the [database settings](fastapi/app/core/config.py) for port and SSL options.

```sh
cd legacy/fastapi
python -m venv .venv
```

Activate the virtual environment with `source .venv/bin/activate` on macOS or Linux, or `.\.venv\Scripts\Activate.ps1` in PowerShell. Then install the dependencies and start the API.

```sh
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

The API docs are at `http://localhost:8000/docs`.
