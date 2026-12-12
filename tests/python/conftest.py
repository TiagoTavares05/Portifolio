import sys
from pathlib import Path
from typing import AsyncGenerator, ClassVar

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "api"))

from google.adk.models import BaseLlm, LlmRequest, LlmResponse  # noqa: E402
from google.genai import types  # noqa: E402

from _career_agent.config import Settings  # noqa: E402

SECRET = "s" * 40


class FakeLlm(BaseLlm):
    """Modelo falso para o ADK: ecoa a última mensagem, sem rede e sem chave de API."""

    model: str = "fake-llm"
    requests: ClassVar[list] = []

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False
    ) -> AsyncGenerator[LlmResponse, None]:
        FakeLlm.requests.append(llm_request)
        last = llm_request.contents[-1].parts[0].text
        yield LlmResponse(content=types.Content(role="model", parts=[types.Part(text=f"eco: {last}")]))


@pytest.fixture
def fake_llm():
    FakeLlm.requests = []
    return FakeLlm


@pytest.fixture
def settings():
    return Settings(history_secret=SECRET, has_credentials=True)


@pytest.fixture
def agent(settings, fake_llm):
    from _career_agent.container import build_agent

    built = build_agent(settings)
    built.model = fake_llm()
    return built
