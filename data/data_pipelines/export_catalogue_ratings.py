"""Export public catalogue ratings from a Star Ratings quarterly workbook.

Source: https://www.health.gov.au/resources/collections/star-ratings-quarterly-data-extracts
Usage: python data/data_pipelines/export_catalogue_ratings.py /path/to/extract.xlsx
"""

import argparse
import json
from pathlib import Path
import unicodedata

import pandas as pd


RAW_DATA = Path(__file__).resolve().parents[2] / "ai+ml" / "data" / "raw"
OUTPUT = Path(__file__).resolve().parents[2] / "cloudflare-worker" / "src" / "facility-quality-ratings.json"
SOURCE_URL = "https://www.health.gov.au/resources/collections/star-ratings-quarterly-data-extracts"
RATINGS = {
    "Overall Star Rating": "overall_star_rating",
    "Residents' Experience rating": "residents_experience_rating",
    "Compliance rating": "compliance_rating",
    "Staffing rating": "staffing_rating",
    "Quality Measures rating": "quality_measures_rating",
}
STAFFING = {
    "[S] Registered Nurse Care Minutes - Target": "s_rn_care_minutes_target",
    "[S] Registered Nurse Care Minutes - Actual": "s_rn_care_minutes_actual",
    "[S] Total Care Minutes - Target": "s_total_care_minutes_target",
    "[S] Total Care Minutes - Actual": "s_total_care_minutes_actual",
}
TOPICS = (
    "Food", "Safety", "Operation", "Care Need", "Competent", "Independent",
    "Explain", "Respect", "Follow Up", "Caring", "Voice", "Home",
)
ANSWERS = {"Always": 5, "Most of the time": 11 / 3, "Some of the time": 7 / 3, "Never": 1}


def normalize(value):
    text = unicodedata.normalize("NFKC", str(value)).replace("’", "'")
    return " ".join(text.split()).casefold()


def prepare_match_keys(frame, columns):
    frame = frame.dropna(subset=columns).copy()
    keys = []
    for key, column in zip(("name_key", "suburb_key", "state_key"), columns):
        frame[key] = frame[column].map(normalize)
        frame = frame[frame[key].ne("")]
        keys.append(key)
    return frame.drop_duplicates(subset=keys, keep=False), keys


def export_ratings(workbook):
    ratings = pd.read_excel(workbook, sheet_name="Detailed data")
    ratings.columns = ratings.columns.str.strip().str.replace("’", "'")
    ratings, keys = prepare_match_keys(ratings, ["Service Name", "Service Suburb", "State/Territory"])
    services = pd.read_csv(RAW_DATA / "aged_care_services.csv", dtype=str)
    residential = services[services["care_type"].eq("Residential")]
    services, _ = prepare_match_keys(residential, ["service_name", "physical_suburb", "physical_state"])
    matched = services[["id", *keys]].merge(ratings, on=keys, validate="one_to_one")

    result = pd.DataFrame({"service_id": matched["id"], "reporting_period": matched["Reporting Period"]})
    for source, target in RATINGS.items():
        stars = pd.to_numeric(matched[source], errors="coerce")
        result[target] = stars.where(stars.isin(range(1, 6))).astype("Int64")
    for source, target in STAFFING.items():
        minutes = pd.to_numeric(matched[source], errors="coerce")
        result[target] = minutes.where(minutes.ge(0)).round(2)
    for topic in TOPICS:
        columns = {f"[RE] {topic} - {label}": weight for label, weight in ANSWERS.items()}
        shares = matched[list(columns)].apply(pd.to_numeric, errors="coerce")
        total = shares.sum(axis=1)
        score = shares.mul(pd.Series(columns)).sum(axis=1) / total.where(total.gt(0))
        result[f"re_{topic.lower().replace(' ', '_')}_score"] = score.round(2)

    result = result.dropna(how="all", subset=list(result.columns[2:]))
    if result.empty:
        raise ValueError("No ratings matched the catalogue.")
    result["quality_source_url"] = SOURCE_URL
    records = json.loads(result.set_index("service_id").sort_index().to_json(orient="index"))
    with OUTPUT.open("w", encoding="utf-8", newline="\n") as output:
        output.write("{\n")
        output.write(",\n".join(
            f"  {json.dumps(service_id)}: {json.dumps({key: value for key, value in fields.items() if value is not None})}"
            for service_id, fields in records.items()
        ))
        output.write("\n}\n")
    print(f"Exported quality data for {len(result)} of {len(residential)} residential services.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    export_ratings(parser.parse_args().workbook)
