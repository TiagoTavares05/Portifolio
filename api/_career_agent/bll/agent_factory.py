from __future__ import annotations

from google.adk.agents import LlmAgent
from google.genai import types

from ..config import Settings
from .instruction_builder import InstructionBuilder
from .prompt_guard import PromptGuard


class CareerAgentFactory:
    """Cria o LlmAgent do ADK. Superfície mínima: nenhuma ferramenta, instrução fixa, guardrail."""

    AGENT_NAME = "assistente_carreira_tiago"

    def __init__(self, settings: Settings, instructions: InstructionBuilder, guard: PromptGuard):
        self._settings = settings
        self._instructions = instructions
        self._guard = guard

    def create(self) -> LlmAgent:
        return LlmAgent(
            name=self.AGENT_NAME,
            model=self._settings.model,
            description="Responde perguntas sobre a carreira e o perfil do Tiago Tavares.",
            instruction=self._instructions.build,
            generate_content_config=self.generate_config(),
            before_model_callback=self._guard.before_model,
            tools=[],
        )

    def generate_config(self) -> types.GenerateContentConfig:
        config = types.GenerateContentConfig(
            temperature=self._settings.temperature, max_output_tokens=self._settings.max_output_tokens
        )
        if self._settings.model.startswith("gemini-3"):
            # Respostas curtas e factuais: pouco raciocínio = menos latência e custo.
            config.thinking_config = types.ThinkingConfig(thinking_level="low")
        return config
