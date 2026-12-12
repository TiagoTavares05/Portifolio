from __future__ import annotations

from google.adk.agents import LlmAgent
from google.adk.models import BaseLlm, FallbackModel
from google.adk.models.anthropic_llm import AnthropicGenerateContentConfig, AnthropicLlm
from google.genai import types

from ..config import Settings
from .instruction_builder import InstructionBuilder
from .output_guard import OutputGuard
from .prompt_guard import PromptGuard


class CareerAgentFactory:
    """Cria o LlmAgent do ADK com superfície mínima: nenhuma ferramenta, instrução fixa e
    guardrails antes (PromptGuard) e depois (OutputGuard) do modelo."""

    AGENT_NAME = "assistente_carreira_tiago"

    def __init__(
        self,
        settings: Settings,
        instructions: InstructionBuilder,
        guard: PromptGuard,
        output_guard: OutputGuard | None = None,
    ):
        self._settings = settings
        self._instructions = instructions
        self._guard = guard
        self._output_guard = output_guard or OutputGuard()

    def create(self) -> LlmAgent:
        return LlmAgent(
            name=self.AGENT_NAME,
            model=self.model(),
            description="Responde perguntas sobre a carreira e o perfil do Tiago Tavares.",
            instruction=self._instructions.build,
            generate_content_config=self.generate_config(),
            before_model_callback=self._guard.before_model,
            after_model_callback=self._output_guard.after_model,
            tools=[],
        )

    def model(self) -> BaseLlm | str:
        if self._settings.is_claude:
            # Integração nativa do ADK com a API da Anthropic (SDK oficial `anthropic`).
            # Lê ANTHROPIC_API_KEY do ambiente.
            return AnthropicLlm(model=self._settings.model, max_tokens=self._settings.max_output_tokens)
        if self._settings.fallback_models:
            # FallbackModel do ADK: se o principal responder 429/5xx (sobrecarga ou limite
            # gratuito), a mesma pergunta vai para o próximo modelo da lista.
            return FallbackModel(models=[self._settings.model, *self._settings.fallback_models])
        return self._settings.model

    def generate_config(self) -> types.GenerateContentConfig:
        if self._settings.is_claude:
            return AnthropicGenerateContentConfig(
                max_output_tokens=self._settings.max_output_tokens, effort=self._settings.effort
            )
        config = types.GenerateContentConfig(
            temperature=self._settings.temperature, max_output_tokens=self._settings.max_output_tokens
        )
        if self._settings.model.startswith("gemini-3"):
            config.thinking_config = types.ThinkingConfig(thinking_level="low")
        return config
