from __future__ import annotations

import logging
import time
from typing import Callable

from ..dal import CounterStore, MemoryCounterStore
from ..models import ChatError, ErrorCode

log = logging.getLogger("career_agent")


class RateLimiter:
    """Limite por visitante (IP anonimizado) e teto diário global, para proteger o custo da API."""

    DAY_S = 86_400

    def __init__(
        self,
        *,
        per_ip: int,
        window_s: int,
        daily: int,
        store: CounterStore | None = None,
        fallback: CounterStore | None = None,
        anonymize: Callable[[str], str] = lambda value: value,
        today: Callable[[], str] = lambda: time.strftime("%Y-%m-%d", time.gmtime()),
    ):
        self.per_ip, self.window_s, self.daily = per_ip, window_s, daily
        self._store = store
        self._fallback = fallback or MemoryCounterStore()
        self._anonymize = anonymize
        self._today = today

    def check(self, client_id: str) -> None:
        if self._incr(f"chat:ip:{self._anonymize(client_id)}", self.window_s) > self.per_ip:
            raise ChatError(ErrorCode.RATE_LIMITED)
        if self._incr(f"chat:day:{self._today()}", self.DAY_S) > self.daily:
            raise ChatError(ErrorCode.DAILY_LIMIT)

    def _incr(self, key: str, window_s: int) -> int:
        if self._store is not None:
            try:
                return self._store.incr(key, window_s)
            except Exception as exc:  # Redis fora do ar: cai para memória em vez de derrubar o chat
                log.warning("rate limit: store indisponível (%s); usando memória", type(exc).__name__)
        return self._fallback.incr(key, window_s)
