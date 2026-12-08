"""Scoped Mini-WAF middleware helpers for the local CyberSathi demo.

Supports detection-only (default) and optional blocking mode across URL paths,
query strings, and bounded request bodies. No raw input, bodies, or client IPs
are retained in the event log. This is not a replacement for authentication,
parameterized queries, or input validation.
"""
import re
import time
import sqlite3
from pathlib import Path
from collections import deque
from datetime import datetime, timezone
from threading import Lock
from typing import Literal
from urllib.parse import unquote, unquote_plus

from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()
WafMode = Literal['detection-only', 'blocking']

_events = deque(maxlen=200)
_lock = Lock()
_buckets: dict[str, deque[float]] = {}
_event_database: Path | None = None
_mode: WafMode = 'detection-only'

_rules = (
    (
        'WAF-TRAVERSAL',
        'Possible path traversal',
        re.compile(r'(?:\.\.[/\\;]|%2e%2e[/\\%]|[/\\]\.\.(?:$|[/\\]))', re.I),
    ),
    (
        'WAF-XSS',
        'Possible script markup',
        re.compile(
            r"""(?:<\s*/?\s*script\b|javascript\s*:|<\s*(?:img|svg|iframe|object|body)\b[^>]*\bon(?:error|load|click|mouseover|focus)\s*=|\bon(?:error|load)\s*=\s*['"]?\w+\s*\()""",
            re.I,
        ),
    ),
    (
        'WAF-SQLI',
        'Possible SQL injection',
        re.compile(
            r"""(?:['"]\s*(?:or|and)\s+(?:\d+\s*=\s*\d+|['"][^'"]+['"]\s*=\s*['"][^'"]+['"])|\bunion\s+(?:all\s+)?select\b|(?:;|')\s*(?:drop|alter|truncate|delete)\s+(?:table|database)\b|'\s*(?:--|#|/\*))""",
            re.I,
        ),
    ),
    (
        'WAF-CMDI',
        'Possible command injection',
        re.compile(
            r'(?:(?:;|&&|\|\|)\s*(?:cat\s+/etc/passwd|cmd\.exe|powershell(?:\.exe)?|whoami\b|bash\s+-c|sh\s+-c)|`(?:whoami|cat\s+/etc/passwd)`)',
            re.I,
        ),
    ),
)


class WafModeUpdate(BaseModel):
    mode: WafMode


def inspect_request(path: str, query: str, body: str = '') -> list[dict[str, str]]:
    """Inspect bounded URL path, query string, and optional request body."""
    target = unquote_plus((path + '?' + query)[:8192])
    if body:
        bounded_body = body[:65536]
        decoded_body = unquote(bounded_body)
        target = f'{target}\n{bounded_body}\n{decoded_body}' if decoded_body != bounded_body else f'{target}\n{bounded_body}'
    return [{'rule_id': rule_id, 'reason': reason} for rule_id, reason, pattern in _rules if pattern.search(target)]


def _read_mode_from_db(con: sqlite3.Connection) -> WafMode:
    row = con.execute("SELECT value FROM waf_settings WHERE key = 'mode'").fetchone()
    if row and row[0] in ('detection-only', 'blocking'):
        return row[0]
    return 'detection-only'


def configure_event_database(path: Path | None) -> None:
    global _event_database, _mode
    with _lock:
        _event_database = path
        if path is None:
            _mode = 'detection-only'
            return
        with sqlite3.connect(path) as con:
            con.execute('CREATE TABLE IF NOT EXISTS waf_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
            _mode = _read_mode_from_db(con)


def get_mode() -> WafMode:
    with _lock:
        if _event_database is not None:
            with sqlite3.connect(_event_database) as con:
                con.execute('CREATE TABLE IF NOT EXISTS waf_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
                return _read_mode_from_db(con)
        return _mode


def set_mode(mode: WafMode) -> WafMode:
    global _mode
    with _lock:
        _mode = mode
        if _event_database is not None:
            with sqlite3.connect(_event_database) as con:
                con.execute('CREATE TABLE IF NOT EXISTS waf_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
                con.execute(
                    "INSERT INTO waf_settings(key, value) VALUES ('mode', ?) "
                    "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                    (mode,),
                )
        return _mode


def record_events(matches: list[dict[str, str]], status: str = 'detected') -> None:
    if not matches:
        return
    now = datetime.now(timezone.utc).isoformat()
    with _lock:
        if _event_database is not None:
            with sqlite3.connect(_event_database) as con:
                con.executemany(
                    'INSERT INTO waf_events(timestamp, rule_id, reason, status) VALUES (?, ?, ?, ?)',
                    [(now, m['rule_id'], m['reason'], status) for m in matches],
                )
                con.execute('DELETE FROM waf_events WHERE id NOT IN (SELECT id FROM waf_events ORDER BY id DESC LIMIT 200)')
            return
        for match in matches:
            _events.appendleft({'timestamp': now, 'status': status, **match})


def allow_request(client: str, now: float | None = None, limit: int = 120, window: float = 60.0) -> bool:
    """Per-process local rate limit; not a distributed production control."""
    current = time.monotonic() if now is None else now
    with _lock:
        for key in list(_buckets):
            if not _buckets[key] or _buckets[key][-1] <= current - window:
                del _buckets[key]
        if client not in _buckets and len(_buckets) >= 4096:
            return False
        bucket = _buckets.setdefault(client, deque())
        while bucket and bucket[0] <= current - window:
            bucket.popleft()
        if len(bucket) >= limit:
            return False
        bucket.append(current)
        return True


@router.get('/api/waf/events')
def get_events() -> dict:
    with _lock:
        if _event_database is not None:
            with sqlite3.connect(_event_database) as con:
                con.execute('CREATE TABLE IF NOT EXISTS waf_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
                mode = _read_mode_from_db(con)
                rows = con.execute('SELECT timestamp, rule_id, reason, status FROM waf_events ORDER BY id DESC LIMIT 200').fetchall()
            return {
                'mode': mode,
                'persistence': 'sqlite',
                'events': [dict(zip(('timestamp', 'rule_id', 'reason', 'status'), row)) for row in rows],
            }
        return {'mode': _mode, 'persistence': 'memory', 'events': list(_events)}


@router.post('/api/waf/mode')
def update_mode(payload: WafModeUpdate) -> dict[str, str]:
    return {'mode': set_mode(payload.mode)}
