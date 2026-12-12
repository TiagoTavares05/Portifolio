from __future__ import annotations

import threading
import time
from abc import ABC, abstractmethod
from typing import Callable


class CounterStore(ABC):
    """Contador com expiração (janela fixa). Usado pelo RateLimiter."""

    @abstractmethod
    def incr(self, key: str, window_s: int) -> int:
        """Incrementa a chave e devolve o valor atual; a chave expira após `window_s`."""


class MemoryCounterStore(CounterStore):
    """Em memória, por instância. Plano B quando não há Redis."""

    MAX_KEYS = 10_000

    def __init__(self, clock: Callable[[], float] = time.time):
        self._clock = clock
        self._lock = threading.Lock()
        self._buckets: dict[str, tuple[int, float]] = {}

    def incr(self, key: str, window_s: int) -> int:
        now = self._clock()
        with self._lock:
            count, expires = self._buckets.get(key, (0, 0.0))
            if now >= expires:
                count, expires = 0, now + window_s
            count += 1
            self._buckets[key] = (count, expires)
            if len(self._buckets) > self.MAX_KEYS:
                self._buckets = {k: v for k, v in self._buckets.items() if v[1] > now}
            return count


class UpstashCounterStore(CounterStore):
    """Compartilhado entre instâncias via Upstash Redis (API REST)."""

    def __init__(self, url: str, token: str, client=None):
        if client is None:
            import httpx  # já vem com o google-adk

            client = httpx.Client(base_url=url.rstrip("/"), headers={"Authorization": f"Bearer {token}"}, timeout=2.0)
        self._client = client

    def incr(self, key: str, window_s: int) -> int:
        response = self._client.post("/pipeline", json=[["INCR", key], ["EXPIRE", key, str(window_s), "NX"]])
        response.raise_for_status()
        return int(response.json()[0]["result"])
