import os
import pytest
from fastapi.testclient import TestClient
from app.main import app, settings
from app.ransomware_monitor import FolderMonitor, save_history_alert


def test_only_reports_burst_and_expires(tmp_path):
    monitor = FolderMonitor(tmp_path, threshold=3, window=20)
    monitor.sample(now=0)
    for index in range(3):
        (tmp_path / f'dummy-{index}.txt').write_text('dummy', encoding='utf-8')
    monitor.sample(now=1)
    assert monitor.state['status'] == 'possible_ransomware_behavior'
    assert monitor.state['affected_files'] == 3
    assert monitor.state['created_count'] == 3
    assert monitor.state['extension_changes'] == 0
    assert monitor.state['reasons'] == ['rapid_file_changes']
    assert all((tmp_path / f'dummy-{index}.txt').exists() for index in range(3))
    monitor.sample(now=22)
    assert monitor.state['status'] == 'monitoring'
    assert monitor.state['reasons'] == []


def test_detects_extension_change_burst_and_breakdown(tmp_path):
    monitor = FolderMonitor(tmp_path, threshold=8, window=20)
    for index in range(4):
        (tmp_path / f'doc-{index}.txt').write_text('dummy', encoding='utf-8')
    monitor.sample(now=0)
    for index in range(4):
        (tmp_path / f'doc-{index}.txt').rename(tmp_path / f'doc-{index}.txt.locked')
    monitor.sample(now=1)
    assert monitor.state['status'] == 'possible_ransomware_behavior'
    assert monitor.state['extension_changes'] == 4
    assert monitor.state['created_count'] == 4
    assert monitor.state['deleted_count'] == 4
    assert set(monitor.state['reasons']) == {'rapid_file_changes', 'extension_changes'}


def test_benign_single_copy_does_not_flag_extension_change(tmp_path):
    monitor = FolderMonitor(tmp_path, threshold=8, window=20)
    (tmp_path / 'notes.txt').write_text('benign', encoding='utf-8')
    monitor.sample(now=0)
    (tmp_path / 'notes-copy.txt').write_text('benign', encoding='utf-8')
    monitor.sample(now=1)
    assert monitor.state['status'] == 'monitoring'
    assert monitor.state['extension_changes'] == 0
    assert monitor.state['created_count'] == 1
    assert monitor.state['deleted_count'] == 0


def test_alert_recorded_once_per_burst(tmp_path):
    saved = []
    monitor = FolderMonitor(tmp_path, threshold=3, window=20, save_alert=lambda count, window: saved.append((count, window)))
    monitor.sample(now=0)
    for index in range(3):
        (tmp_path / f'dummy-{index}.txt').write_text('dummy', encoding='utf-8')
    monitor.sample(now=1)
    monitor.sample(now=2)
    assert saved == [(3, 20)]
    monitor.sample(now=22)
    for index in range(3, 6):
        (tmp_path / f'dummy-{index}.txt').write_text('dummy', encoding='utf-8')
    monitor.sample(now=23)
    assert len(saved) == 2


def test_alert_history_survives_restart(tmp_path, monkeypatch):
    database = tmp_path / 'test.sqlite3'
    monkeypatch.setattr(settings, 'database_path', database)
    with TestClient(app) as client:
        save_history_alert(8, 20)
        assert len(client.get('/api/ransomware/events').json()['events']) == 1
    with TestClient(app) as client:
        events = client.get('/api/ransomware/events').json()['events']
        assert len(events) == 1
        assert events[0]['affected_files'] == 8
        assert set(events[0]) == {'id', 'timestamp', 'affected_files', 'window_seconds'}


def test_real_dummy_file_burst_is_saved_and_survives_restart(tmp_path, monkeypatch):
    from app.ransomware_monitor import sample_monitor
    monkeypatch.setattr(settings, 'database_path', tmp_path / 'test.sqlite3')
    with TestClient(app) as client:
        assert client.post('/api/ransomware/start', json={}).status_code == 200
        for i in range(8):
            (tmp_path / 'ransomware_test' / f'dummy-{i}.txt').write_text('dummy', encoding='utf-8')
        sample_monitor()
        sample_monitor()
        assert client.get('/api/ransomware/status').json()['status'] == 'possible_ransomware_behavior'
        assert len(client.get('/api/ransomware/events').json()['events']) == 1
    with TestClient(app) as client:
        assert client.get('/api/ransomware/status').json()['status'] == 'stopped'
        assert len(client.get('/api/ransomware/events').json()['events']) == 1


def test_failed_history_save_keeps_live_warning_and_retries(tmp_path):
    calls = []
    def save(count, window):
        calls.append(count)
        if len(calls) == 1:
            import sqlite3
            raise sqlite3.OperationalError('unavailable')
    monitor = FolderMonitor(tmp_path, threshold=1, save_alert=save)
    monitor.sample(now=0)
    (tmp_path / 'dummy.txt').write_text('dummy', encoding='utf-8')
    monitor.sample(now=1)
    assert monitor.state['status'] == 'possible_ransomware_behavior'
    assert monitor.state['history_error'] is True
    monitor.sample(now=2)
    assert len(calls) == 2
    assert 'history_error' not in monitor.state


def test_slow_activity_does_not_trigger(tmp_path):
    monitor = FolderMonitor(tmp_path, threshold=3, window=20)
    monitor.sample(now=0)
    for index, moment in enumerate((1, 25, 49)):
        (tmp_path / f'dummy-{index}.txt').write_text('dummy', encoding='utf-8')
        monitor.sample(now=moment)
    assert monitor.state['status'] == 'monitoring'


def test_unavailable_folder_fails_closed(tmp_path):
    monitor = FolderMonitor(tmp_path / 'missing')
    monitor.sample(now=0)
    assert monitor.state['status'] == 'unavailable'


def test_linked_monitor_root_is_refused(tmp_path, monkeypatch):
    from pathlib import Path
    monitor = FolderMonitor(tmp_path)
    monkeypatch.setattr(Path, 'is_junction', lambda path: path == tmp_path)
    monitor.sample(now=0)
    assert monitor.state['status'] == 'unavailable'


def test_local_endpoint_start_stop_and_origin(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, 'database_path', tmp_path / 'test.sqlite3')
    with TestClient(app) as client:
        assert client.post('/api/ransomware/start', json={}).json()['status'] == 'monitoring'
        assert (tmp_path / 'ransomware_test').is_dir()
        assert client.get('/api/ransomware/status', headers={'origin': 'https://outside.example'}).status_code == 403
        assert client.post('/api/ransomware/stop', json={}).json()['status'] == 'stopped'
