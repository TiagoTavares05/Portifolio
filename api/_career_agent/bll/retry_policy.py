from __future__ import annotations

import random
import time
from collections.abc import Callable
from dataclasses import dataclass, field

try:  # httpx vem com o google-genai; falha de rede até o provedor também é passageira
    from httpx import TransportError as _TransportError
except ImportError:  # pragma: no cover
    _TransportError = OSError


@dataclass(frozen=True)
class RetryPolicy:
    """Backoff exponencial com jitter ("full jitter") e orçamento total de tempo.

    Usado para erros passageiros do provedor (429 e 5xx). Não repete timeouts: eles já
    gastaram o orçamento, e repetir só faria o visitante esperar mais.
    """

    RETRYABLE_STATUSES = frozenset({429, 500, 502, 503, 504})

    max_attempts: int = 3
    base_delay_s: float = 0.6
    max_delay_s: float = 4.0
    total_budget_s: float = 25.0
    min_attempt_s: float = 4.0  # não começa uma tentativa sem pelo menos esse tempo pela frente
    rand: Callable[[], float] = field(default=random.random, repr=False, compare=False)
    sleep: Callable[[float], None] = field(default=time.sleep, repr=False, compare=False)
    clock: Callable[[], float] = field(default=time.monotonic, repr=False, compare=False)

    @staticmethod
    def status_of(error: BaseException) -> int | None:
        """Status HTTP de um erro do Gemini (`code`) ou da Anthropic (`status_code`)."""
        for attr in ("code", "status_code"):
            value = getattr(error, attr, None)
            if isinstance(value, int) and not isinstance(value, bool):
                return value
        return None

    def is_retryable(self, error: BaseException) -> bool:
        if isinstance(error, (_TransportError, ConnectionError)):
            return True
        return self.status_of(error) in self.RETRYABLE_STATUSES

    def delay(self, attempt: int) -> float:
        """Espera antes da tentativa `attempt + 1` (attempt começa em 1): aleatória em [0, teto]."""
        ceiling = min(self.max_delay_s, self.base_delay_s * (2 ** (attempt - 1)))
        return self.rand() * ceiling

    def call(self, operation: Callable[[float], str]) -> str:
        """Executa `operation(tempo_restante)` repetindo erros passageiros dentro do orçamento."""
        deadline = self.clock() + self.total_budget_s
        attempt = 1
        while True:
            try:
                return operation(max(0.1, deadline - self.clock()))
            except Exception as error:
                if attempt >= self.max_attempts or not self.is_retryable(error):
                    raise
                wait = self.delay(attempt)
                if deadline - self.clock() - wait < self.min_attempt_s:
                    raise
                self.sleep(wait)
                attempt += 1
