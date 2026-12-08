"""Local demonstration of AES-encrypted, manually entered Wi-Fi profiles."""
import os
import re
import sqlite3
import subprocess
import uuid
import threading
from pathlib import Path
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.config import get_settings
from app.encrypted_profiles import EncryptedProfileStore
from app.local_key import load_key_id, load_or_create_key, next_key_id, save_protected_key

router = APIRouter()
_monitor_lock = threading.Lock()
_monitor_state = {'status': 'starting', 'reasons': [], 'ssid': None, 'checked_at': None}

class WifiProfile(BaseModel):
    ssid: str = Field(min_length=1, max_length=32)
    security: str = Field(min_length=1, max_length=30)

class ProfileDelete(BaseModel):
    id: str = Field(pattern=r'^[0-9a-f]{32}$')

def _key_file_path() -> Path:
    local_app_data = os.environ.get('LOCALAPPDATA')
    if not local_app_data:
        raise HTTPException(503, 'Windows user key storage unavailable')
    return Path(local_app_data) / 'CyberSathi' / 'wifi-key.dpapi'


def get_store() -> EncryptedProfileStore:
    settings = get_settings()
    key_file = _key_file_path()
    try:
        key = load_or_create_key(settings.database_path, key_file)
        return EncryptedProfileStore(settings.database_path, key, load_key_id(key_file))
    except Exception:
        raise HTTPException(503, 'Encrypted profile storage unavailable') from None


@router.post('/api/wifi/rotate-key')
def rotate_wifi_key():
    key_file = _key_file_path()
    store = get_store()
    new_key = os.urandom(32)
    new_key_id = next_key_id(store.key_id)
    try:
        rotated = store.rotate_key(
            new_key,
            new_key_id,
            on_commit=lambda: save_protected_key(key_file, new_key, new_key_id),
        )
    except Exception:
        raise HTTPException(503, 'Key rotation unavailable') from None
    return {'rotated': rotated, 'key_id': new_key_id}

@router.get('/api/wifi/profiles')
def profiles():
    store = get_store()
    try:
        with sqlite3.connect(store.database) as con:
            ids = [row[0] for row in con.execute('SELECT profile_id FROM encrypted_wifi_profiles ORDER BY rowid DESC LIMIT 100')]
        loaded = []
        for profile_id in ids:
            data = store.load(profile_id)
            if data is not None:
                loaded.append({'id': profile_id, **data})
        return {'profiles': loaded}
    except Exception:
        raise HTTPException(503, 'Could not decrypt saved profiles') from None

@router.post('/api/wifi/profiles')
def save_profile(profile: WifiProfile):
    ssid = profile.ssid.strip()
    if not ssid or any(ord(c) < 32 for c in ssid):
        raise HTTPException(422, 'Invalid SSID')
    if profile.security not in ('WPA2', 'WPA3', 'WPA2/WPA3', 'Open', 'Unknown'):
        raise HTTPException(422, 'Invalid security type')
    store = get_store()
    with sqlite3.connect(store.database) as con:
        if con.execute('SELECT COUNT(*) FROM encrypted_wifi_profiles').fetchone()[0] >= 100:
            raise HTTPException(400, 'Profile limit reached')
    profile_id = uuid.uuid4().hex
    store.save(profile_id, {'ssid': ssid, 'security': profile.security})
    return {'id': profile_id, 'saved': True, 'encrypted': True}

@router.post('/api/wifi/profiles/delete')
def delete_profile(profile: ProfileDelete):
    store = get_store()
    with sqlite3.connect(store.database) as con:
        deleted = con.execute('DELETE FROM encrypted_wifi_profiles WHERE profile_id = ?', (profile.id,)).rowcount
    if not deleted:
        raise HTTPException(404, 'Profile not found')
    return {'deleted': True}

def get_connected_ssid() -> str | None:
    result = subprocess.run(['netsh', 'wlan', 'show', 'interfaces'], capture_output=True, text=True, errors='replace', timeout=8, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0), check=False)
    if result.returncode != 0:
        return None
    match = re.search(r'^\s*SSID\s*:\s*(.*?)\s*$', result.stdout, re.MULTILINE | re.IGNORECASE)
    return match.group(1) if match and match.group(1) else None

