"""Validate Google Identity Services ID tokens before resolving local accounts."""

import re

import jwt


_keys = jwt.PyJWKClient("https://www.googleapis.com/oauth2/v3/certs", timeout=5)
_issuers = ("accounts.google.com", "https://accounts.google.com")


class GoogleUnavailable(Exception):
    """The provider's public signing keys could not be retrieved."""


def public_client_id(value):
    # Never return an arbitrary environment variable (e.g. a misplaced secret).
    value = value.strip()
    if re.fullmatch(r"[0-9]+(?:-[a-zA-Z0-9_-]+)?\.apps\.googleusercontent\.com", value):
        return value
    return ""


def verify_google_identity(credential, client_id):
    """Return only the verified identity fields needed by BhoomiSense."""
    if not client_id or not isinstance(credential, str) or not 0 < len(credential) <= 8192:
        return None
    try:
        header = jwt.get_unverified_header(credential)
    except (jwt.InvalidTokenError, ValueError, RecursionError):
        return None
    kid = header.get("kid")
    if header.get("alg") != "RS256" or not isinstance(kid, str) or not 0 < len(kid) <= 128:
        return None
    try:
        # Use PyJWT's cached key set. An unknown key ID must not force a refetch.
        key = _keys.match_kid(_keys.get_signing_keys(), kid)
    except (jwt.PyJWTError, OSError, ValueError, TypeError) as exc:
        raise GoogleUnavailable from exc
    if key is None:
        return None
    try:
        claims = jwt.decode(
            credential, key.key, algorithms=["RS256"], audience=client_id, issuer=_issuers,
            options={"strict_aud": True, "require": ["iss", "aud", "iat", "exp", "sub", "email"]},
        )
    except (jwt.InvalidTokenError, ValueError, TypeError, OverflowError, RecursionError):
        return None
    if claims.get("email_verified") is not True or claims.get("azp", client_id) != client_id:
        return None
    subject = claims["sub"]
    email = claims["email"]
    if not isinstance(subject, str) or not 0 < len(subject) <= 255 or not subject.isprintable() or not subject.strip():
        return None
    if not isinstance(email, str):
        return None
    email = email.strip().lower()
    if len(email) > 320 or not re.fullmatch(r"[^@\s\x00]+@[^@\s\x00]+", email):
        return None
    name = claims.get("name")
    return {"subject": subject, "email": email, "name": name.strip()[:200] if isinstance(name, str) else ""}
