import sqlite3
import pytest
from fastapi.testclient import TestClient
from app.main import app, settings


@pytest.fixture
def client_and_paths(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, 'database_path', tmp_path / 'demo.sqlite3')
    monkeypatch.setenv('LOCALAPPDATA', str(tmp_path / 'local'))
    with TestClient(app) as client:
        yield client, tmp_path


def test_profile_is_encrypted_and_restored_after_restart(client_and_paths):
    client, tmp = client_and_paths
    response = client.post('/api/wifi/profiles', json={'ssid': 'Unique-WiFi-Test-123', 'security': 'WPA3'})
    assert response.status_code == 200
    assert response.json()['encrypted']
    assert client.get('/api/wifi/profiles').json()['profiles'][0]['ssid'] == 'Unique-WiFi-Test-123'
    assert b'Unique-WiFi-Test-123' not in (tmp / 'demo.sqlite3').read_bytes()
    assert (tmp / 'local' / 'CyberSathi' / 'wifi-key.dpapi').exists()


def test_missing_key_does_not_generate_new_key_for_existing_data(client_and_paths):
    client, tmp = client_and_paths
    assert client.post('/api/wifi/profiles', json={'ssid': 'test', 'security': 'WPA2'}).status_code == 200
    key_path = tmp / 'local' / 'CyberSathi' / 'wifi-key.dpapi'
    key_path.unlink()
    assert client.get('/api/wifi/profiles').status_code == 503
    assert not key_path.exists()


def test_invalid_profile_and_untrusted_origin_rejected(client_and_paths):
    client, _ = client_and_paths
    assert client.post('/api/wifi/profiles', json={'ssid': 'test', 'security': 'invalid'}).status_code == 422
    assert client.get('/api/wifi/profiles', headers={'origin': 'https://outside.example'}).status_code == 403


def test_delete_removes_only_selected_profile(client_and_paths):
    client, _ = client_and_paths
    first = client.post('/api/wifi/profiles', json={'ssid': 'First', 'security': 'WPA2'}).json()['id']
    second = client.post('/api/wifi/profiles', json={'ssid': 'Second', 'security': 'WPA3'}).json()['id']
    assert client.post('/api/wifi/profiles/delete', json={'id': first}, headers={'origin': 'https://outside.example'}).status_code == 403
    assert client.post('/api/wifi/profiles/delete', json={'id': 'invalid'}).status_code == 422
    assert client.post('/api/wifi/profiles/delete', json={'id': first}).json() == {'deleted': True}
    assert client.post('/api/wifi/profiles/delete', json={'id': first}).status_code == 404
    assert [p['id'] for p in client.get('/api/wifi/profiles').json()['profiles']] == [second]


@pytest.mark.parametrize('origin', ['http://localhost:3000', 'http://127.0.0.1:3000'])
def test_port_3000_can_delete_only_the_selected_test_profile(client_and_paths, origin):
    client, _ = client_and_paths
    first = client.post('/api/wifi/profiles', json={'ssid': 'Demo one', 'security': 'WPA2'}).json()['id']
    second = client.post('/api/wifi/profiles', json={'ssid': 'Demo two', 'security': 'WPA3'}).json()['id']
    response = client.post('/api/wifi/profiles/delete', json={'id': first}, headers={'origin': origin})
    assert response.status_code == 200
    assert [profile['id'] for profile in client.get('/api/wifi/profiles').json()['profiles']] == [second]


def test_current_network_only_compares_exact_ssid(client_and_paths, monkeypatch):
    client, _ = client_and_paths
    monkeypatch.setattr('app.wifi_profiles.get_connected_ssid', lambda: 'ExampleNetwork')
    assert client.get('/api/wifi/current').json()['status'] == 'not_matched'
    assert client.post('/api/wifi/profiles', json={'ssid': 'ExampleNetwork', 'security': 'WPA2'}).status_code == 200
    result = client.get('/api/wifi/current').json()
    assert result['status'] == 'matched'
    assert result['scope'] == 'ssid_only'
    monkeypatch.setattr('app.wifi_profiles.get_connected_ssid', lambda: None)
    assert client.get('/api/wifi/current').json()['status'] == 'unavailable'


def test_observer_parses_current_connection_without_confusing_bssid(monkeypatch):
    from types import SimpleNamespace
    from app.wifi_profiles import observe_wifi
    output = '    SSID : Sample Network\n    BSSID : aa:bb:cc:dd:ee:ff\n    Authentication : WPA2-Personal\n'
    monkeypatch.setattr('app.wifi_profiles.subprocess.run', lambda *a, **kw: SimpleNamespace(returncode=0, stdout=output))
    assert observe_wifi() == {'ssid': 'Sample Network', 'bssid': 'aa:bb:cc:dd:ee:ff', 'security': 'WPA2-Personal'}
    output = '    SSID : Sample Network\n    AP BSSID : aa:bb:cc:dd:ee:ff\n    Authentication : WPA2-Personal\n'
    observed = observe_wifi()
    assert observed is not None
    assert observed['bssid'] == 'aa:bb:cc:dd:ee:ff'


def test_automatic_comparison_reports_changes_without_claiming_attack():
    from app.wifi_profiles import evaluate_observation
    saved = [{'ssid': 'Home', 'bssid': 'aa:bb:cc:dd:ee:ff', 'security': 'WPA2-Personal'}]
    assert evaluate_observation(None, saved)['status'] == 'unavailable'
    assert evaluate_observation({'ssid': 'Home', 'bssid': '', 'security': ''}, saved)['status'] == 'details_unavailable'
    assert evaluate_observation({'ssid': 'Home', 'bssid': 'aa:bb:cc:dd:ee:ff', 'security': 'WPA2-Personal'}, saved)['status'] == 'matched'
    result = evaluate_observation({'ssid': 'Home', 'bssid': '11:22:33:44:55:66', 'security': 'Open'}, saved)
    assert result['status'] == 'changed'
    assert set(result['reasons']) == {'bssid_changed', 'security_changed'}
    assert evaluate_observation({'ssid': 'Other', 'bssid': '11', 'security': 'Open'}, saved)['reasons'] == ['new_network']
    assert evaluate_observation({'ssid': 'Home', 'bssid': '11', 'security': 'Open'}, [{'ssid': 'Home', 'security': 'WPA2'}])['status'] == 'no_baseline'


def test_rotate_wifi_key_reencrypts_profiles_and_persists_new_key_id(client_and_paths):
    client, tmp = client_and_paths
    assert client.post('/api/wifi/profiles', json={'ssid': 'Rotate-WiFi', 'security': 'WPA3'}).status_code == 200
    old_dpapi = (tmp / 'local' / 'CyberSathi' / 'wifi-key.dpapi').read_bytes()
    assert client.post('/api/wifi/rotate-key', json={}, headers={'origin': 'https://outside.example'}).status_code == 403
    rotated = client.post('/api/wifi/rotate-key', json={})
    assert rotated.status_code == 200
    assert rotated.json() == {'rotated': 1, 'key_id': 'windows-user-v2'}
    assert (tmp / 'local' / 'CyberSathi' / 'wifi-key.dpapi').read_bytes() != old_dpapi
    assert (tmp / 'local' / 'CyberSathi' / 'wifi-key.id').read_text(encoding='utf-8') == 'windows-user-v2'
    assert client.get('/api/wifi/profiles').json()['profiles'][0]['ssid'] == 'Rotate-WiFi'

