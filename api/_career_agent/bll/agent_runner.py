from __future__ import annotations

import asyncio
import threading
import uuid
from abc import ABC, abstractmethod

from google.adk.agents import BaseAgent
from google.adk.events import Event
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types

from ..models import ChatRequest, Role
from .instruction_builder import LANGUAGE_STATE_KEY


class AgentRunner(ABC):
    """Porta para "perguntar ao agente". Permite trocar o ADK por um dublê nos testes."""

    @abstractmethod
    def run(self, request: ChatRequest, timeout_s: float | None = None) -> str:
        """Responde à pergunta; `timeout_s` limita esta tentativa (None = padrão do runner)."""


class AdkAgentRunner(AgentRunner):
    """Executa o agente ADK sem estado no servidor.

    Cada pergunta cria uma sessão em memória, recoloca o histórico validado e apaga a sessão no fim.
    Usa um único event loop por instância (numa thread), porque o cliente HTTP do Gemini fica
    preso ao loop em que foi criado.
    """

    APP_NAME = "portfolio_tiago"
    USER_ID = "visitor"

    def __init__(self, agent: BaseAgent, timeout_s: float = 25.0):
        self._agent = agent
        self._timeout_s = timeout_s
        self._sessions = InMemorySessionService()
        self._runner = Runner(app_name=self.APP_NAME, agent=agent, session_service=self._sessions)
        self._loop = asyncio.new_event_loop()
        threading.Thread(target=self._loop.run_forever, name="adk-loop", daemon=True).start()

    def run(self, request: ChatRequest, timeout_s: float | None = None) -> str:
        timeout = min(self._timeout_s, timeout_s) if timeout_s else self._timeout_s
        coro = asyncio.wait_for(self.run_async(request), timeout=timeout)
        return asyncio.run_coroutine_threadsafe(coro, self._loop).result(timeout=timeout + 5)

    async def run_async(self, request: ChatRequest) -> str:
        session = await self._sessions.create_session(
            app_name=self.APP_NAME,
            user_id=self.USER_ID,
            session_id=uuid.uuid4().hex,
            state={LANGUAGE_STATE_KEY: request.language.value},
        )
        try:
            for turn in request.history:
                author = "user" if turn.role is Role.USER else self._agent.name  # "user" é o autor que o ADK reconhece
                event = Event(invocation_id="history", author=author, content=self._content(turn.role.value, turn.text))
                await self._sessions.append_event(session, event)

            reply = ""
            async for event in self._runner.run_async(
                user_id=self.USER_ID, session_id=session.id, new_message=self._content("user", request.message)
            ):
                if event.is_final_response() and event.content and event.content.parts:
                    reply = "".join(p.text or "" for p in event.content.parts if not p.thought).strip()
            return reply
        finally:
            await self._sessions.delete_session(app_name=self.APP_NAME, user_id=self.USER_ID, session_id=session.id)

    @staticmethod
    def _content(role: str, text: str) -> types.Content:
        return types.Content(role=role, parts=[types.Part(text=text)])
