from __future__ import annotations

import concurrent.futures

from ..models import ChatError, ChatReply, ErrorCode
from .agent_runner import AgentRunner
from .history_signer import HistorySigner
from .rate_limiter import RateLimiter
from .retry_policy import RetryPolicy
from .request_validator import ChatRequestValidator


class ChatService:
    """Caso de uso "visitante faz uma pergunta": valida → limita → pergunta ao agente → assina."""

    @staticmethod
    def provider_status(error: BaseException) -> int | None:
        """Status HTTP de um erro do Gemini (`code`) ou da Anthropic (`status_code`)."""
        return RetryPolicy.status_of(error)

    def __init__(
        self,
        *,
        validator: ChatRequestValidator,
        limiter: RateLimiter,
        runner: AgentRunner,
        signer: HistorySigner,
        available: bool = True,
        retry: RetryPolicy | None = None,
    ):
        self._validator = validator
        self._limiter = limiter
        self._runner = runner
        self._signer = signer
        self._available = available
        self._retry = retry or RetryPolicy(max_attempts=1)

    def ask(self, raw_body: bytes, client_id: str) -> ChatReply:
        if not self._available:
            raise ChatError(ErrorCode.UNAVAILABLE)
        request = self._validator.parse(raw_body)
        self._limiter.check(client_id)
        try:
            text = self._retry.call(lambda remaining: self._runner.run(request, timeout_s=remaining))
        except (TimeoutError, concurrent.futures.TimeoutError):
            raise ChatError(ErrorCode.TIMEOUT) from None
        except Exception as error:
            if self._retry.is_retryable(error):
                raise ChatError(ErrorCode.BUSY) from None
            raise
        if not text:
            raise ChatError(ErrorCode.EMPTY_REPLY)
        return ChatReply(text=text, signature=self._signer.sign(text))
