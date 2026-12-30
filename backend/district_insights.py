"""Historical district predictions, independent of the farm ML service."""
import atexit
import csv
import json
import math
import os
import subprocess
from functools import lru_cache
from pathlib import Path
from threading import Lock, Timer

from flask import Blueprint, current_app, jsonify, request

ROOT = Path(__file__).parent.resolve() / "district"
CSV = ROOT / "data" / "india_district_crop_dataset_v2.csv"
COLUMNS = ("elevation_m", "soil_ph_h2o_0_30cm", "soil_total_n_g_kg_0_30cm",
           "soil_soc_g_kg_0_30cm", "soil_clay_pct_0_30cm", "soil_sand_pct_0_30cm")
routes = Blueprint("district", __name__, url_prefix="/api/district-crop-insights")


def normalized(value):
    return " ".join(value.split()).casefold() if isinstance(value, str) else ""


def profile(row):
    try:
        values = {name: float(row[name]) for name in COLUMNS}
        if all(map(math.isfinite, values.values())):
            return values
    except (ValueError, TypeError, KeyError):
        pass
    return None


@lru_cache(maxsize=1)
def catalog():
    # Season is the scenario being predicted, independent of the profile year.
    profiles, locations, seasons = {}, {}, {}
    if not CSV.is_file():
        # The deployed artifact contains every result from the isolated pipeline.
        data = json.loads((ROOT / "predictions.json").read_text(encoding="utf-8"))
        seasons = {normalized(s): s for s in data["seasons"]}
        results = {}
        for state, district, year, values, predictions in data["districts"]:
            key = normalized(state), normalized(district)
            locations.setdefault(state, set()).add(district)
            profiles[key] = state, district, year, profile(values)
            results[key] = predictions
        if len(results) != 652 or len(seasons) != 6:
            raise ValueError("Incomplete district export")
        return profiles, {s: sorted(names) for s, names in locations.items()}, seasons, results
    with CSV.open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            state, district, season = (row[k].strip() for k in ("state", "district", "season"))
            year = int(row["crop_year"])
            if not (state and district and season and 1997 <= year <= 2015):
                continue
            key = normalized(state), normalized(district)
            seasons[normalized(season)] = season
            locations.setdefault(state, set()).add(district)
            old = profiles.get(key)
            if not old or year > old[2] or (year == old[2] and old[3] is None):
                profiles[key] = state, district, year, profile(row)
    if not profiles:
        raise ValueError("No historical profiles")
    return profiles, {s: sorted(names) for s, names in locations.items()}, seasons, None


class DistrictWorker:
    """One lazy worker per Flask process. Serialize messages to prevent crossed responses."""
    def __init__(self):
        self.lock = Lock()
        self.process = None

    def close(self):
        child, self.process = self.process, None
        if child is not None:
            if child.poll() is None:
                child.kill()
            child.wait()
            child.stdin.close()
            child.stdout.close()

    def predict(self, features):
        if not self.lock.acquire(timeout=10):
            raise TimeoutError("District model busy")
        try:
            if self.process is None or self.process.poll() is not None:
                self.close()
                python = ROOT / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
                self.process = subprocess.Popen(
                    [str(python), "-I", str(ROOT / "worker.py")],
                    stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8",
                    env={**os.environ, "OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1"},
                )
            child = self.process
            watchdog = Timer(45, child.kill)
            watchdog.start()
            try:
                child.stdin.write(json.dumps(features, allow_nan=False) + "\n")
                child.stdin.flush()
                return json.loads(child.stdout.readline())
            finally:
                watchdog.cancel()
        except (OSError, ValueError):
            self.close()
            raise
        finally:
            self.lock.release()


worker = DistrictWorker()
atexit.register(worker.close)


@routes.route("", methods=["GET", "POST"])
def insights():
    body = request.get_json(silent=True) if request.method == "POST" else None
    if request.method == "POST":
        if not isinstance(body, dict) or not all(normalized(body.get(k)) for k in ("state", "district", "season")):
            return jsonify(error="Provide state, district and season as text."), 400
    try:
        profiles, locations, seasons, results = catalog()
    except (OSError, ValueError, KeyError, AttributeError, TypeError, csv.Error):
        current_app.logger.exception("District dataset unavailable")
        return jsonify(error="Historical district data unavailable."), 503
    if request.method == "GET":
        return jsonify(locations=locations, seasons=sorted(seasons.values()))
    season = seasons.get(normalized(body["season"]))
    if not season:
        return jsonify(error="Choose a season from the historical dataset."), 400
    key = normalized(body["state"]), normalized(body["district"])
    record = profiles.get(key)
    if not record:
        return jsonify(error="District not found in this state."), 404
    state, district, year, soil = record
    if soil is None:
        return jsonify(error="The latest district profile has missing or invalid features."), 422
    try:
        predictions = (results[key][season] if results is not None
                       else worker.predict({"season": season, **soil}))
        if len(predictions) != 3:
            raise ValueError("Incomplete prediction")
    except (OSError, ValueError, KeyError, TypeError):
        current_app.logger.exception("District pipeline unavailable")
        return jsonify(error="District model unavailable. Please try again later."), 503
    return jsonify(state=state, district=district, season=season, profile_year=year,
                   predictions=predictions, historical_period=[1997, 2015],
                   evaluation={"accuracy": 0.6243, "macro_f1": 0.3145,
                               "split": "unseen district groups and later years"})
