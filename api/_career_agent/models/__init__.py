"""Modelos (classes de domínio) do agente: objetos imutáveis, sem I/O."""

from .chat import ChatReply, ChatRequest, Language, Role, Turn
from .errors import ChatError, ErrorCode

__all__ = ["ChatError", "ChatReply", "ChatRequest", "ErrorCode", "Language", "Role", "Turn"]
