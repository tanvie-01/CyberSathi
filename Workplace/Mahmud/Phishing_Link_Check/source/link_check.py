from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit
import ipaddress

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
import app.config
from vendor.phishguard.phishdetect.classify import classify
from vendor.phishguard.phishdetect.model import load_model

router = APIRouter()
MODEL_PATH = Path(app.config.__file__).resolve().parents[4] / 'Model' / 'Mahmud' / 'Phishing' / 'model_meta.json'


class LinkRequest(BaseModel):
    url: str = Field(min_length=1, max_length=8192)


@lru_cache(maxsize=1)
def get_model():
    if not MODEL_PATH.is_file():
        raise HTTPException(status_code=503, detail='Link model unavailable')
    try:
        return load_model(MODEL_PATH)
    except (OSError, ValueError, KeyError, TypeError):
        raise HTTPException(status_code=503, detail='Link model unavailable') from None


@router.post('/api/link-check')
def check_link(request: LinkRequest):
    url = request.url.strip()
    try:
        parsed = urlsplit(url)
        if parsed.scheme.lower() not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password or any(c.isspace() or ord(c) < 32 for c in url):
            raise ValueError('Invalid URL')
        _ = parsed.port
    except ValueError:
        raise HTTPException(status_code=422, detail='Enter a valid HTTP or HTTPS URL without credentials') from None
    host = parsed.hostname.rstrip('.').lower()
    signals = []
    try:
        ipaddress.ip_address(host)
        signals.append('ip_host')
    except ValueError:
        pass
    if parsed.scheme.lower() == 'http':
        signals.append('unencrypted_http')
    if 'xn--' in host or not host.isascii():
        signals.append('internationalized_host')
    if len(host.split('.')) >= 5:
        signals.append('many_host_labels')
    if parsed.port is not None and parsed.port not in (80, 443):
        signals.append('unusual_port')
    try:
        model = get_model()
        assessment = classify(url, model)
        result = 'suspicious' if assessment.band != 'Safe' else 'no_strong_signal'
    except HTTPException as exc:
        if exc.status_code != 503:
            raise
        result = 'unavailable'
    return {'result': result, 'experimental': True, 'host': host, 'signals': signals, 'url_fetched': False, 'model': 'phishguard'}
