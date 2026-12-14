# Catalogue data

[`catalogue/`](catalogue/) is the published snapshot used by Vite, Vercel, and the Cloudflare Worker.

| File | Purpose |
| --- | --- |
| `aged_care_services.csv` | Service IDs, facility details, and capacity |
| `aged_care_facility_availability.csv` | Estimated availability by facility and care type |
| `location_geo.csv` | Location lookups for catalogue search |
| `residential_care_demand_by_service_lga.csv` | Recorded permanent admissions by local government area |
| `lga.geojson` | Local government area map boundaries |
| `facility-quality-ratings.json` | Residential Star Ratings keyed by service ID |

Keep existing service IDs stable when updating the snapshot. Facility links and My List saved facilities use these IDs.

Availability estimates are selected for the relevant service. Residential services use the residential label, short-term restorative care uses the restorative label, and other services with recorded residential capacity can show a residential estimate. An unavailable estimate is shown as unknown. These labels do not measure current vacancies.

## Update Star Ratings

The current snapshot uses the [October 2026 Star Ratings extract](https://www.health.gov.au/resources/publications/star-ratings-quarterly-data-extract-october-2026), extracted on 13 October 2026. It matched 2,461 of the 2,590 residential services. Of those, 2,389 have an overall rating. The exporter matches unique services by name, suburb, and state or territory. For current ratings, check [My Aged Care](https://www.myagedcare.gov.au/find-a-provider).

Download the workbook from the [Australian Government's quarterly extracts](https://www.health.gov.au/resources/collections/star-ratings-quarterly-data-extracts) into `data/input/`. Run this from the repository root.

```sh
python -m pip install pandas openpyxl
python data/pipelines/export_catalogue_ratings.py data/input/star-ratings-quarterly-data-extract-october-2026.xlsx
```

The source workbook is kept locally. Commit the generated JSON and update the reporting period and match counts on this page. Earlier course notebooks and exported data are in the [course archive](../legacy/).
