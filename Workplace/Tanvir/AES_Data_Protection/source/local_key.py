"""Windows-user-protected key storage (DPAPI) kept outside SQLite."""
import os
import re
import sqlite3
from pathlib import Path
import win32crypt

DEFAULT_KEY_ID = 'windows-user-v1'


def load_or_create_key(database: Path, key_file: Path) -> bytes:
    if not key_file.exists():
        with sqlite3.connect(database) as con:
            existing = con.execute('SELECT EXISTS(SELECT 1 FROM encrypted_wifi_profiles)').fetchone()[0]
        if existing:
            raise RuntimeError('Protected key is missing for existing profiles')
        key_file.parent.mkdir(parents=True, exist_ok=True)
        key = os.urandom(32)
        protected = win32crypt.CryptProtectData(key, 'CyberSathi WiFi key', None, None, None, 1)
        try:
            with key_file.open('xb') as out:
                out.write(protected)
        except FileExistsError:
            pass
    _, key = win32crypt.CryptUnprotectData(key_file.read_bytes(), None, None, None, 1)
    if len(key) != 32:
        raise RuntimeError('Invalid protected key')
    return key


def load_key_id(key_file: Path) -> str:
    id_file = key_file.with_suffix('.id')
    if not id_file.exists():
        return DEFAULT_KEY_ID
    value = id_file.read_text(encoding='utf-8').strip()
    return value or DEFAULT_KEY_ID


def next_key_id(current_id: str) -> str:
    match = re.fullmatch(r'^(.*-v)(\d+)$', current_id)
    if match:
        return f'{match.group(1)}{int(match.group(2)) + 1}'
    return f'{current_id}-v2'


def save_protected_key(key_file: Path, key: bytes, key_id: str) -> None:
    if len(key) != 32 or not key_id or '\0' in key_id:
        raise ValueError('A 32-byte key and valid key identifier are required')
    key_file.parent.mkdir(parents=True, exist_ok=True)
    protected = win32crypt.CryptProtectData(key, 'CyberSathi WiFi key', None, None, None, 1)
    temp_key = key_file.with_suffix('.dpapi.tmp')
    temp_key.write_bytes(protected)
    os.replace(temp_key, key_file)
    temp_id = key_file.with_suffix('.id.tmp')
    temp_id.write_text(key_id, encoding='utf-8')
    os.replace(temp_id, key_file.with_suffix('.id'))
