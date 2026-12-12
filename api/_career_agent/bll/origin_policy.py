from __future__ import annotations

from urllib.parse import urlsplit


class OriginPolicy:
    """Aceita só chamadas do próprio site (mesmo host) ou de origens listadas explicitamente."""

    def __init__(self, allowed_origins: frozenset[str] | set[str] = frozenset()):
        self._allowed = frozenset(o.rstrip("/").lower() for o in allowed_origins)

    def is_allowed(self, origin: str | None, host: str | None) -> bool:
        if not origin:
            return False
        origin = origin.rstrip("/").lower()
        if origin in self._allowed:
            return True
        parts = urlsplit(origin)
        return bool(host) and parts.scheme in ("https", "http") and parts.netloc == host.lower()

    @staticmethod
    def client_ip(headers) -> str:
        for name in ("x-vercel-forwarded-for", "x-real-ip", "x-forwarded-for"):
            value = headers.get(name)
            if value:
                return value.split(",")[0].strip()
        return "unknown"
