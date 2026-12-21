"""Prepare a desktop viewer key locally. Never upload the private key."""

import os
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import (
    Encoding, NoEncryption, PrivateFormat, PublicFormat, load_pem_private_key,
)


def pair_viewer(folder):
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    private_file = folder / "viewer-private.pem"
    if private_file.exists():
        key = load_pem_private_key(private_file.read_bytes(), password=None)
        if not isinstance(key, Ed25519PrivateKey):
            raise ValueError("The existing viewer key is not an Ed25519 key.")
    else:
        key = Ed25519PrivateKey.generate()
        fd = os.open(private_file, os.O_CREAT | os.O_WRONLY | os.O_EXCL, 0o600)
        with os.fdopen(fd, "wb") as out:
            out.write(key.private_bytes(Encoding.PEM, PrivateFormat.PKCS8, NoEncryption()))
    public_hex = key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw).hex()
    public_file = folder / "viewer-public.txt"
    public_file.write_text(public_hex, encoding="ascii")
    return public_file


if __name__ == "__main__":
    public_file = pair_viewer(Path(__file__).resolve().parent / "instance")
    print(f"Set BHOOMI_VIEWER_PUBLIC_KEY on the backend from {public_file}.")
    print("Keep viewer-private.pem on this computer.")
