"""Local SQLite schema. No secrets are generated or stored here."""
import sqlite3
from pathlib import Path


def initialize_database(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(path) as con:
        version = con.execute('PRAGMA user_version').fetchone()[0]
        if version not in (0, 1, 2):
            raise RuntimeError('Unsupported database schema version')
        con.execute('''CREATE TABLE IF NOT EXISTS encrypted_wifi_profiles (
            profile_id TEXT PRIMARY KEY, version INTEGER NOT NULL,
            key_id TEXT NOT NULL, nonce TEXT NOT NULL, ciphertext TEXT NOT NULL
        )''')
        con.execute('''CREATE TABLE IF NOT EXISTS waf_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT NOT NULL,
            rule_id TEXT NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL
        )''')
        con.execute('''CREATE TABLE IF NOT EXISTS ransomware_alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT NOT NULL,
            affected_files INTEGER NOT NULL, window_seconds REAL NOT NULL
        )''')
        con.execute('PRAGMA user_version = 2')
