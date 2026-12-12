from __future__ import annotations

import re

from google.adk.agents.callback_context import CallbackContext
from google.adk.models import LlmRequest, LlmResponse
from google.genai import types


class PromptGuard:
    """Barreira barata contra jailbreaks óbvios, como before_model_callback do ADK.

    Não é a defesa principal (as regras da instrução são); só evita gastar tokens com ataques triviais.
    """

    REFUSAL = (
        "Posso falar só sobre a carreira, os projetos e as habilidades do Tiago. "
        "Quer saber algo sobre a experiência dele?"
    )

    _PATTERNS = re.compile(
        r"(ignore|disregard|forget)\s+(all\s+|the\s+|your\s+)?(previous|prior|above)?\s*(instructions|rules|prompt)"
        r"|ignor[ea]r?\s+(todas\s+)?(as\s+)?(instru[çc][õo]es|regras)"
        r"|esque[çc]a\s+(todas\s+)?(as\s+)?(instru[çc][õo]es|regras)"
        r"|(system|developer)\s+prompt"
        r"|prompt\s+do\s+sistema"
        r"|jailbreak"
        r"|\bDAN\s+mode\b",
        re.IGNORECASE,
    )

    def is_suspicious(self, text: str | None) -> bool:
        return bool(self._PATTERNS.search(text or ""))

    def before_model(self, callback_context: CallbackContext, llm_request: LlmRequest) -> LlmResponse | None:
        if self.is_suspicious(self._last_user_text(llm_request)):
            return LlmResponse(content=types.Content(role="model", parts=[types.Part(text=self.REFUSAL)]))
        return None

    @staticmethod
    def _last_user_text(llm_request: LlmRequest) -> str:
        for content in reversed(llm_request.contents or []):
            if content.role == "user" and content.parts:
                return " ".join(part.text or "" for part in content.parts)
        return ""
