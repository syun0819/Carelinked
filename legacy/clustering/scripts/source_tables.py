from pathlib import Path

CLUSTERING_DIR = Path(__file__).resolve().parents[1]
SQL_EXPORT_DIR = CLUSTERING_DIR / "data" / "raw"
CATALOGUE_DIR = CLUSTERING_DIR.parents[1] / "data" / "catalogue"


def source_table(filename: str) -> Path:
    for directory in (SQL_EXPORT_DIR, CATALOGUE_DIR):
        path = directory / filename
        if path.is_file():
            return path
    raise FileNotFoundError(f"{filename} was not found in {SQL_EXPORT_DIR} or {CATALOGUE_DIR}")
