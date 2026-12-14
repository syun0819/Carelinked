# Availability clustering

The course analysis is kept separately from [the published catalogue](../../data/catalogue/). Its results describe a historical experiment.

| Location | Purpose |
| --- | --- |
| [`scripts/`](scripts/) | Build features, run K-means, prepare manual labels, and export availability |
| [`data/raw/`](data/raw/) | Archived demand inputs and optional PostgreSQL source exports |
| [`data/processed/`](data/processed/) | Feature tables for each care stream |
| [`kmean/model_output/`](kmean/model_output/) | Cluster inspection, evaluation, and selected model results |
| [`kmean/cluster_output/`](kmean/cluster_output/) | Manual label assignments and the final historical export |

Install the [course data dependencies](../data/requirements.txt) in a Python virtual environment. From the repository root, run the scripts in this order.

```sh
python legacy/clustering/scripts/build_features.py
python legacy/clustering/scripts/run_kmeans.py
```

Review the selected models and check the manual assignments in `kmean/cluster_output/manual_labels/` before exporting. If a new run needs new assignments, use `make_label_templates.py` in a separate checkout first. It replaces the previous templates in the checkout where it runs.

```sh
python legacy/clustering/scripts/export_availability_labels.py
```

Both scripts that read source tables prefer a CSV in `data/raw/`. If none is present for services or residential demand, they use the corresponding published file under [`../../data/catalogue/`](../../data/catalogue/). For a historical reproduction, use one consistent source export. Run [`export_source_tables.sql`](scripts/export_source_tables.sql) from the `scripts/` directory against the original course database to create that export.

The commands write into the archived feature and result directories. Use a separate checkout if you want to keep the tracked historical outputs untouched while experimenting.
