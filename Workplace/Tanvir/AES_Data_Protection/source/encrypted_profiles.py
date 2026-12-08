"""Encrypted SQLite storage for trusted Wi-Fi profiles.

Keys are supplied by the caller and are never written to the database.
"""
import json
import sqlite3
from pathlib import Path

from app.field_encryption import EncryptedField, decrypt_field, encrypt_field


class EncryptedProfileStore:
    def __init__(self, database: Path, key: bytes, key_id: str):
        if len(key) != 32 or not key_id or '\0' in key_id:
            raise ValueError('A 32-byte key and valid key identifier are required')
        self.database = database
        self._key = key
        self.key_id = key_id
        with sqlite3.connect(self.database) as connection:
            connection.execute('''CREATE TABLE IF NOT EXISTS encrypted_wifi_profiles (
                profile_id TEXT PRIMARY KEY,
                version INTEGER NOT NULL,
                key_id TEXT NOT NULL,
                nonce TEXT NOT NULL,
                ciphertext TEXT NOT NULL
            )''')

    @staticmethod
    def _context(profile_id: str) -> str:
        if not profile_id or len(profile_id) > 128 or '\0' in profile_id:
            raise ValueError('Invalid profile identifier')
        return f'wifi.profile.{profile_id}'

    def save(self, profile_id: str, profile: dict[str, str]) -> None:
        context = self._context(profile_id)
        if not isinstance(profile, dict) or not all(isinstance(k, str) and isinstance(v, str) for k, v in profile.items()):
            raise ValueError('Profile fields must be strings')
        payload = json.dumps(profile, ensure_ascii=False, separators=(',', ':'))
        record = encrypt_field(self._key, self.key_id, context, payload)
        with sqlite3.connect(self.database) as connection:
            connection.execute('''INSERT INTO encrypted_wifi_profiles
                (profile_id, version, key_id, nonce, ciphertext) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(profile_id) DO UPDATE SET version=excluded.version,
                key_id=excluded.key_id, nonce=excluded.nonce, ciphertext=excluded.ciphertext''',
                (profile_id, record.version, record.key_id, record.nonce, record.ciphertext))

    def load(self, profile_id: str) -> dict[str, str] | None:
        context = self._context(profile_id)
        with sqlite3.connect(self.database) as connection:
            row = connection.execute('SELECT version, key_id, nonce, ciphertext FROM encrypted_wifi_profiles WHERE profile_id = ?', (profile_id,)).fetchone()
        if row is None:
            return None
        record = EncryptedField(*row)
        if record.key_id != self.key_id:
            raise ValueError('Key identifier does not match; the correct key is required')
        return json.loads(decrypt_field(self._key, record, context))

    def rotate_key(self, new_key: bytes, new_key_id: str, on_commit=None) -> int:
        if len(new_key) != 32 or not new_key_id or '\0' in new_key_id:
            raise ValueError('A 32-byte key and valid key identifier are required')
        if new_key_id == self.key_id:
            raise ValueError('New key identifier must differ from the current key identifier')
        with sqlite3.connect(self.database) as connection:
            rows = connection.execute(
                'SELECT profile_id, version, key_id, nonce, ciphertext FROM encrypted_wifi_profiles'
            ).fetchall()
            updates = []
            for profile_id, version, key_id, nonce, ciphertext in rows:
                if key_id != self.key_id:
                    raise ValueError('Key identifier does not match; the correct key is required')
                context = self._context(profile_id)
                plaintext = decrypt_field(self._key, EncryptedField(version, key_id, nonce, ciphertext), context)
                rotated = encrypt_field(new_key, new_key_id, context, plaintext)
                updates.append((rotated.version, rotated.key_id, rotated.nonce, rotated.ciphertext, profile_id))
            if updates:
                connection.executemany(
                    'UPDATE encrypted_wifi_profiles SET version = ?, key_id = ?, nonce = ?, ciphertext = ? WHERE profile_id = ?',
                    updates,
                )
            if on_commit is not None:
                on_commit()
        self._key = new_key
        self.key_id = new_key_id
        return len(updates)
