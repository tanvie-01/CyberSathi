import os
import sqlite3

import pytest
from cryptography.exceptions import InvalidTag
from app.encrypted_profiles import EncryptedProfileStore


def test_profile_round_trip_and_no_plaintext_in_database(tmp_path):
    database = tmp_path / 'profiles.sqlite'
    key = os.urandom(32)
    store = EncryptedProfileStore(database, key, 'v1')
    store.save('profile-1', {'ssid': 'UniqueSecretSSID-পরীক্ষা', 'bssid': '12:34:56:78:90:ab'})
    loaded = store.load('profile-1')
    assert loaded is not None
    assert loaded['ssid'] == 'UniqueSecretSSID-পরীক্ষা'
    assert b'UniqueSecretSSID' not in database.read_bytes()
    assert b'12:34:56:78:90:ab' not in database.read_bytes()
    assert key not in database.read_bytes()
    assert store.load('missing') is None


def test_wrong_key_tampering_and_record_swap_fail(tmp_path):
    database = tmp_path / 'profiles.sqlite'
    key = os.urandom(32)
    store = EncryptedProfileStore(database, key, 'v1')
    store.save('one', {'ssid': 'first'})
    store.save('two', {'ssid': 'second'})
    with pytest.raises(InvalidTag):
        EncryptedProfileStore(database, os.urandom(32), 'v1').load('one')
    with sqlite3.connect(database) as con:
        con.execute("UPDATE encrypted_wifi_profiles SET nonce=(SELECT nonce FROM encrypted_wifi_profiles WHERE profile_id='one'), ciphertext=(SELECT ciphertext FROM encrypted_wifi_profiles WHERE profile_id='one') WHERE profile_id='two'")
    with pytest.raises(InvalidTag):
        store.load('two')


def test_update_uses_fresh_nonce_and_key_id_is_checked(tmp_path):
    database = tmp_path / 'profiles.sqlite'
    key = os.urandom(32)
    store = EncryptedProfileStore(database, key, 'v1')
    store.save('one', {'ssid': 'first'})
    with sqlite3.connect(database) as con:
        first = con.execute('SELECT nonce FROM encrypted_wifi_profiles').fetchone()[0]
    store.save('one', {'ssid': 'second'})
    with sqlite3.connect(database) as con:
        second = con.execute('SELECT nonce FROM encrypted_wifi_profiles').fetchone()[0]
    assert first != second
    assert store.load('one') == {'ssid': 'second'}
    with pytest.raises(ValueError):
        EncryptedProfileStore(database, key, 'v2').load('one')


def test_rotate_key_reencrypts_profiles_with_fresh_nonces_and_new_key_id(tmp_path):
    database = tmp_path / 'profiles.sqlite'
    old_key = os.urandom(32)
    new_key = os.urandom(32)
    store = EncryptedProfileStore(database, old_key, 'v1')
    store.save('one', {'ssid': 'Alpha-Net', 'security': 'WPA2'})
    store.save('two', {'ssid': 'Beta-Net', 'security': 'WPA3'})
    with sqlite3.connect(database) as con:
        old_rows = dict(con.execute('SELECT profile_id, nonce FROM encrypted_wifi_profiles').fetchall())

    assert store.rotate_key(new_key, 'v2') == 2
    assert store.key_id == 'v2'
    assert store.load('one') == {'ssid': 'Alpha-Net', 'security': 'WPA2'}
    assert store.load('two') == {'ssid': 'Beta-Net', 'security': 'WPA3'}
    assert b'Alpha-Net' not in database.read_bytes()
    assert new_key not in database.read_bytes()

    with sqlite3.connect(database) as con:
        rows = con.execute('SELECT profile_id, key_id, nonce FROM encrypted_wifi_profiles').fetchall()
        assert all(key_id == 'v2' and nonce != old_rows[pid] for pid, key_id, nonce in rows)

    with pytest.raises(ValueError):
        EncryptedProfileStore(database, old_key, 'v1').load('one')


def test_rotate_key_rolls_back_atomically_on_callback_failure(tmp_path):
    database = tmp_path / 'profiles.sqlite'
    old_key = os.urandom(32)
    new_key = os.urandom(32)
    store = EncryptedProfileStore(database, old_key, 'v1')
    store.save('one', {'ssid': 'Stable-Net'})

    def fail_key_save():
        raise OSError('disk full')

    with pytest.raises(OSError):
        store.rotate_key(new_key, 'v2', on_commit=fail_key_save)

    assert store.key_id == 'v1'
    assert EncryptedProfileStore(database, old_key, 'v1').load('one') == {'ssid': 'Stable-Net'}
