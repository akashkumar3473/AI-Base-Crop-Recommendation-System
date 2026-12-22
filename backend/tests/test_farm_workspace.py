"""Private workspace API tests using disposable accounts and predictable ML output."""

import os
import runpy
import sqlite3
import unittest
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import Mock, patch

from sqlalchemy import event
from sqlalchemy.exc import SQLAlchemyError


FARMER = dict(name="Asha", email="asha@example.test", city="Patna",
              phone="1111111111", password="test-only-password")
OTHER = dict(FARMER, name="Ravi", email="ravi@example.test", phone="2222222222")
FARM = dict(name="North plot", location="Chhapra", area_hectares=1.25,
            soil_type="Loam", irrigation="available", previous_crop="Rice", current_crop="Maize",
            nitrogen=80, phosphorus=0, potassium=40, ph=6.5, soil_test_date="2025-01-12")
INPUTS = dict(Crop_Type="zaid", Area_in_hectares=1.25, N=80, P=0, K=40,
              pH=6.5, rainfall=740, temperature=28)


def bearer(token):
    return {"Authorization": "Bearer " + token}


class FarmWorkspaceTests(unittest.TestCase):
    def setUp(self):
        self.path = Path(self.enterContext(TemporaryDirectory())) / "farm-test.sqlite3"
        self.enterContext(patch.dict(os.environ, {
            "DATABASE_URL": "sqlite:///" + self.path.as_posix(),
            "SECRET_KEY": "workspace-test-only", "RENDER": "", "PYTHON_DOTENV_DISABLED": "1",
            "BHOOMI_ADMIN_USER_ID": "", "BHOOMI_VIEWER_PUBLIC_KEY": "",
        }))
        # Match the model's numeric season encoding without loading the model files.
        self.ml = Mock(models_loaded=True)
        self.ml.get_crop_type_mapping.return_value = {"kharif": 0, "rabi": 1, "summer": 2}
        self.ml.validate_input_data.side_effect = lambda data: dict(INPUTS, Crop_Type=2)
        self.ml.predict_top_5_crops_and_yields.return_value = [
            dict(Crop="Maize", Probability=0.85, Predicted_Yield_t_ha=3.2, Rank=1),
            dict(Crop="Rice", Probability=0.15, Predicted_Yield_t_ha=2.8, Rank=2),
        ]
        self.enterContext(patch.dict("sys.modules", {
            "backend.ml_service": SimpleNamespace(ml_service=self.ml),
        }))
        self.start_app()
        self.token = self.register(FARMER)
        self.auth = bearer(self.token)

    def start_app(self):
        module = runpy.run_module("backend.app")
        self.db = module["db"]
        self.addCleanup(self.db.engine.dispose)
        self.assertEqual(self.db.engine.dialect.name, "sqlite")
        self.assertEqual(Path(self.db.engine.url.database), self.path)
        self.app = module["app"]
        self.app.testing = True
        self.client = self.app.test_client()

    def register(self, account):
        response = self.client.post("/api/auth/register", json=account)
        self.assertEqual(response.status_code, 201)
        return response.json["token"]

    def create_farm(self, **changes):
        response = self.client.post("/api/farms", json={**FARM, **changes}, headers=self.auth)
        self.assertEqual(response.status_code, 201)
        return response.json["farm"]

    def history(self, **filters):
        response = self.client.get("/api/recommendations", query_string=filters, headers=self.auth)
        self.assertEqual(response.status_code, 200)
        self.assertIn("no-store", response.headers["Cache-Control"])
        return response.json

    def test_profile_updates_only_contact_details_and_survives_login(self):
        profile = self.client.get("/api/profile", headers=self.auth)
        self.assertIn("no-store", profile.headers["Cache-Control"])
        self.assertNotIn("password", profile.get_data(as_text=True))
        changes = dict(name="आशा देवी", city="Chhapra", phone="3333333333")
        saved = self.client.patch("/api/profile", headers=self.auth, json=changes)
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(saved.json["user"], dict(changes, email=FARMER["email"]))
        for invalid in ({"name": " "}, {"city": "x" * 201}, {"phone": None},
                        {"email": OTHER["email"]}, {"is_admin": True}, {"password": "replace"},
                        {"id": "0" * 32}, {"account_version": 10}, {"blocked": True}):
            with self.subTest(invalid=invalid):
                result = self.client.patch("/api/profile", headers=self.auth, json=invalid)
                self.assertEqual(result.status_code, 400)
        self.assertEqual(self.client.get("/api/profile", headers=self.auth).json, saved.json)
        login = self.client.post("/api/auth/login", json=FARMER)
        self.assertEqual(login.json["user"], dict(name=changes["name"], city=changes["city"],
                                                  email=FARMER["email"]))

    def test_farm_validation_never_overwrites_valid_readings(self):
        for invalid in ({"name": " "}, {"location": ""}, {"area_hectares": 0},
                        {"area_hectares": 1000001}, {"area_hectares": True},
                        {"irrigation": "maybe"}, {"soil_test_date": "2025-02-30"},
                        {"soil_test_date": "9999-12-31"}, {"soil_test_date": "20250112"},
                        {"nitrogen": -1}, {"phosphorus": 1001}, {"potassium": False},
                        {"ph": 14.1}, {"user_id": "0" * 32}):
            with self.subTest(invalid=invalid):
                result = self.client.post("/api/farms", headers=self.auth, json={**FARM, **invalid})
                self.assertEqual(result.status_code, 400)
        farm = self.create_farm()
        path = "/api/farms/" + farm["id"]
        for changes in ({"ph": -1}, {"archived": "false"}, {"soil_test_date": "9999-12-31"}):
            response = self.client.patch(path, json=changes, headers=self.auth)
            self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.get("/api/farms", headers=self.auth).json["farms"], [farm])
        self.assertEqual({key: farm[key] for key in FARM}, FARM)
        cleared = self.client.patch(path, headers=self.auth, json={"phosphorus": None})
        self.assertIsNone(cleared.json["farm"]["phosphorus"])
        self.assertEqual(cleared.json["farm"]["nitrogen"], FARM["nitrogen"])

    def test_invalid_farm_ids_never_fall_back_to_unassigned_predictions_or_all_history(self):
        farm = self.create_farm()
        self.client.post("/predict", headers=self.auth, json=dict(INPUTS, farm_id=farm["id"]))
        for invalid in ("", "short", "z" * 32, farm["id"] + "0", False, 1, [], {}):
            with self.subTest(farm_id=invalid):
                response = self.client.post("/predict", headers=self.auth, json=dict(INPUTS, farm_id=invalid))
                self.assertEqual(response.status_code, 404)
                if isinstance(invalid, str):
                    filtered = self.client.get("/api/recommendations", headers=self.auth,
                                               query_string={"farm_id": invalid})
                    self.assertEqual(filtered.status_code, 404)
                    self.assertNotIn("items", filtered.json)
                    if invalid:
                        edit = self.client.patch("/api/farms/" + invalid, headers=self.auth,
                                                 json={"archived": True})
                        self.assertEqual(edit.status_code, 404)
        self.assertEqual(self.history()["total"], 1)
        self.assertEqual(self.client.get("/api/farms", headers=self.auth).json["farms"], [farm])

    def test_history_is_a_private_snapshot_across_rename_archive_and_restart(self):
        farm_id = self.create_farm()["id"]
        path = "/api/farms/" + farm_id
        submitted = dict(INPUTS, farm_id=farm_id)
        result = self.client.post("/predict", headers=self.auth, json=submitted)
        self.assertEqual(result.status_code, 200)
        self.assertIs(result.json["history_saved"], True)
        self.assertIn("no-store", result.headers["Cache-Control"])
        self.client.patch(path, headers=self.auth, json={"name": "South plot", "ph": 7})
        self.client.patch(path, headers=self.auth, json={"archived": True})
        archived = self.client.post("/predict", headers=self.auth, json=submitted)
        self.assertEqual(archived.status_code, 404)
        self.db.engine.dispose()
        self.start_app()
        farm, = self.client.get("/api/farms", headers=self.auth).json["farms"]
        self.assertEqual((farm["archived"], farm["name"], farm["ph"]), (True, "South plot", 7))
        item, = self.history(farm_id=farm_id)["items"]
        self.assertEqual((item["farm_id"], item["farm_name"]), (farm_id, FARM["name"]))
        self.assertEqual(datetime.fromisoformat(item["created_at"]).tzinfo, timezone.utc)
        self.assertEqual(item["inputs"], INPUTS)
        for key in ("recommended_crop", "confidence", "top_predictions", "predictions",
                    "fertilizer_recommendation"):
            self.assertEqual(item["result"][key], result.json[key])
        with closing(sqlite3.connect(self.path)) as connection:
            stored = "\n".join(connection.iterdump())
        self.assertNotIn(self.token, stored)
        self.assertNotIn(result.json["context_token"], stored)
        self.assertNotIn("context_token", stored)
        self.client.patch(path, headers=self.auth, json={"archived": False})
        self.assertEqual(self.client.post("/predict", headers=self.auth, json=submitted).status_code, 200)
        self.assertEqual([r["farm_name"] for r in self.history()["items"]], ["South plot", FARM["name"]])

    def test_anonymous_and_unsuccessful_predictions_are_not_saved(self):
        anonymous = self.client.post("/predict", json=INPUTS)
        self.assertEqual(anonymous.status_code, 200)
        self.assertIn("context_token", anonymous.json)
        self.assertNotIn("history_saved", anonymous.json)
        self.ml.models_loaded = False
        failed = self.client.post("/predict", headers=self.auth, json=INPUTS)
        self.assertEqual(failed.status_code, 503)
        self.assertEqual(self.history()["total"], 0)

    def test_history_write_failure_preserves_prediction_without_claiming_it_was_saved(self):
        def reject_insert(conn, cursor, statement, parameters, context, executemany):
            if context.isinsert:
                raise SQLAlchemyError("Test write failure")

        event.listen(self.db.engine, "before_cursor_execute", reject_insert)
        try:
            result = self.client.post("/predict", headers=self.auth, json=INPUTS)
        finally:
            event.remove(self.db.engine, "before_cursor_execute", reject_insert)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json["recommended_crop"], "Maize")
        self.assertIs(result.json["history_saved"], False)
        self.assertEqual(self.history()["total"], 0)

    def test_history_filters_and_paginates_assigned_and_unassigned_predictions(self):
        farm_id = self.create_farm()["id"]
        other_id = self.create_farm(name="Second plot")["id"]
        size = self.history()["page_size"]
        self.assertGreater(size, 0)
        self.assertLessEqual(size, 100)
        for _ in range(size):
            self.client.post("/predict", headers=self.auth, json=dict(INPUTS, farm_id=farm_id))
        self.client.post("/predict", headers=self.auth, json=INPUTS)
        first, second = self.history(page=1), self.history(page=2)
        self.assertEqual((first["total"], second["page"]), (size + 1, 2))
        self.assertIsNone(first["items"][0]["farm_id"])
        self.assertEqual((len(first["items"]), len(second["items"])), (size, 1))
        self.assertEqual(len({r["id"] for r in first["items"] + second["items"]}), size + 1)
        self.assertEqual(self.history(farm_id=farm_id)["total"], size)
        self.assertEqual(self.history(farm_id=other_id)["total"], 0)
        for invalid in ("0", "-1", "bad"):
            response = self.client.get("/api/recommendations", headers=self.auth,
                                       query_string={"page": invalid})
            self.assertEqual(response.status_code, 400)

    def test_another_account_cannot_read_edit_or_attach_to_private_farms(self):
        farm = self.create_farm()
        self.client.post("/predict", headers=self.auth, json=dict(INPUTS, farm_id=farm["id"]))
        other = bearer(self.register(OTHER))
        profile = self.client.get("/api/profile", headers=other).json["user"]
        self.assertEqual(profile["email"], OTHER["email"])
        self.assertEqual(self.client.get("/api/farms", headers=other).json["farms"], [])
        self.assertEqual(self.client.get("/api/recommendations", headers=other).json["total"], 0)
        filtered = self.client.get("/api/recommendations", headers=other,
                                   query_string={"farm_id": farm["id"]})
        if filtered.status_code != 404:
            self.assertEqual(filtered.status_code, 200)
            self.assertEqual(filtered.json["items"], [])
        edit = self.client.patch("/api/farms/" + farm["id"], headers=other, json={"archived": True})
        self.assertEqual(edit.status_code, 404)
        predict = self.client.post("/predict", headers=other, json=dict(INPUTS, farm_id=farm["id"]))
        self.assertEqual(predict.status_code, 404)
        self.assertEqual(self.client.get("/api/farms", headers=self.auth).json["farms"], [farm])
        self.assertEqual(self.history()["total"], 1)

    def test_deletion_removes_only_the_deleted_users_farms_and_history_from_sqlite(self):
        other = bearer(self.register(OTHER))
        owner = self.db.login_record(OTHER["email"])["id"]
        farmer = self.db.login_record(FARMER["email"])["id"]
        for headers in (self.auth, other):
            farm_id = self.client.post("/api/farms", headers=headers, json=FARM).json["farm"]["id"]
            self.client.post("/predict", headers=headers, json=dict(INPUTS, farm_id=farm_id))
            self.client.post("/predict", headers=headers, json=INPUTS)
            self.client.patch("/api/farms/" + farm_id, headers=headers, json={"archived": True})

        # A user-scoped API could hide orphaned rows, so verify physical row counts.
        def counts():
            with closing(sqlite3.connect(self.path)) as connection:
                farms = connection.execute("SELECT owner_id, COUNT(*) FROM bhoomi_farms GROUP BY owner_id")
                history = connection.execute(
                    "SELECT owner_id, COUNT(*) FROM bhoomi_recommendations GROUP BY owner_id"
                )
                return dict(farms), dict(history)

        self.assertEqual(counts(), ({farmer: 1, owner: 1}, {farmer: 2, owner: 2}))
        self.assertEqual(self.db.manage_user(owner, farmer, "delete", 0), "ok")
        self.assertEqual(counts(), ({owner: 1}, {owner: 2}))

    def test_private_routes_reject_missing_invalid_admin_and_revoked_tokens(self):
        farm_id = self.create_farm()["id"]
        self.client.post("/predict", headers=self.auth, json=dict(INPUTS, farm_id=farm_id))
        self.register(OTHER)
        owner = self.db.login_record(OTHER["email"])["id"]
        self.app.config["ADMIN_USER_ID"] = owner
        admin = self.client.post("/api/auth/login", json=OTHER).json["admin_token"]
        farmer = self.db.login_record(FARMER["email"])["id"]

        def check_denied(headers):
            for route in ("/api/profile", "/api/farms", "/api/recommendations"):
                self.assertIn(self.client.get(route, headers=headers).status_code, (401, 403))
            for route, body in (("/api/farms", FARM), ("/predict", dict(INPUTS, farm_id=farm_id))):
                response = self.client.post(route, json=body, headers=headers)
                self.assertIn(response.status_code, (401, 403))
            for route in ("/api/profile", "/api/farms/" + farm_id):
                response = self.client.patch(route, json={"name": "Changed"}, headers=headers)
                self.assertIn(response.status_code, (401, 403))

        for credentials in ({}, bearer("bad-token"), bearer(admin)):
            check_denied(credentials)
        for version, action in enumerate(("block", "unblock")):
            self.assertEqual(self.db.manage_user(owner, farmer, action, version), "ok")
            check_denied(self.auth)
        fresh = bearer(self.client.post("/api/auth/login", json=FARMER).json["token"])
        self.assertEqual(self.client.get("/api/recommendations", headers=fresh).json["total"], 1)
        self.assertEqual(self.db.manage_user(owner, farmer, "delete", 2), "ok")
        check_denied(fresh)
        replacement = bearer(self.register(FARMER))
        self.assertEqual(self.client.get("/api/farms", headers=replacement).json["farms"], [])
        self.assertEqual(self.client.get("/api/recommendations", headers=replacement).json["items"], [])
