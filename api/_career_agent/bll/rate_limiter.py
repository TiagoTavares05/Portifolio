from __future__ import annotations

import logging
import time
from typing import Callable

from ..dal import CounterStore, MemoryCounterStore
from ..models import ChatError, ErrorCode

log = logging.getLogger("career_agent")


class RateLimiter:
    """Protege o custo da API em três níveis: rajada por visitante (IP anonimizado),
    teto diário por visitante e teto diário global."""

    DAY_S = 86_400

    def __init__(
        self,
        *,
        per_ip: int,
        window_s: int,
        daily: int,
        per_ip_daily: int | None = None,
        store: CounterStore | None = None,
        fallback: CounterStore | None = None,
        anonymize: Callable[[str], str] = lambda value: value,
        today: Callable[[], str] = lambda: time.strftime("%Y-%m-%d", time.gmtime()),
    ):
        self.per_ip, self.window_s, self.daily = per_ip, window_s, daily
        self.per_ip_daily = per_ip_daily
        self._store = store
        self._fallback = fallback or MemoryCounterStore()
        self._anonymize = anonymize
        self._today = today

    def check(self, client_id: str) -> None:
        visitor = self._anonymize(client_id)
        if self._incr(f"chat:ip:{visitor}", self.window_s) > self.per_ip:
            raise ChatError(ErrorCode.RATE_LIMITED)
        if self.per_ip_daily and self._incr(f"chat:ipday:{self._today()}:{visitor}", self.DAY_S) > self.per_ip_daily:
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
