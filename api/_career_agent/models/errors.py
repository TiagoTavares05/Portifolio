from __future__ import annotations

from enum import Enum


class ErrorCode(str, Enum):
    """Códigos públicos de erro. O front traduz cada um (chat.errors.<código> no i18n)."""

    INVALID_JSON = "invalid_json"
    EMPTY_MESSAGE = "empty_message"
    MESSAGE_TOO_LONG = "message_too_long"
    INVALID_HISTORY = "invalid_history"
    TOO_LARGE = "too_large"
    FORBIDDEN_ORIGIN = "forbidden_origin"
    UNSUPPORTED_MEDIA_TYPE = "unsupported_media_type"
    METHOD_NOT_ALLOWED = "method_not_allowed"
    RATE_LIMITED = "rate_limited"
    DAILY_LIMIT = "daily_limit"
    UNAVAILABLE = "unavailable"
    BUSY = "busy"  # modelo sobrecarregado ou limite do provedor atingido
    EMPTY_REPLY = "empty_reply"
    TIMEOUT = "timeout"
    INTERNAL = "internal"


_STATUS = {
    ErrorCode.INVALID_JSON: 400,
    ErrorCode.EMPTY_MESSAGE: 400,
    ErrorCode.MESSAGE_TOO_LONG: 400,
    ErrorCode.INVALID_HISTORY: 400,
    ErrorCode.FORBIDDEN_ORIGIN: 403,
    ErrorCode.METHOD_NOT_ALLOWED: 405,
    ErrorCode.TOO_LARGE: 413,
    ErrorCode.UNSUPPORTED_MEDIA_TYPE: 415,
    ErrorCode.RATE_LIMITED: 429,
    ErrorCode.DAILY_LIMIT: 429,
    ErrorCode.INTERNAL: 500,
    ErrorCode.EMPTY_REPLY: 502,
    ErrorCode.UNAVAILABLE: 503,
    ErrorCode.BUSY: 503,
    ErrorCode.TIMEOUT: 504,
}


class ChatError(Exception):
    """Erro esperado do chat: carrega o código público e o status HTTP correspondente."""

    def __init__(self, code: ErrorCode):
        super().__init__(code.value)
        self.code = code

    @property
    def status(self) -> int:
        return _STATUS[self.code]
