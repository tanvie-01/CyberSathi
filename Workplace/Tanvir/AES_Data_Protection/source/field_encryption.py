"""AES-256-GCM authenticated field encryption used by encrypted_profiles.py."""
import base64
import os
from dataclasses import dataclass
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


@dataclass(frozen=True)
class EncryptedField:
    version: int
    key_id: str
    nonce: str
    ciphertext: str


def _aad(key_id: str, context: str) -> bytes:
    if not key_id or not context or '\0' in key_id or '\0' in context:
        raise ValueError('Key identifier and field context are required')
    return f'cybersathi-field-v1\0{key_id}\0{context}'.encode('utf-8')


def encrypt_field(key: bytes, key_id: str, context: str, value: str) -> EncryptedField:
    if len(key) != 32:
        raise ValueError('AES-256 requires a 32-byte key')
    associated_data = _aad(key_id, context)
    nonce = os.urandom(12)
    encrypted = AESGCM(key).encrypt(nonce, value.encode('utf-8'), associated_data)
    return EncryptedField(1, key_id, base64.b64encode(nonce).decode('ascii'), base64.b64encode(encrypted).decode('ascii'))


def decrypt_field(key: bytes, record: EncryptedField, context: str) -> str:
    if len(key) != 32 or record.version != 1:
        raise ValueError('Unsupported key or record version')
    nonce = base64.b64decode(record.nonce, validate=True)
    ciphertext = base64.b64decode(record.ciphertext, validate=True)
    if len(nonce) != 12:
        raise ValueError('Invalid nonce')
    return AESGCM(key).decrypt(nonce, ciphertext, _aad(record.key_id, context)).decode('utf-8')
