"""Google sign-in integration checks with a disposable account database."""

import os
import runpy
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from backend.google_identity import GoogleUnavailable


CLIENT_ID = "1234-test.apps.googleusercontent.com"
PROFILE = dict(name="Asha", city="Patna", phone="1234567890")
IDENTITY = dict(subject="google-1", email="asha@example.test", name="Google Name")
ACCOUNT = dict(PROFILE, email=IDENTITY["email"], password="test-only-password")


class GoogleAuthTests(unittest.TestCase):
    def setUp(self):
        path = Path(self.enterContext(TemporaryDirectory())) / "accounts.sqlite3"
        self.enterContext(patch.dict(os.environ, {
            "DATABASE_URL": "sqlite:///" + path.as_posix(),
            "SECRET_KEY": "test-only-key", "GOOGLE_CLIENT_ID": CLIENT_ID, "RENDER": "",
            "PYTHON_DOTENV_DISABLED": "1", "BHOOMI_ADMIN_USER_ID": "",
        }))
        self.enterContext(patch.dict("sys.modules", {
            "backend.ml_service": SimpleNamespace(ml_service=None),
        }))
        self.verify = self.enterContext(patch("backend.google_identity.verify_google_identity"))
        self.verify.return_value = IDENTITY
        self.start()
        self.assertEqual(Path(self.db.engine.url.database), path)

    def start(self):
        module = runpy.run_module("backend.app")
        self.db = module["db"]
        self.addCleanup(self.db.engine.dispose)
        self.app = module["app"]
        self.app.testing = True
        self.client = self.app.test_client()

    def google(self, **values):
        response = self.client.post("/api/auth/google", json={"credential": "test-id-token", **values})
        self.assertIn("no-store", response.headers["Cache-Control"])
        self.assertNotIn("test-id-token", response.get_data(as_text=True))
        return response

    def register_existing(self):
        self.assertEqual(self.client.post("/api/auth/register", json=ACCOUNT).status_code, 201)
        return self.db.login_record(ACCOUNT["email"])["id"]

    def test_configuration_missing_and_invalid_credentials(self):
        endpoint = "/api/auth/google/config"
        self.assertEqual(self.client.get(endpoint).json, {"client_id": CLIENT_ID})
        self.app.config["GOOGLE_CLIENT_ID"] = ""
        self.assertEqual(self.client.get(endpoint).json, {"client_id": ""})
        self.assertEqual(self.google().status_code, 503)
        self.verify.assert_not_called()
        self.app.config["GOOGLE_CLIENT_ID"] = CLIENT_ID
        self.assertEqual(self.client.post("/api/auth/google", data="credential=bad").status_code, 400)
        self.assertEqual(self.google(action="unsupported").status_code, 400)
        self.verify.return_value = None
        self.assertEqual(self.google(action="register", **ACCOUNT).status_code, 401)
        self.verify.assert_called_once_with("test-id-token", CLIENT_ID)
        self.verify.side_effect = GoogleUnavailable
        self.assertEqual(self.google().status_code, 503)
        self.assertIsNone(self.db.login_record(ACCOUNT["email"]))

    def test_registration_requires_complete_profile_and_ignores_spoofed_fields(self):
        self.assertEqual(self.google().json, dict(next="register", email=ACCOUNT["email"], name=IDENTITY["name"]))
        for changes in ({"city": None}, {"name": "  "}, {"phone": "x"*51}, {"city": "\x00"}):
            result = self.google(action="register", **{**PROFILE, **changes})
            self.assertEqual(result.status_code, 400)
        self.assertIsNone(self.db.login_record(ACCOUNT["email"]))
        created = self.google(action="register", email="different@example.test", password=ACCOUNT["password"],
                              sub="other", is_admin=True, **PROFILE)
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.json["user"], dict(name="Asha", city="Patna", email=ACCOUNT["email"]))
        self.assertIsNone(self.db.login_record("different@example.test"))
        self.assertEqual(self.client.post("/api/auth/login", json=ACCOUNT).status_code, 401)
        self.db.engine.dispose()
        self.start()
        login = self.google()
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json["user"], created.json["user"])
        headers = {"Authorization": "Bearer " + login.json["token"]}
        self.assertEqual(self.client.get("/api/profile", headers=headers).json["user"]["phone"], PROFILE["phone"])

    def test_link_requires_existing_password_and_preserves_workspace(self):
        uid = self.register_existing()
        farm = self.db.create_farm(uid, dict(name="North", location="Bihar", area_hectares=1))
        self.assertTrue(self.db.save_recommendation(uid, 0, farm["id"], {"N": 10}, {"crop": "Rice"}))
        self.assertEqual(self.google().json, dict(next="link", email=ACCOUNT["email"]))
        self.assertEqual(self.google(action="register", **PROFILE).status_code, 409)
        self.assertEqual(self.google(action="link", password="wrong").status_code, 401)
        self.assertEqual(self.google().json["next"], "link")
        linked = self.google(action="link", password=ACCOUNT["password"])
        self.assertEqual(linked.status_code, 200)
        self.assertEqual(linked.json["user"]["name"], PROFILE["name"])
        self.assertEqual(self.client.post("/api/auth/login", json=ACCOUNT).status_code, 200)
        self.db.contact_details(uid, 0, {"name": "Updated"})
        self.verify.return_value = dict(IDENTITY, email="changed@example.test")
        login = self.google()
        self.assertEqual(login.json["user"]["name"], "Updated")
        headers = {"Authorization": "Bearer " + login.json["token"]}
        self.assertEqual(self.client.get("/api/farms", headers=headers).json["farms"][0]["id"], farm["id"])
        self.assertEqual(self.client.get("/api/recommendations", headers=headers).json["total"], 1)
        self.verify.return_value = dict(IDENTITY, subject="different-google-account")
        self.assertEqual(self.google().status_code, 409)
        self.assertEqual(self.google(action="link", password=ACCOUNT["password"]).status_code, 409)

    def test_owner_must_still_unlock_admin(self):
        self.app.config["ADMIN_USER_ID"] = self.register_existing()
        linked = self.google(action="link", password=ACCOUNT["password"])
        self.assertNotIn("admin_token", linked.json)
        login = self.google()
        self.assertTrue(login.json["user"]["is_admin"])
        self.assertNotIn("admin_token", login.json)
        headers = {"Authorization": "Bearer " + login.json["token"]}
        self.assertEqual(self.client.post("/api/admin/users", headers=headers, json={}).status_code, 401)
        unlock = self.client.post("/api/admin/unlock", headers=headers, json={"password": ACCOUNT["password"]})
        self.assertIn("admin_token", unlock.json)

    def test_moderation_cannot_be_bypassed_and_deletion_removes_link(self):
        uid = self.register_existing()
        self.assertEqual(self.db.manage_user("owner", uid, "block", 0), "ok")
        self.assertEqual(self.google(action="link", password=ACCOUNT["password"]).status_code, 403)
        self.assertFalse(self.db.link_google_account(uid, 1, IDENTITY["subject"]))
        self.assertEqual(self.db.manage_user("owner", uid, "unblock", 1), "ok")
        self.assertFalse(self.db.link_google_account(uid, 0, IDENTITY["subject"]))
        linked = self.google(action="link", password=ACCOUNT["password"])
        token = {"token": linked.json["token"]}
        self.assertEqual(self.db.manage_user("owner", uid, "block", 2), "ok")
        self.assertEqual(self.google().status_code, 403)
        self.assertEqual(self.db.manage_user("owner", uid, "unblock", 3), "ok")
        self.assertEqual(self.client.post("/api/auth/verify", json=token).status_code, 401)
        self.assertEqual(self.google().status_code, 200)
        self.assertEqual(self.db.manage_user("owner", uid, "delete", 4), "ok")
        self.assertEqual(self.google().json["next"], "register")
        self.assertNotEqual(self.register_existing(), uid)
        self.assertEqual(self.google().json["next"], "link")

    def test_identity_conflict_rolls_back_entire_registration(self):
        self.assertEqual(self.google(action="register", **PROFILE).status_code, 201)
        other = "other@example.test"
        self.assertIsNone(self.db.create_user(email=other, password_hash="unused",
                                              google_subject=IDENTITY["subject"], **PROFILE))
        self.assertIsNone(self.db.login_record(other))
