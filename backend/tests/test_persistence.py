"""Run from the project root with python -m unittest discover -s backend/tests."""

import os
import runpy
import sqlite3
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier
from types import SimpleNamespace
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives.serialization import load_pem_private_key
from werkzeug.security import check_password_hash

from backend.pair_viewer import pair_viewer


ACCOUNT = {
    "email": " Grower@Example.test ",
    "name": "Grower",
    "city": "Chhapra",
    "phone": "9876543210",
    "password": "only-for-this-test",
}


class PersistenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # The persistence endpoints don't need the ~100 MB crop models.
        cls.enterClassContext(patch.dict("sys.modules", {
            "backend.ml_service": SimpleNamespace(ml_service=None),
        }))

    def setUp(self):
        folder = self.enterContext(TemporaryDirectory())
        self.path = Path(folder) / "test.sqlite3"
        self.enterContext(patch.dict(os.environ, {
            "DATABASE_URL": f"sqlite:///{self.path.as_posix()}",
            "SECRET_KEY": "test-signing-key",
            "RENDER": "",
            "BHOOMI_VIEWER_PUBLIC_KEY": "",
        }))
        self.start_app()

    def start_app(self):
        # Load fresh Flask globals on every start, even if another test imported the app.
        module = runpy.run_module("backend.app")
        self.engine = module["db"].engine
        self.addCleanup(self.engine.dispose)
        self.assertEqual(self.engine.dialect.name, "sqlite")
        self.assertEqual(Path(self.engine.url.database), self.path)
        self.app = module["app"]
        self.app.testing = True
        self.client = self.app.test_client()

    def restart(self):
        self.engine.dispose()
        self.start_app()

    def concurrent_posts(self, path, payloads):
        barrier = Barrier(len(payloads))

        def submit(payload):
            with self.app.test_client() as client:
                barrier.wait(timeout=10)
                return client.post(path, json=payload).status_code

        with ThreadPoolExecutor(max_workers=len(payloads)) as pool:
            return list(pool.map(submit, payloads))

    def test_existing_registration_upgrades_without_resetting_its_session(self):
        self.assertEqual(self.client.post("/api/auth/register", json=ACCOUNT).status_code, 201)
        self.engine.dispose()
        # Recreate the schema and token format used before account moderation.
        with closing(sqlite3.connect(self.path)) as connection:
            with connection:
                connection.execute("ALTER TABLE bhoomi_users DROP COLUMN blocked")
                connection.execute("ALTER TABLE bhoomi_users DROP COLUMN account_version")
                user_id, = connection.execute("SELECT id FROM bhoomi_users").fetchone()
        token = jwt.encode({"sub": user_id, "exp": int(time.time()) + 300},
                           self.app.config["SECRET_KEY"], algorithm="HS256")
        self.restart()
        self.restart()
        old_session = self.client.post("/api/auth/verify", json={"token": token})
        self.assertEqual(old_session.status_code, 200)
        self.assertEqual(old_session.json["user"]["name"], ACCOUNT["name"])
        self.assertEqual(self.client.post("/api/auth/login", json=ACCOUNT).status_code, 200)

    def test_account_and_session_survive_restart(self):
        signup = self.client.post("/api/auth/register", json=ACCOUNT)
        self.assertEqual(signup.status_code, 201)
        profile = {"email": "grower@example.test", "city": "Chhapra", "name": "Grower"}
        self.assertEqual(signup.json["user"], profile)
        self.assertNotIn(ACCOUNT["password"], signup.get_data(as_text=True))
        self.restart()

        duplicate = dict(ACCOUNT, email=profile["email"], password="another-password")
        self.assertEqual(self.client.post("/api/auth/register", json=duplicate).status_code, 400)
        self.assertEqual(self.client.post("/api/auth/login", json=duplicate).status_code, 401)
        login = self.client.post("/api/auth/login", json={
            "email": "GROWER@EXAMPLE.TEST", "password": ACCOUNT["password"],
        })
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json["user"], profile)
        verified = self.client.post("/api/auth/verify", json={"token": signup.json["token"]})
        self.assertEqual(verified.status_code, 200)
        self.assertEqual(verified.json, {"valid": True, "user": profile})

        with closing(sqlite3.connect(self.path)) as conn:
            rows = conn.execute("SELECT email, password_hash FROM bhoomi_users").fetchall()
        self.assertEqual(len(rows), 1)
        email, password_hash = rows[0]
        self.assertEqual(email, profile["email"])
        self.assertTrue(check_password_hash(password_hash, ACCOUNT["password"]))

    def test_concurrent_signups_have_one_winner(self):
        duplicate = dict(ACCOUNT, email="grower@example.test")
        codes = self.concurrent_posts("/api/auth/register", [ACCOUNT, duplicate])
        self.assertCountEqual(codes, [201, 400])

    def test_default_database_and_signing_key_survive_restart(self):
        instance = self.path.parent / "instance"
        self.path = instance / "bhoomisense.sqlite3"
        self.enterContext(patch("backend.database.INSTANCE_DIR", instance))
        os.environ.update(DATABASE_URL="", SECRET_KEY="")
        self.restart()
        signup = self.client.post("/api/auth/register", json=ACCOUNT)
        self.assertEqual(signup.status_code, 201)
        self.assertTrue(self.path.is_file())
        self.assertTrue((instance / "session.key").is_file())
        self.restart()
        verified = self.client.post("/api/auth/verify", json={"token": signup.json["token"]})
        self.assertEqual(verified.status_code, 200)
        self.assertEqual(verified.json["user"], signup.json["user"])

    def test_session_checks_current_account(self):
        token = self.client.post("/api/auth/register", json=ACCOUNT).json["token"]
        email = ACCOUNT["email"].strip().lower()
        with closing(sqlite3.connect(self.path)) as conn:
            conn.execute("UPDATE bhoomi_users SET city = 'Patna' WHERE email = ?", (email,))
            conn.commit()
            verified = self.client.post("/api/auth/verify", json={"token": token})
            self.assertEqual(verified.json["user"]["city"], "Patna")
            conn.execute("DELETE FROM bhoomi_users WHERE email = ?", (email,))
            conn.commit()
        self.assertEqual(self.client.post("/api/auth/verify", json={"token": token}).status_code, 401)
        replacement = self.client.post("/api/auth/register", json=ACCOUNT)
        self.assertEqual(replacement.status_code, 201)
        self.assertEqual(self.client.post("/api/auth/verify", json={"token": token}).status_code, 401)

    def test_hosted_backend_rejects_temporary_storage_and_missing_secret(self):
        os.environ["RENDER"] = "true"
        for url in ("", "sqlite:///:memory:"):
            os.environ["DATABASE_URL"] = url
            with self.assertRaisesRegex(RuntimeError, "DATABASE_URL"):
                runpy.run_module("backend.app")
        os.environ.update(DATABASE_URL="postgresql://example.invalid/db", SECRET_KEY="")
        with self.assertRaisesRegex(RuntimeError, "SECRET_KEY"):
            runpy.run_module("backend.app")

    def test_owner_viewer_checks_signature_page_and_phone_permission(self):
        path = "/api/owner/registrations?page=0&phones=0"
        login = self.client.post("/api/auth/register", json=ACCOUNT).json
        self.assertEqual(self.client.get(path).status_code, 404)
        directory = self.path.parent / "viewer"
        key = pair_viewer(directory).read_text()
        self.assertEqual(pair_viewer(directory).read_text(), key)
        self.app.config["VIEWER_PUBLIC_KEY"] = key
        private = load_pem_private_key((directory / "viewer-private.pem").read_bytes(), None)
        now = int(time.time())

        def headers(**updates):
            claims = dict(iss="bhoomisense-viewer", aud="bhoomisense-registrations",
                          page=0, phones=False, iat=now, exp=now + 60)
            claims.update(updates)
            return {"Authorization": "Bearer " + jwt.encode(claims, private, algorithm="EdDSA")}

        for invalid in ({}, {"Authorization": "Bearer " + login["token"]}, headers(page=1),
                        headers(phones=True), headers(iat=now-120, exp=now-60),
                        headers(exp=now+600), headers(aud="another-app")):
            self.assertEqual(self.client.get(path, headers=invalid).status_code, 401)
        result = self.client.get(path, headers={**headers(), "Origin": "https://example.org"})
        self.assertEqual(result.status_code, 200)
        self.assertNotIn("Access-Control-Allow-Origin", result.headers)
        self.assertIn("no-store", result.headers["Cache-Control"])
        self.assertEqual(result.json["total"], 1)
        record = result.json["users"][0]
        self.assertEqual(set(record), {"id", "name", "city", "email", "phone", "created_at"})
        self.assertIsNone(record["phone"])
        self.assertEqual(record["email"], login["user"]["email"])
        full = self.client.get(path[:-1]+"1", headers=headers(phones=True))
        self.assertEqual(full.json["users"][0]["phone"], ACCOUNT["phone"])
        self.app.config["VIEWER_PUBLIC_KEY"] = pair_viewer(directory / "new").read_text()
        self.assertEqual(self.client.get(path, headers=headers()).status_code, 401)

    def test_partial_sensor_updates_survive_restart(self):
        initial = self.client.get("/api/dashboard-data").json
        self.assertEqual(initial["history"], [])
        self.assertEqual(initial["latest"]["moisture"], "N/A")
        self.assertEqual(self.client.post("/data", json={"nitrogen": "80.5", "ph": 7}).status_code, 200)
        self.restart()
        invalid = self.client.post("/data", json={"nitrogen": 111, "ph": "bad"})
        self.assertEqual(invalid.status_code, 400)
        update = self.client.post("/data", json={"moisture": 0, "ph": None})
        self.assertEqual(update.status_code, 200)
        result = self.client.get("/api/dashboard-data").json
        self.assertEqual(len(result["history"]), 2)
        before, after = result["history"]
        self.assertEqual(before["ph"], 7)
        self.assertEqual(after["ph"], "N/A")
        self.assertEqual(after["moisture"], 0)
        self.assertEqual(result["latest"]["nitrogen"], 80.5)
        self.assertEqual(result["latest"]["ph"], "N/A")
        self.assertEqual(datetime.fromisoformat(after["timestamp"]).tzinfo, timezone.utc)

    def test_assistant_uses_latest_saved_snapshot(self):
        self.assertEqual(self.client.post("/data", json={"nitrogen": 70}).status_code, 200)
        self.assertEqual(self.client.post("/data", json={"nitrogen": 75}).status_code, 200)
        with patch("backend.chatbot.ask_crop_chatbot", return_value=("OK", "local")) as chat:
            self.restart()
            response = self.client.post("/api/chat", json={"message": "Check the sensors"})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(chat.call_args.kwargs["sensor_data"]["nitrogen"], 75)

    def test_dashboard_returns_newest_50_in_chronological_order(self):
        for n in range(53):
            response = self.client.post("/data", json={"moisture": n})
            self.assertEqual(response.status_code, 200)
        self.restart()
        result = self.client.get("/api/dashboard-data").json
        self.assertEqual(result["latest"]["moisture"], 52)
        self.assertEqual([row["moisture"] for row in result["history"]], list(range(3, 53)))
        with closing(sqlite3.connect(self.path)) as conn:
            count = conn.execute("SELECT COUNT(*) FROM bhoomi_sensor_readings").fetchone()[0]
        self.assertEqual(count, 53)

    def test_concurrent_updates_preserve_all_readings(self):
        readings = {"nitrogen": 60, "ph": 6.5, "moisture": 35, "temperature": 25}
        codes = self.concurrent_posts("/data", [{key: value} for key, value in readings.items()])
        self.assertEqual(codes, [200] * len(readings))
        result = self.client.get("/api/dashboard-data").json
        self.assertEqual(len(result["history"]), len(readings))
        for key, value in readings.items():
            self.assertEqual(result["latest"][key], value)
