"""Alert-only, flat-directory demonstration; never reads file contents."""
import os
import sqlite3
import threading
import time
from datetime import datetime, timezone
from collections import deque
from pathlib import Path
from fastapi import APIRouter, HTTPException
from app.config import get_settings

router = APIRouter()
_lock = threading.Lock()
_monitor = None


def _count_extension_changes(removed: set[str], created: set[str]) -> int:
    if not removed or not created:
        return 0
    matched = 0
    remaining_created = set(created)
    for old_name in sorted(removed):
        old_path = Path(old_name)
        match = None
        for new_name in sorted(remaining_created):
            new_path = Path(new_name)
            if new_name.startswith(old_name + '.') or (old_path.stem == new_path.stem and old_path.suffix != new_path.suffix):
                match = new_name
                break
        if match is not None:
            remaining_created.remove(match)
            matched += 1
    return matched


class FolderMonitor:
    def __init__(self, directory: Path, threshold: int = 8, window: float = 20, save_alert=None):
        self.directory = directory
        self.threshold = threshold
        self.window = window
        self.previous = None
        self.events = deque()
        self.extension_events = deque()
        self.save_alert = save_alert
        self.alert_recorded = False
        self.state = {
            'status': 'starting',
            'affected_files': 0,
            'window_seconds': window,
            'created_count': 0,
            'modified_count': 0,
            'deleted_count': 0,
            'extension_changes': 0,
            'reasons': [],
        }

    def snapshot(self):
        if self.directory.is_symlink() or self.directory.is_junction():
            raise OSError('Linked monitoring directory is not permitted')
        files = {}
        with os.scandir(self.directory) as entries:
            for entry in entries:
                if entry.is_file(follow_symlinks=False):
                    if len(files) >= 1000:
                        raise OSError('Monitoring directory is too large')
                    try:
                        stat = entry.stat(follow_symlinks=False)
                        files[entry.name] = (stat.st_size, stat.st_mtime_ns)
                    except FileNotFoundError:
                        continue
        return files

    def sample(self, now=None):
        now = time.monotonic() if now is None else now
        try:
            current = self.snapshot()
        except OSError:
            self.previous = None
            self.events.clear()
            self.extension_events.clear()
            self.alert_recorded = False
            self.state = {
                'status': 'unavailable',
                'affected_files': 0,
                'window_seconds': self.window,
                'created_count': 0,
                'modified_count': 0,
                'deleted_count': 0,
                'extension_changes': 0,
                'reasons': [],
            }
            return
        if self.previous is not None:
            created = set(current.keys()) - set(self.previous.keys())
            deleted = set(self.previous.keys()) - set(current.keys())
            modified = {name for name in current.keys() & self.previous.keys() if current[name] != self.previous[name]}
            for name in created:
                self.events.append((now, 'created', name))
            for name in modified:
                self.events.append((now, 'modified', name))
            for name in deleted:
                self.events.append((now, 'deleted', name))
            ext_count = _count_extension_changes(deleted, created)
            if ext_count:
                self.extension_events.append((now, ext_count))
        self.previous = current
        while self.events and self.events[0][0] <= now - self.window:
            self.events.popleft()
        while self.extension_events and self.extension_events[0][0] <= now - self.window:
            self.extension_events.popleft()
        affected = len({name for _, _, name in self.events})
        created_count = len({name for _, kind, name in self.events if kind == 'created'})
        modified_count = len({name for _, kind, name in self.events if kind == 'modified'})
        deleted_count = len({name for _, kind, name in self.events if kind == 'deleted'})
        extension_changes = sum(count for _, count in self.extension_events)
        reasons = []
        if affected >= self.threshold:
            reasons.append('rapid_file_changes')
        if extension_changes >= max(2, self.threshold // 2):
            reasons.append('extension_changes')
        self.state = {
            'status': 'possible_ransomware_behavior' if reasons else 'monitoring',
            'affected_files': affected,
            'window_seconds': self.window,
            'created_count': created_count,
            'modified_count': modified_count,
            'deleted_count': deleted_count,
            'extension_changes': extension_changes,
            'reasons': reasons,
        }
        if not reasons:
            self.alert_recorded = False
        elif self.save_alert and not self.alert_recorded:
            try:
                self.save_alert(affected, self.window)
                self.alert_recorded = True
            except sqlite3.Error:
                self.state['history_error'] = True


def save_history_alert(affected_files: int, window_seconds: float) -> None:
    with sqlite3.connect(get_settings().database_path) as con:
        con.execute('INSERT INTO ransomware_alerts(timestamp, affected_files, window_seconds) VALUES (?, ?, ?)',
                    (datetime.now(timezone.utc).isoformat(), affected_files, window_seconds))


def sample_monitor():
    with _lock:
        if _monitor is not None:
            _monitor.sample()


@router.post('/api/ransomware/start')
def start_monitor():
    global _monitor
    directory = get_settings().database_path.parent / 'ransomware_test'
    try:
        if directory.is_symlink() or directory.is_junction():
            raise OSError('Invalid directory')
        directory.mkdir(parents=True, exist_ok=True)
        if directory.is_symlink() or directory.is_junction():
            raise OSError('Invalid directory')
        with _lock:
            if _monitor is None:
                _monitor = FolderMonitor(directory, save_alert=save_history_alert)
                _monitor.sample()
            state = dict(_monitor.state)
    except OSError:
        raise HTTPException(503, 'Test folder unavailable') from None
    return {'folder': str(directory), **state}


@router.post('/api/ransomware/stop')
def stop_monitor():
    global _monitor
    with _lock:
        _monitor = None
    return {'status': 'stopped'}


@router.get('/api/ransomware/status')
def monitor_status():
    with _lock:
        if _monitor is None:
            return {'status': 'stopped'}
        return {'folder': str(_monitor.directory), **_monitor.state}


@router.get('/api/ransomware/events')
def alert_history():
    try:
        with sqlite3.connect(get_settings().database_path) as con:
            rows = con.execute('SELECT id, timestamp, affected_files, window_seconds FROM ransomware_alerts ORDER BY id DESC LIMIT 200').fetchall()
    except sqlite3.Error:
        raise HTTPException(503, 'Alert history unavailable') from None
    return {'events': [dict(zip(('id', 'timestamp', 'affected_files', 'window_seconds'), row)) for row in rows]}
