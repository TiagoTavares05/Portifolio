from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum


class Language(str, Enum):
    """Idioma em que o site está aberto (o agente responde nele)."""

    PT = "pt"
    EN = "en"

    @classmethod
    def parse(cls, value: object) -> "Language":
        """Aceita só "pt"/"en" (e variações como "en-US"); qualquer outra coisa vira português."""
        if isinstance(value, str) and value.strip().lower()[:2] == "en":
            return cls.EN
        return cls.PT


class Role(str, Enum):
    USER = "user"
    MODEL = "model"


@dataclass(frozen=True, slots=True)
class Turn:
    """Uma fala do histórico. `signature` só existe nas falas do modelo."""

    role: Role
    text: str
    signature: str | None = None


@dataclass(frozen=True, slots=True)
class ChatRequest:
    """Pergunta já validada, com o histórico confiável (falas do modelo verificadas)."""

    message: str
    history: tuple[Turn, ...] = field(default_factory=tuple)
    language: Language = Language.PT


@dataclass(frozen=True, slots=True)
class ChatReply:
    text: str
    signature: str

    def to_dict(self) -> dict[str, str]:
        return {"reply": self.text, "sig": self.signature}
