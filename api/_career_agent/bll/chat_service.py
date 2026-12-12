from __future__ import annotations

import concurrent.futures

from ..models import ChatError, ChatReply, ErrorCode
from .agent_runner import AgentRunner
from .history_signer import HistorySigner
from .rate_limiter import RateLimiter
from .request_validator import ChatRequestValidator


class ChatService:
    """Caso de uso "visitante faz uma pergunta": valida → limita → pergunta ao agente → assina."""

    def __init__(
        self,
        *,
        validator: ChatRequestValidator,
        limiter: RateLimiter,
        runner: AgentRunner,
        signer: HistorySigner,
        available: bool = True,
    ):
        self._validator = validator
        self._limiter = limiter
        self._runner = runner
        self._signer = signer
        self._available = available

    def ask(self, raw_body: bytes, client_id: str) -> ChatReply:
        if not self._available:
            raise ChatError(ErrorCode.UNAVAILABLE)
        request = self._validator.parse(raw_body)
        self._limiter.check(client_id)
        try:
            text = self._runner.run(request)
        except (TimeoutError, concurrent.futures.TimeoutError):
            raise ChatError(ErrorCode.TIMEOUT) from None
        if not text:
            raise ChatError(ErrorCode.EMPTY_REPLY)
        return ChatReply(text=text, signature=self._signer.sign(text))
