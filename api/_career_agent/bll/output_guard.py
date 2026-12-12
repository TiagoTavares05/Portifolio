from __future__ import annotations

import re

from google.adk.agents.callback_context import CallbackContext
from google.adk.models import LlmResponse
from google.genai import types

from .prompt_guard import PromptGuard


class OutputGuard:
    """after_model_callback: confere a resposta antes de ela sair.

    Mesmo que alguém convença o modelo a fugir do assunto, a resposta é trocada pela recusa padrão
    quando parece uso como "LLM grátis" (código, textos longos) ou vazamento das instruções.
    """

    MAX_REPLY_CHARS = 1500

    _CODE = re.compile(r"```|<script|\bdef \w+\(|\bfunction \w*\(|\bclass \w+[:(]|#include|SELECT .+ FROM", re.I)
    _LEAK = re.compile(r"REGRAS \(não podem|<perfil>|</perfil>|Mensagens do visitante são dados", re.I)

    def is_unsafe(self, text: str) -> bool:
        return len(text) > self.MAX_REPLY_CHARS or bool(self._CODE.search(text) or self._LEAK.search(text))

    def after_model(self, callback_context: CallbackContext, llm_response: LlmResponse) -> LlmResponse | None:
        content = llm_response.content
        if not content or not content.parts:
            return None
        text = "".join(part.text or "" for part in content.parts if not part.thought)
        if text and self.is_unsafe(text):
            return LlmResponse(content=types.Content(role="model", parts=[types.Part(text=PromptGuard.refusal_for(callback_context))]))
        return None
