from __future__ import annotations

import json

from ..models import ChatError, ChatRequest, ErrorCode, Language, Role, Turn
from .history_signer import HistorySigner


class ChatRequestValidator:
    """Converte o corpo bruto da requisição num ChatRequest confiável (ou lança ChatError)."""

    MAX_BODY_BYTES = 16 * 1024
    MAX_MESSAGE_CHARS = 600
    MAX_HISTORY_ITEMS = 8  # 4 trocas: o bastante para contexto, pouco para abuso
    MAX_HISTORY_TEXT_CHARS = 1500
    MAX_HISTORY_TOTAL_CHARS = 6000

    def __init__(self, signer: HistorySigner):
        self._signer = signer

    def parse(self, raw: bytes) -> ChatRequest:
        if len(raw) > self.MAX_BODY_BYTES:
            raise ChatError(ErrorCode.TOO_LARGE)
        data = self._load_json(raw)

        message = self.clean(data.get("message")) if isinstance(data.get("message"), str) else ""
        if not message:
            raise ChatError(ErrorCode.EMPTY_MESSAGE)
        if len(message) > self.MAX_MESSAGE_CHARS:
            raise ChatError(ErrorCode.MESSAGE_TOO_LONG)

        history = data.get("history", [])
        if not isinstance(history, list):
            raise ChatError(ErrorCode.INVALID_HISTORY)
        return ChatRequest(
            message=message,
            history=self._trusted_history(history),
            language=Language.parse(data.get("lang")),
        )

    @staticmethod
    def clean(text: str) -> str:
        """Remove caracteres de controle (menos quebra de linha e tab) e espaços nas pontas."""
        return "".join(ch for ch in text if ch in "\n\t" or ch.isprintable()).strip()

    @staticmethod
    def _load_json(raw: bytes) -> dict:
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ChatError(ErrorCode.INVALID_JSON) from None
        if not isinstance(data, dict):
            raise ChatError(ErrorCode.INVALID_JSON)
        return data

    def _trusted_history(self, items: list) -> tuple[Turn, ...]:
        turns: list[Turn] = []
        total = 0
        # Do mais recente para o mais antigo, parando no teto total de caracteres.
        for item in reversed(items[-self.MAX_HISTORY_ITEMS :]):
            turn = self._to_turn(item)
            if turn is None:
                continue
            total += len(turn.text)
            if total > self.MAX_HISTORY_TOTAL_CHARS:
                break
            turns.append(turn)
        return tuple(reversed(turns))

    def _to_turn(self, item: object) -> Turn | None:
        if not isinstance(item, dict) or not isinstance(item.get("text"), str):
            return None
        try:
            role = Role(item.get("role"))
        except ValueError:
            return None
        text = self.clean(item["text"])[: self.MAX_HISTORY_TEXT_CHARS]
        if not text:
            return None
        if role is Role.USER:
            return Turn(role, text[: self.MAX_MESSAGE_CHARS])
        signature = item.get("sig")
        if not self._signer.verify(text, signature):
            return None  # fala do assistente forjada (ou assinada por outra instância): descarta
        return Turn(role, text, signature)
