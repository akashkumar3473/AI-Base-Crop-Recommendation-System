"""Admin API integration tests. All records and signing keys are test-only."""

import os
import runpy
import time
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from werkzeug.security import generate_password_hash

from backend.database import users


OWNER = dict(name="Owner", email="owner@example.test", phone="1111111111",
             city="Chhapra", password="owner-test-password")
FARMER = dict(name="Farmer", email="farmer@example.test", phone="2222222222",
              city="Patna", password="farmer-test-password")


class AdminTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.enterClassContext(patch.dict("sys.modules", {
            "backend.ml_service": SimpleNamespace(ml_service=None),
        }))

    def setUp(self):
        self.path = Path(self.enterContext(TemporaryDirectory())) / "admin.sqlite3"
        with patch.dict(os.environ, {
            "DATABASE_URL": f"sqlite:///{self.path.as_posix()}",
            "SECRET_KEY": "admin-tests-only", "RENDER": "",
            "BHOOMI_VIEWER_PUBLIC_KEY": "", "BHOOMI_ADMIN_USER_ID": "",
        }):
            module = runpy.run_module("backend.app")
        self.db = module["db"]
        self.addCleanup(self.db.engine.dispose)
        self.assertEqual(self.db.engine.dialect.name, "sqlite")
        self.assertEqual(Path(self.db.engine.url.database), self.path)
        self.app = module["app"]
        self.app.testing = True
        self.client = self.app.test_client()
        fields = OWNER.copy()
        fields["password_hash"] = generate_password_hash(fields.pop("password"))
        self.owner_id = self.db.create_user(**fields)["id"]
        self.app.config["ADMIN_USER_ID"] = self.owner_id

    def login(self, account=OWNER):
        result = self.client.post("/api/auth/login", json=account)
        self.assertEqual(result.status_code, 200)
        if "admin_token" in result.json:
            self.assertIn("no-store", result.headers["Cache-Control"])
        return result.json

    def admin(self, token, endpoint="users", **data):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        if endpoint == "users":
            data = {"page": 1, "search": "", "phones": False, **data}
        return self.client.post(f"/api/admin/{endpoint}", headers=headers, json=data)

    def farmer_row(self, admin_token):
        result = self.admin(admin_token, search=FARMER["email"])
        self.assertEqual(result.status_code, 200)
        row, = result.json["users"]
        return row

    def manage(self, token, row, action, **extra):
        return self.admin(token, "users/manage", user_id=row["id"], version=row["version"],
                          action=action, **extra)

    def assert_denied(self, response):
        self.assertIn(response.status_code, (401, 403))
        self.assertNotIn("users", response.json)
        self.assertNotIn("admin_token", response.json)
        self.assertNotIn(OWNER["email"], response.get_data(as_text=True))

    def test_only_owner_can_unlock_after_session_restore(self):
        login = self.login()
        self.assertTrue(login["user"]["is_admin"])
        self.assertGreater(login["admin_expires_at"], time.time())
        normal = login["token"]
        self.assertNotEqual(login["admin_token"], normal)
        restored = self.client.post("/api/auth/verify", json={"token": normal})
        self.assertTrue(restored.json["user"]["is_admin"])
        self.assertNotIn("admin_token", restored.json)
        self.assert_denied(self.admin(normal))
        wrong = self.admin(normal, "unlock", password="incorrect")
        self.assertEqual(wrong.status_code, 401)
        self.assert_denied(wrong)
        unlocked = self.admin(normal, "unlock", password=OWNER["password"])
        self.assertEqual(unlocked.status_code, 200)
        self.assertIn("no-store", unlocked.headers["Cache-Control"])
        self.assertEqual(self.admin(unlocked.json["admin_token"]).status_code, 200)
        # An admin token cannot serve as a normal session to renew itself.
        verify = self.client.post("/api/auth/verify", json={"token": login["admin_token"]})
        self.assertEqual(verify.status_code, 401)

    def test_registration_fields_and_user_tokens_cannot_grant_admin(self):
        spoof = dict(FARMER, is_admin=True, role="admin", id=self.owner_id)
        signup = self.client.post("/api/auth/register", json=spoof)
        self.assertEqual(signup.status_code, 201)
        login = self.login(spoof)
        verified = self.client.post("/api/auth/verify", json={"token": login["token"]})
        for data in (signup.json, login, verified.json):
            self.assertFalse(data["user"].get("is_admin"))
            self.assertNotIn("admin_token", data)
        for token in (None, "invalid", signup.json["token"], login["token"]):
            self.assert_denied(self.admin(token, phones=True))
        unlock = self.admin(login["token"], "unlock", password=FARMER["password"])
        self.assertEqual(unlock.status_code, 403)
        self.assert_denied(unlock)

    def test_revoking_owner_blocks_existing_tokens(self):
        login = self.login()
        for owner_id in ("", "f" * 32):
            self.app.config["ADMIN_USER_ID"] = owner_id
            self.assert_denied(self.admin(login["admin_token"]))
            self.assert_denied(self.admin(login["token"], "unlock", password=OWNER["password"]))
            self.assertNotIn("admin_token", self.login())

    def test_reusing_deleted_owner_email_does_not_restore_rights(self):
        login = self.login()
        with self.db.engine.begin() as connection:
            connection.execute(users.delete().where(users.c.id == self.owner_id))
        self.assert_denied(self.admin(login["admin_token"]))
        self.assertEqual(self.client.post("/api/auth/register", json=OWNER).status_code, 201)
        self.assertNotIn("admin_token", self.login())
        self.assert_denied(self.admin(login["token"], "unlock", password=OWNER["password"]))

    def test_registration_details_are_private_and_phones_are_opt_in(self):
        token = self.login()["admin_token"]
        result = self.admin(token)
        self.assertEqual(result.status_code, 200)
        self.assertIn("no-store", result.headers["Cache-Control"])
        row, = result.json["users"]
        self.assertEqual(row["id"], self.owner_id)
        self.assertEqual(row["email"], OWNER["email"])
        self.assertTrue(row["created_at"])
        self.assertIsNone(row["phone"])
        self.assertNotIn(OWNER["phone"], result.get_data(as_text=True))
        full = self.admin(token, phones=True)
        self.assertEqual(full.json["users"][0]["phone"], OWNER["phone"])
        for response in (result, full):
            self.assertNotIn("password", response.get_data(as_text=True))

    def test_search_and_pagination_cover_every_account(self):
        for n in range(21):
            self.db.create_user(name=f"Grower {n}", email=f"grower{n}@example.test",
                                password_hash="unused", city="Patna", phone="3333333333")
        token = self.login()["admin_token"]
        first = self.admin(token, search="pAtNa").json
        second = self.admin(token, search="patna", page=2).json
        self.assertEqual((first["total"], first["matched"]), (22, 21))
        self.assertEqual((first["recent"], first["cities"], first["page_size"]), (22, 2, 20))
        self.assertEqual((len(first["users"]), len(second["users"])), (20, 1))
        emails = {row["email"] for row in first["users"] + second["users"]}
        self.assertEqual(emails, {f"grower{n}@example.test" for n in range(21)})
        for query in ("nobody", "%", "_"):
            self.assertEqual(self.admin(token, search=query).json["users"], [])

    def test_invalid_query_types_fail_closed(self):
        token = self.login()["admin_token"]
        for invalid in ({"page": 0}, {"page": True}, {"page": "1"},
                        {"phones": "false"}, {"phones": 1}, {"search": ["city"]}):
            with self.subTest(invalid=invalid):
                result = self.admin(token, **invalid)
                self.assertEqual(result.status_code, 400)
                self.assertNotIn("users", result.json)

    def test_management_needs_current_owner_admin_token_and_protects_owner(self):
        owner = self.login()
        token = owner["admin_token"]
        self_row, = self.admin(token).json["users"]
        farmer = self.client.post("/api/auth/register", json=FARMER).json
        target = self.farmer_row(token)
        for action in ("block", "unblock", "delete"):
            extra = {"password": OWNER["password"]} if action == "delete" else {}
            with self.subTest(action=action):
                for invalid in (None, "invalid", farmer["token"], owner["token"]):
                    self.assert_denied(self.manage(invalid, target, action, **extra))
                self.assertEqual(self.manage(token, self_row, action, **extra).status_code, 403)
        self.assertEqual(self.farmer_row(token), target)
        self.app.config["ADMIN_USER_ID"] = ""
        self.assert_denied(self.manage(token, target, "block"))

    def test_management_rejects_invalid_inputs_and_unknown_users(self):
        token = self.login()["admin_token"]
        self.client.post("/api/auth/register", json=FARMER)
        target = self.farmer_row(token)
        data = {"user_id": target["id"], "version": target["version"], "action": "block"}
        for field in data:
            incomplete = data.copy()
            del incomplete[field]
            self.assertEqual(self.admin(token, "users/manage", **incomplete).status_code, 400)
        for invalid in ({"user_id": "A" * 32}, {"user_id": "short"}, {"user_id": None},
                        {"version": -1}, {"version": False}, {"version": "0"},
                        {"action": "promote"}, {"action": ["block"]}):
            with self.subTest(invalid=invalid):
                result = self.admin(token, "users/manage", **{**data, **invalid})
                self.assertEqual(result.status_code, 400)
        unknown = dict(target, id="0" * 32)
        self.assertEqual(self.manage(token, unknown, "block").status_code, 404)
        self.assertEqual(self.farmer_row(token), target)

    def test_block_and_unblock_revoke_old_sessions_and_reject_stale_changes(self):
        token = self.login()["admin_token"]
        original = self.client.post("/api/auth/register", json=FARMER).json["token"]
        active = self.farmer_row(token)
        self.assertIs(active["blocked"], False)
        self.assertEqual(active["version"], 0)
        self.assertEqual(self.manage(token, active, "unblock").status_code, 409)
        self.assertEqual(self.manage(token, active, "block").status_code, 200)
        blocked = self.farmer_row(token)
        self.assertIs(blocked["blocked"], True)
        self.assertGreater(blocked["version"], active["version"])
        self.assertEqual(self.manage(token, blocked, "block").status_code, 409)
        self.assertEqual(self.manage(token, active, "unblock").status_code, 409)
        attempt = self.client.post("/api/auth/login", json=FARMER)
        self.assertEqual(attempt.status_code, 403)
        self.assertNotIn("token", attempt.json)
        self.assert_denied(self.client.post("/api/auth/verify", json={"token": original}))
        self.assertEqual(self.manage(token, blocked, "unblock").status_code, 200)
        restored = self.farmer_row(token)
        self.assertIs(restored["blocked"], False)
        self.assertGreater(restored["version"], blocked["version"])
        self.assertEqual(self.manage(token, active, "block").status_code, 409)
        self.assertEqual(self.manage(token, blocked, "delete", password=OWNER["password"]).status_code, 409)
        self.assert_denied(self.client.post("/api/auth/verify", json={"token": original}))
        fresh = self.login(FARMER)["token"]
        self.assertEqual(self.client.post("/api/auth/verify", json={"token": fresh}).status_code, 200)

    def test_delete_requires_owner_password_and_releases_email_only(self):
        token = self.login()["admin_token"]
        original = self.client.post("/api/auth/register", json=FARMER).json["token"]
        target = self.farmer_row(token)
        self.assertIn(self.manage(token, target, "delete").status_code, (400, 403))
        wrong = self.manage(token, target, "delete", password=FARMER["password"])
        self.assertEqual(wrong.status_code, 403)
        self.assertEqual(wrong.json["code"], "wrong_password")
        self.assertEqual(self.farmer_row(token), target)
        deleted = self.manage(token, target, "delete", password=OWNER["password"])
        self.assertEqual(deleted.status_code, 200)
        self.assertIn("no-store", deleted.headers["Cache-Control"])
        self.assertEqual(self.admin(token, search=FARMER["email"]).json["matched"], 0)
        signup = self.client.post("/api/auth/register", json=FARMER)
        self.assertEqual(signup.status_code, 201)
        self.assertNotEqual(self.farmer_row(token)["id"], target["id"])
        self.assert_denied(self.client.post("/api/auth/verify", json={"token": original}))
        self.assertEqual(self.manage(token, target, "delete", password=OWNER["password"]).status_code, 404)
        self.assertEqual(self.client.post("/api/auth/verify", json={"token": signup.json["token"]}).status_code, 200)
