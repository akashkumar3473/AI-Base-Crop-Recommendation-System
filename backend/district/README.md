# District Crop Insights

Sign in and open **Planning tools → District Crop Insights** (`#district-insights`). On mobile use **More**. The page ranks historical dominant crop classes for a selected district and season. No farm data is read by these endpoints.

## Local setup

Keep the normal Flask environment unchanged. The farm models use scikit-learn 1.4.1.post1. The district pipeline records 1.6.1 and runs in an isolated Python 3.11 process. From the repository root with the normal backend environment active, run these commands in PowerShell.

```powershell
python -m venv backend/district/.venv
backend/district/.venv/Scripts/python.exe -m pip install -r backend/district/requirements.txt
New-Item -ItemType Directory -Force backend/district/data
Copy-Item -LiteralPath D:/Projects/india_district_crop_dataset_v2.csv,D:/Projects/district_crop_model_v2.pkl -Destination backend/district/data
$env:TEST_DISTRICT_MODEL='1'
python -m unittest backend.tests.test_district_insights -v
```

On Linux use `backend/district/.venv/bin/python` for the isolated interpreter. Use only the trusted joblib file. The worker verifies its SHA-256 before deserialization. In local inference mode the pipeline starts on the first valid prediction and is reused per Flask process.

## Public deployment

Keep the original CSV, pickle and isolated environment private. From the repository root run `python backend/export_district.py` with the private files and environments above installed. This uses the trained pipeline to generate `backend/district/predictions.json` with the latest profile and all six season results for each district. Regenerate and validate this file after any model or dataset change.

When the private CSV is absent, Flask loads this public export once and serves its 3,912 predictions. The deployed server does not need the pickle, the full dataset or a second ML environment. No database changes are needed. The export covers only the supported district and season combinations.

## API

- `GET /api/district-crop-insights` lists states with districts and all six seasons.
- `POST /api/district-crop-insights` takes JSON such as `{"state":"Bihar","district":"Saran","season":"Kharif"}`. Returns the matched location, season, profile year, historical period, evaluation and three descending crop probabilities. Scores are original class probabilities without renormalizing the top three.
- Errors use 400 for invalid fields or season, 404 for an unknown state–district pair, 422 for missing or nonfinite latest profile features and 503 for unavailable data or inference.

The index uses the most recent year for each state–district pair, independent of season. Within that year it takes the first complete elevation and soil profile. The prediction uses the requested season and those six numeric values. A previous year is never substituted for incomplete data.

The supplied CSV contains 34,903 rows across 652 state–district pairs from 1997–2015. The reported hardest retrospective evaluation on unseen district groups and later years was 62.43% accuracy and 0.3145 macro F1. These figures were supplied with the project and were not recomputed. The scores do not establish present-day suitability, yield or profit.
