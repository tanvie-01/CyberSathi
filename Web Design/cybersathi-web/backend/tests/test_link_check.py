from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_link_check_rejects_non_http_and_credentials():
    for url in ('file:///etc/passwd', 'https://user:pass@example.com', 'https://bad host'):
        assert client.post('/api/link-check', json={'url': url}).status_code == 422


def test_model_unavailable_is_not_a_prediction(monkeypatch, tmp_path):
    from app import link_check
    monkeypatch.setattr(link_check, 'MODEL_PATH', tmp_path / 'missing.joblib')
    link_check.get_model.cache_clear()
    response = client.post('/api/link-check', json={'url': 'https://example.com'})
    assert response.status_code == 200
    assert response.json()['result'] == 'unavailable'
    assert response.json()['host'] == 'example.com'
    link_check.get_model.cache_clear()


def test_phishguard_model_returns_experimental_result():
    from app.link_check import MODEL_PATH
    if not MODEL_PATH.exists():
        import pytest
        pytest.skip('Locally trained candidate not present')
    response = client.post('/api/link-check', json={'url': 'https://example.com'})
    assert response.status_code == 200
    assert response.json()['result'] in ('suspicious', 'no_strong_signal')
    assert response.json()['experimental'] is True
    assert response.json()['model'] == 'phishguard'


def test_known_deep_link_and_synthetic_ip_url_are_distinguished():
    benign = client.post('/api/link-check', json={'url': 'https://claude.ai/new'})
    example = client.post('/api/link-check', json={'url': 'http://192.0.2.10/login/verify'})
    assert benign.status_code == 200 and benign.json()['result'] == 'no_strong_signal'
    assert example.status_code == 200 and example.json()['result'] == 'suspicious'


def test_url_signals_do_not_depend_on_model(monkeypatch, tmp_path):
    from app import link_check
    monkeypatch.setattr(link_check, 'MODEL_PATH', tmp_path / 'missing.joblib')
    link_check.get_model.cache_clear()
    result = client.post('/api/link-check', json={'url': 'http://127.0.0.1:8080/path'}).json()
    assert set(result['signals']) == {'ip_host', 'unencrypted_http', 'unusual_port'}
    assert result['url_fetched'] is False
    link_check.get_model.cache_clear()
