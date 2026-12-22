"""Run the real token verifier with local keys, without contacting Google."""

import time
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

from backend import google_identity


CLIENT_ID = "1234-test.apps.googleusercontent.com"


class GoogleIdentityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.signer = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    def setUp(self):
        self.keys = self.enterContext(patch.object(google_identity._keys, "get_signing_keys"))
        self.keys.return_value = [SimpleNamespace(key_id="local", key=self.signer.public_key())]
        now = int(time.time())
        self.claims = dict(
            aud=CLIENT_ID, iss="https://accounts.google.com", exp=now + 3600, iat=now,
            email="Asha@Example.test", sub="123", email_verified=True, name=" Asha ",
        )

    def token(self, **changes):
        return jwt.encode({**self.claims, **changes}, self.signer, algorithm="RS256", headers={"kid": "local"})

    def test_accepts_only_public_web_client_id_format(self):
        self.assertEqual(google_identity.public_client_id(f" {CLIENT_ID} "), CLIENT_ID)
        for invalid in ("", "secret", "https://example.test", CLIENT_ID + ".example.test"):
            self.assertEqual(google_identity.public_client_id(invalid), "")

    def test_valid_identity(self):
        for issuer in ("accounts.google.com", "https://accounts.google.com"):
            token = self.token(iss=issuer, azp=CLIENT_ID)
            self.assertEqual(google_identity.verify_google_identity(token, CLIENT_ID), {
                "subject": "123", "email": "asha@example.test", "name": "Asha",
            })

    def test_rejects_invalid_claims_and_signature(self):
        for changes in (
            dict(iss="example.test"), dict(aud="other"), dict(aud=[CLIENT_ID]), dict(azp="other"),
            dict(exp=1), dict(iat=int(time.time()) + 3600), dict(sub=""), dict(sub=None),
            dict(email_verified=False), dict(email_verified="true"), dict(email_verified=1),
            dict(email="bad"), dict(email=None), dict(email="x\x00@example.test"),
        ):
            with self.subTest(changes=changes):
                self.assertIsNone(google_identity.verify_google_identity(self.token(**changes), CLIENT_ID))
        self.keys.return_value = []
        self.assertIsNone(google_identity.verify_google_identity(self.token(), CLIENT_ID))
        other = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        self.keys.return_value = [SimpleNamespace(key_id="local", key=other.public_key())]
        self.assertIsNone(google_identity.verify_google_identity(self.token(), CLIENT_ID))

    def test_malformed_input_and_local_sessions_never_fetch_keys(self):
        local = jwt.encode(self.claims, "local-test-only", algorithm="HS256", headers={"kid": "local"})
        for token in (None, [], {}, 5, "", "broken", "x" * 8193, local):
            self.assertIsNone(google_identity.verify_google_identity(token, CLIENT_ID))
        self.keys.assert_not_called()

    def test_key_service_outage(self):
        self.keys.side_effect = jwt.PyJWKClientConnectionError("offline")
        with self.assertRaises(google_identity.GoogleUnavailable):
            google_identity.verify_google_identity(self.token(), CLIENT_ID)
