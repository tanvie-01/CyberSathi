"""Conservative string normalization for an experimental URL classifier.

Keep www, query, fragments and percent escapes: these may change the target.
Do not fetch submitted URLs.
"""
from urllib.parse import urlsplit, urlunsplit


def normalize_for_model(url: str) -> str:
    parsed = urlsplit(url)
    return urlunsplit((parsed.scheme.lower(), parsed.netloc.lower(), parsed.path or '/', parsed.query, parsed.fragment))
