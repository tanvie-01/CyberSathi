import sqlite3

from fastapi.testclient import TestClient
from app.database import initialize_database
from app.main import app, settings


def test_database_schema_is_idempotent(tmp_path):
    database = tmp_path / 'test.sqlite3'
    initialize_database(database)
    initialize_database(database)
    with sqlite3.connect(database) as con:
        tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        assert {'encrypted_wifi_profiles', 'waf_events', 'ransomware_alerts'} <= tables
        assert con.execute('PRAGMA user_version').fetchone()[0] == 2


def test_waf_event_survives_backend_restart_without_raw_input(tmp_path, monkeypatch):
    database = tmp_path / 'test.sqlite3'
    monkeypatch.setattr(settings, 'database_path', database)
    with TestClient(app) as client:
        assert client.get('/api/health', params={'q': '<script>private-value'}).status_code == 200
        assert client.get('/api/waf/events').json()['persistence'] == 'sqlite'
    with TestClient(app) as client:
        result = client.get('/api/waf/events').json()
        assert any(event['rule_id'] == 'WAF-XSS' for event in result['events'])
        assert 'private-value' not in str(result)
    assert b'private-value' not in database.read_bytes()


def test_migrates_v1_without_removing_saved_events(tmp_path):
    database = tmp_path / 'v1.sqlite3'
    with sqlite3.connect(database) as con:
        con.execute('CREATE TABLE waf_events (id INTEGER PRIMARY KEY, timestamp TEXT, rule_id TEXT, reason TEXT, status TEXT)')
        con.execute("INSERT INTO waf_events VALUES (1, 'time', 'rule', 'reason', 'detected')")
        con.execute('PRAGMA user_version = 1')
    initialize_database(database)
    with sqlite3.connect(database) as con:
        assert con.execute('PRAGMA user_version').fetchone()[0] == 2
        assert con.execute('SELECT rule_id FROM waf_events').fetchone()[0] == 'rule'
        assert con.execute('SELECT COUNT(*) FROM ransomware_alerts').fetchone()[0] == 0
