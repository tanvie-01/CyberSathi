import base64
import os
from dataclasses import replace

import pytest
from cryptography.exceptions import InvalidTag
from app.field_encryption import decrypt_field, encrypt_field


def test_round_trip_unicode():
    key = os.urandom(32)
    record = encrypt_field(key, 'key-v1', 'wifi.profile', 'বাংলা profile')
    assert decrypt_field(key, record, 'wifi.profile') == 'বাংলা profile'


def test_wrong_key_context_or_key_id_fails_authentication():
    key = os.urandom(32)
    record = encrypt_field(key, 'key-v1', 'wifi.profile', 'example')
    for test_key, test_record, context in [(os.urandom(32), record, 'wifi.profile'), (key, record, 'other'), (key, replace(record, key_id='key-v2'), 'wifi.profile')]:
        with pytest.raises(InvalidTag):
            decrypt_field(test_key, test_record, context)


def test_modified_ciphertext_is_rejected():
    key = os.urandom(32)
    record = encrypt_field(key, 'key-v1', 'field', 'secret')
    raw = bytearray(base64.b64decode(record.ciphertext))
    raw[-1] ^= 1
    with pytest.raises(InvalidTag):
        decrypt_field(key, replace(record, ciphertext=base64.b64encode(raw).decode()), 'field')


def test_random_nonce_is_not_reused_in_sample():
    key = os.urandom(32)
    nonces = {encrypt_field(key, 'key-v1', 'field', 'same').nonce for _ in range(1000)}
    assert len(nonces) == 1000


def test_rejects_non_256_bit_key():
    with pytest.raises(ValueError):
        encrypt_field(b'short', 'key-v1', 'field', 'value')