def observe_wifi() -> dict | None:
    """Observe the current connection only; never scan or access credentials."""
    result = subprocess.run(['netsh', 'wlan', 'show', 'interfaces'], capture_output=True, text=True, errors='replace', timeout=8, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0), check=False)
    if result.returncode != 0:
        return None
    def read(label: str) -> str:
        match = re.search(r'^[ \t]*' + re.escape(label) + r'[ \t]*:[ \t]*([^\r\n]*)', result.stdout, re.MULTILINE | re.IGNORECASE)
        return match.group(1).strip() if match else ''
    ssid, bssid, security = read('SSID'), read('BSSID') or read('AP BSSID'), read('Authentication')
    if not ssid:
        return None
    return {'ssid': ssid, 'bssid': bssid.lower(), 'security': security}

@router.post('/api/wifi/trust-current')
def trust_current():
    try:
        observation = observe_wifi()
    except (OSError, subprocess.SubprocessError):
        observation = None
    if not observation or not observation['bssid'] or not observation['security']:
        raise HTTPException(503, 'Current Wi-Fi details unavailable; check connection and Windows permissions')
    store = get_store()
    with sqlite3.connect(store.database) as con:
        if con.execute('SELECT COUNT(*) FROM encrypted_wifi_profiles').fetchone()[0] >= 100:
            raise HTTPException(400, 'Profile limit reached')
    store.save(uuid.uuid4().hex, observation)
    return {'saved': True, 'encrypted': True}

def evaluate_observation(observation: dict | None, saved: list[dict]) -> dict:
    if not observation:
        return {'status': 'unavailable', 'reasons': [], 'ssid': None}
    complete = [p for p in saved if p.get('bssid') and p.get('security')]
    same_name = [p for p in complete if p.get('ssid') == observation['ssid']]
    if not complete:
        return {'status': 'no_baseline', 'reasons': [], 'ssid': observation['ssid']}
    if not same_name:
        return {'status': 'changed', 'reasons': ['new_network'], 'ssid': observation['ssid']}
    # A set of baselines can legitimately contain multiple access points.
    if any(p['bssid'].lower() == observation['bssid'].lower() and p['security'].casefold() == observation['security'].casefold() for p in same_name) and observation['bssid'] and observation['security']:
        return {'status': 'matched', 'reasons': [], 'ssid': observation['ssid']}
    if not observation['bssid'] or not observation['security']:
        return {'status': 'details_unavailable', 'reasons': [], 'ssid': observation['ssid']}
    reasons = []
    if not any(p['bssid'].lower() == observation['bssid'].lower() for p in same_name):
        reasons.append('bssid_changed')
    if not any(p['security'].casefold() == observation['security'].casefold() for p in same_name):
        reasons.append('security_changed')
    if not reasons:
        reasons.append('combination_changed')
    return {'status': 'changed', 'reasons': reasons, 'ssid': observation['ssid']}

def monitor_once() -> None:
    from datetime import datetime, timezone
    try:
        observation = observe_wifi()
        state = evaluate_observation(observation, profiles()['profiles']) if observation else evaluate_observation(None, [])
    except Exception:
        state = {'status': 'unavailable', 'reasons': [], 'ssid': None}
    state['checked_at'] = datetime.now(timezone.utc).isoformat()
    with _monitor_lock:
        _monitor_state.clear()
        _monitor_state.update(state)

@router.get('/api/wifi/monitor')
def monitor_status():
    with _monitor_lock:
        return {**_monitor_state, 'interval_seconds': 15, 'mode': 'local_backend'}

@router.get('/api/wifi/current')
def current_wifi():
    try:
        ssid = get_connected_ssid()
    except (OSError, subprocess.SubprocessError):
        ssid = None
    if not ssid:
        return {'status': 'unavailable'}
    try:
        saved = profiles()['profiles']
    except HTTPException:
        return {'status': 'storage_unavailable'}
    return {'status': 'matched' if any(p['ssid'] == ssid for p in saved) else 'not_matched', 'ssid': ssid, 'scope': 'ssid_only'}
