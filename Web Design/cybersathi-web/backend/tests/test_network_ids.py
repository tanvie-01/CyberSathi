from fastapi.testclient import TestClient
from app.main import app


class FakeModel:
    feature_names_ = ['Flow Duration', 'Fwd Header Length', 'Fwd Header Length.1']

    def predict(self, rows, thread_count):
        import numpy as np
        return np.asarray([int(row[0] > 10) for row in rows])


def test_missing_model_features_reports_unavailable(monkeypatch):
    from app import network_ids
    class IncompleteModel:
        feature_names_ = None
    monkeypatch.setattr(network_ids, 'get_ids_model', lambda: IncompleteModel())
    response = TestClient(app).post('/api/ids/analyze', json={'csv_text': 'Flow Duration\n1\n'})
    assert response.status_code == 503
    assert response.json()['detail'] == 'Network model unavailable'


def test_csv_flow_analysis_checks_schema_and_returns_counts(monkeypatch):
    from app import network_ids
    monkeypatch.setattr(network_ids, 'get_ids_model', lambda: FakeModel())
    client = TestClient(app)
    data = 'Flow Duration,Fwd Header Length,Fwd Header Length\n1,2,2\n12,3,3\n'
    response = client.post('/api/ids/analyze', json={'csv_text': data})
    assert response.status_code == 200
    assert response.json() == {'mode': 'offline_csv', 'total': 2, 'suspicious': 1, 'other': 1, 'experimental': True}
    invalid = client.post('/api/ids/analyze', json={'csv_text': 'Flow Duration\n1\n'})
    assert invalid.status_code == 422
    assert 'Missing required columns' in invalid.json()['detail']
    nonfinite = client.post('/api/ids/analyze', json={'csv_text': 'Flow Duration,Fwd Header Length,Fwd Header Length\nnan,2,2\n'})
    assert nonfinite.status_code == 422
