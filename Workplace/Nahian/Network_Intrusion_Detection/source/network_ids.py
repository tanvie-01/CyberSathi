"""Experimental offline flow classification using the pinned CatBoost model."""
import csv
import hashlib
import io
import math
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
import app.config

router = APIRouter()
MODEL_PATH = Path(app.config.__file__).resolve().parents[4] / 'Model' / 'Nahian' / 'Network_IDS' / 'cicids_catboost.cbm'
MODEL_SHA256 = '2dc48a57820ea5f441f03ba11434f492f807bbb146010d36760e83904dc6f42f'
MAX_ROWS = 100


class FlowCSV(BaseModel):
    csv_text: str = Field(min_length=1, max_length=50000)


@lru_cache(maxsize=1)
def get_ids_model():
    if not MODEL_PATH.is_file():
        raise HTTPException(503, 'Network model unavailable')
    if hashlib.sha256(MODEL_PATH.read_bytes()).hexdigest() != MODEL_SHA256:
        raise HTTPException(503, 'Network model integrity check failed')
    try:
        from catboost import CatBoostClassifier
        model = CatBoostClassifier()
        model.load_model(str(MODEL_PATH))
        feature_names = model.feature_names_
        classes = model.classes_
        if feature_names is None or classes is None or len(feature_names) != 76 or set(classes) != {0, 1}:
            raise ValueError('Unexpected model schema')
        return model
    except Exception:
        raise HTTPException(503, 'Network model unavailable') from None


@router.post('/api/ids/analyze')
def analyze_flows(payload: FlowCSV):
    model = get_ids_model()
    model_features = model.feature_names_
    if model_features is None:
        raise HTTPException(503, 'Network model unavailable')
    try:
        reader = csv.reader(io.StringIO(payload.csv_text.lstrip('\ufeff')), strict=True)
        header = next(reader)
        columns = []
        for entry in header:
            name = entry.strip()
            # Original CICIDS2017 exports can contain this same column twice.
            if name == 'Fwd Header Length' and name in columns:
                name = 'Fwd Header Length.1'
            if not name or name in columns:
                raise ValueError('CSV contains empty or duplicate column names')
            columns.append(name)
        features = list(model_features)
        missing = [name for name in features if name not in columns]
        if missing:
            raise ValueError('Missing required columns: ' + ', '.join(missing[:5]))
        indexes = [columns.index(name) for name in features]
        rows = []
        for row in reader:
            if not row or not any(cell.strip() for cell in row):
                continue
            if len(row) != len(columns):
                raise ValueError('CSV row has a different number of columns')
            if len(rows) >= MAX_ROWS:
                raise ValueError(f'At most {MAX_ROWS} flow rows are supported')
            values = [float(row[index]) for index in indexes]
            if not all(math.isfinite(value) for value in values):
                raise ValueError('Features must be finite numbers')
            rows.append(values)
        if not rows:
            raise ValueError('CSV contains no flow rows')
    except (ValueError, StopIteration, csv.Error, IndexError) as exc:
        raise HTTPException(422, str(exc) or 'Invalid CSV') from None
    try:
        predictions = model.predict(rows, thread_count=2).reshape(-1)
        suspicious = sum(int(value == 1) for value in predictions)
    except Exception:
        raise HTTPException(503, 'Network analysis unavailable') from None
    return {'mode': 'offline_csv', 'total': len(rows), 'suspicious': suspicious,
            'other': len(rows) - suspicious, 'experimental': True}
