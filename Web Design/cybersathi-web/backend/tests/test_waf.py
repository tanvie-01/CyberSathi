from fastapi.testclient import TestClient
from app.main import app, settings
from app.waf import allow_request, inspect_request


def test_benign_bangla_and_normal_query_do_not_trigger():
    assert inspect_request('/api/search', 'q=বাংলা+ভাষা&url=https%3A%2F%2Fexample.com%2Fnews') == []
    assert inspect_request('/api/search', 'a=1&id=5&q=select+and+order') == []
    assert inspect_request('/api/link-check', '', '{"url":"https://claude.ai/new"}') == []
    assert inspect_request('/api/wifi/profiles', '', '{"ssid":"বাংলা-WiFi_5G","security":"WPA2/WPA3"}') == []


def test_detects_encoded_query_and_body_patterns():
    assert {x['rule_id'] for x in inspect_request('/api/example', 'q=%3Cscript%3E')} == {'WAF-XSS'}
    assert {x['rule_id'] for x in inspect_request('/api/example', 'q=%27%20OR%201%3D1')} == {'WAF-SQLI'}
    assert {x['rule_id'] for x in inspect_request('/api/example', 'file=..%2F..%2Fsecret')} == {'WAF-TRAVERSAL'}
    assert {x['rule_id'] for x in inspect_request('/api/link-check', '', '{"url":"https://example.com/?q=<img src=x onerror=alert(1)>"}')} == {'WAF-XSS'}
    assert {x['rule_id'] for x in inspect_request('/api/link-check', '', '{"q":"UNION ALL SELECT username, password"}')} == {'WAF-SQLI'}
    assert {x['rule_id'] for x in inspect_request('/api/link-check', '', '{"q":"test; whoami"}')} == {'WAF-CMDI'}


def test_monitor_logs_rule_without_raw_input_or_blocking():
    client = TestClient(app)
    response = client.get('/api/health', params={'q': '<script>private-value'})
    assert response.status_code == 200
    events = client.get('/api/waf/events').json()
    assert events['mode'] == 'detection-only'
    assert any(event['rule_id'] == 'WAF-XSS' and event['status'] == 'detected' for event in events['events'])
    assert 'private-value' not in str(events)


def test_post_body_inspection_and_blocking_mode_toggle():
    client = TestClient(app)
    try:
        assert client.post('/api/waf/mode', json={'mode': 'blocking'}).json() == {'mode': 'blocking'}
        blocked = client.post('/api/link-check', json={'url': "https://example.com/?q=' OR 1=1&secret=raw-secret"})
        assert blocked.status_code == 403
        assert 'WAF-SQLI' in blocked.json()['rules']
        events = client.get('/api/waf/events').json()
        assert events['mode'] == 'blocking'
        assert any(event['rule_id'] == 'WAF-SQLI' and event['status'] == 'blocked' for event in events['events'])
        assert 'raw-secret' not in str(events)
        assert client.post('/api/link-check', json={'url': 'https://example.com'}).status_code == 200
    finally:
        assert client.post('/api/waf/mode', json={'mode': 'detection-only'}).json() == {'mode': 'detection-only'}


def test_waf_mode_persists_in_sqlite_and_rejects_external_origin(tmp_path, monkeypatch):
    database = tmp_path / 'waf_mode.sqlite3'
    monkeypatch.setattr(settings, 'database_path', database)
    with TestClient(app) as client:
        assert client.post('/api/waf/mode', json={'mode': 'blocking'}, headers={'origin': 'https://outside.example'}).status_code == 403
        assert client.post('/api/waf/mode', json={'mode': 'blocking'}).json() == {'mode': 'blocking'}
    with TestClient(app) as client:
        assert client.get('/api/waf/events').json()['mode'] == 'blocking'
        assert client.post('/api/waf/mode', json={'mode': 'detection-only'}).json() == {'mode': 'detection-only'}


def test_api_method_content_type_and_declared_size_limits():
    client = TestClient(app)
    assert client.put('/api/health').status_code == 405
    assert client.post('/api/link-check', content='plain', headers={'content-type': 'text/plain'}).status_code == 415
    assert client.post('/api/link-check', content='x' * 65537, headers={'content-type': 'application/json'}).status_code == 413
    assert client.get('/api/health?' + 'x' * 8193).status_code == 414


def test_rate_limit_expires_and_is_per_client():
    assert allow_request('rate-test-a', now=1000, limit=2)
    assert allow_request('rate-test-a', now=1001, limit=2)
    assert not allow_request('rate-test-a', now=1002, limit=2)
    assert allow_request('rate-test-b', now=1002, limit=2)
    assert allow_request('rate-test-a', now=1061, limit=2)
