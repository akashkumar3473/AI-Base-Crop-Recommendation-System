import csv
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, skipUnless
from unittest.mock import patch

from flask import Flask

from backend import district_insights as district

URL = "/api/district-crop-insights"
BODY = dict(state=" Bihar ", district="sARan", season="kharif")


def client():
    app = Flask(__name__)
    app.register_blueprint(district.routes)
    return app.test_client()


class DistrictTests(TestCase):
    def setUp(self):
        path = Path(self.enterContext(TemporaryDirectory())) / "profiles.csv"
        with path.open("w", newline="") as out:
            writer = csv.writer(out)
            writer.writerow(["state", "district", "season", "crop_year", *district.COLUMNS])
            writer.writerow(["BIHAR", "Saran", "Rabi", 2015, 52, 6, 2, 8, 33, 21])
            writer.writerow(["BIHAR", "Saran", "Kharif", 1998, 45, 7, 1, 4, 22, 26])
            writer.writerow(["BIHAR", "Unavailable", "Rabi", 2014, 45, 7, 1, 4, 22, 26])
            writer.writerow(["BIHAR", "Unavailable", "Rabi", 2015, 45, "nan", 1, 4, 22, 26])
        district.catalog.cache_clear()
        self.addCleanup(district.catalog.cache_clear)
        self.enterContext(patch.object(district, "CSV", path))
        self.predict = self.enterContext(patch.object(district.worker, "predict", return_value=[
            {"crop": crop, "probability": score} for crop, score in zip(("Rice", "Maize", "Wheat"), (.6, .3, .1))
        ]))
        self.client = client()

    def test_latest_profile_independent_of_requested_season(self):
        self.assertEqual(self.client.get(URL).json["seasons"], ["Kharif", "Rabi"])
        res = self.client.post(URL, json=BODY)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json["profile_year"], 2015)
        self.assertEqual(list(self.predict.call_args.args[0].items()),
                         list(zip(("season", *district.COLUMNS), ("Kharif", 52, 6, 2, 8, 33, 21))))

    def test_invalid_inputs_never_invoke_model(self):
        for body, status in [({}, 400), ([], 400), (dict(BODY, state=5), 400),
                             (dict(BODY, district=" "), 400), (dict(BODY, season="Spring"), 400),
                             (dict(BODY, state="Punjab"), 404), (dict(BODY, district="Unknown"), 404),
                             (dict(BODY, district="Unavailable"), 422)]:
            with self.subTest(body=body):
                self.assertEqual(self.client.post(URL, json=body).status_code, status)
        self.predict.assert_not_called()

    def test_model_unavailable(self):
        self.predict.side_effect = OSError("offline")
        with self.assertLogs(level="ERROR"):
            self.assertEqual(self.client.post(URL, json=BODY).status_code, 503)


class ReleaseTests(TestCase):
    def test_all_districts_served_without_worker(self):
        district.catalog.cache_clear()
        self.addCleanup(district.catalog.cache_clear)
        self.enterContext(patch.object(district, "CSV", Path("absent-district.csv")))
        predict = self.enterContext(patch.object(district.worker, "predict"))
        _, _, seasons, results = district.catalog()
        self.assertEqual(len(results), 652)
        for row in results.values():
            self.assertEqual(set(row), set(seasons.values()))
            for top in row.values():
                self.assertEqual(len({p["crop"] for p in top}), 3)
                a, b, c = [p["probability"] for p in top]
                self.assertTrue(1 >= a >= b >= c >= 0)
        response = client().post(URL, json=BODY)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["predictions"][0]["crop"], "Arhar/Tur")
        predict.assert_not_called()


@skipUnless(os.getenv("TEST_DISTRICT_MODEL") == "1", "Requires local historical files and venv")
class RealPipelineTests(TestCase):
    def test_real_pipeline_reused(self):
        api = client()
        self.addCleanup(district.worker.close)
        options = api.get(URL).json
        self.assertEqual(sum(map(len, options["locations"].values())), 652)
        self.assertEqual(len(options["seasons"]), 6)
        process = None
        for season in options["seasons"]:
            res = api.post(URL, json=dict(BODY, season=season))
            self.assertEqual(res.status_code, 200, res.json)
            if process is None:
                process = district.worker.process
                self.assertIsNotNone(process)
            self.assertIs(process, district.worker.process)
            predictions = res.json["predictions"]
            self.assertEqual(len(set(p["crop"] for p in predictions)), 3)
            scores = [p["probability"] for p in predictions]
            self.assertEqual(scores, sorted(scores, reverse=True))
            self.assertTrue(all(0 <= score <= 1 for score in scores))
