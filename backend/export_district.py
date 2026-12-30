"""Run with the backend Python to regenerate every district/season prediction."""
import hashlib
import json
from district_insights import CSV, ROOT, catalog, worker

CSV_SHA = "f8e4dfc06568d6586d122cc7c55489bd63e416c4e0ca4267b5e599e72f22b261"


def export():
    if hashlib.sha256(CSV.read_bytes()).hexdigest() != CSV_SHA:
        raise ValueError("Expected India District Crop Dataset v2")
    profiles, _, seasons, _ = catalog()
    if len(profiles) != 652 or len(seasons) != 6:
        raise ValueError("Unexpected coverage")
    ordered = sorted(seasons.values())
    entries = sorted(profiles.values())
    features = [{"season": season, **soil} for _, _, _, soil in entries for season in ordered]
    predictions = worker.predict(features)
    if len(predictions) != len(features):
        raise ValueError("Incomplete batch")
    rows = []
    for index, (state, district, year, soil) in enumerate(entries):
        start = index * len(ordered)
        results = dict(zip(ordered, predictions[start:start + len(ordered)], strict=True))
        rows.append([state, district, year, soil, results])
    contents = {"csv_sha256": CSV_SHA, "seasons": ordered, "districts": rows}
    path = ROOT / "predictions.json"
    path.write_text(json.dumps(contents, allow_nan=False, separators=(",", ":")) + "\n",
                    encoding="utf-8", newline="\n")
    print(len(rows), "districts,", len(predictions), "predictions")


if __name__ == "__main__":
    export()
