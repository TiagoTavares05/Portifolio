import json
import time

import pytest

from _career_agent.bll import AgentRunner, ChatRequestValidator, ChatService, HistorySigner, RateLimiter
from _career_agent.models import ChatError, ErrorCode

from conftest import SECRET


class StubRunner(AgentRunner):
    def __init__(self, reply="resposta", error=None):
        self.reply, self.error, self.requests = reply, error, []

    def run(self, request):
        self.requests.append(request)
        if self.error:
            raise self.error
        return self.reply


def make_service(runner=None, available=True, per_ip=5):
    signer = HistorySigner(SECRET)
    return ChatService(
        validator=ChatRequestValidator(signer),
        limiter=RateLimiter(per_ip=per_ip, window_s=60, daily=100),
        runner=runner or StubRunner(),
        signer=signer,
        available=available,
    ), signer


def body(message="Oi"):
    return json.dumps({"message": message}).encode()


def test_happy_path_signs_reply():
    service, signer = make_service()
    reply = service.ask(body(), "1.1.1.1")
    assert reply.text == "resposta"
    assert signer.verify(reply.text, reply.signature)


def test_unavailable_without_credentials_never_calls_model():
    runner = StubRunner()
    service, _ = make_service(runner, available=False)
    with pytest.raises(ChatError) as error:
        service.ask(body(), "1.1.1.1")
    assert error.value.code is ErrorCode.UNAVAILABLE and runner.requests == []


def test_invalid_input_does_not_consume_rate_limit():
    service, _ = make_service(per_ip=1)
    with pytest.raises(ChatError):
        service.ask(body("   "), "1.1.1.1")
    service.ask(body(), "1.1.1.1")


def test_rate_limit_blocks_before_model():
    runner = StubRunner()
    service, _ = make_service(runner, per_ip=1)
    service.ask(body(), "1.1.1.1")
    with pytest.raises(ChatError) as error:
        service.ask(body(), "1.1.1.1")
    assert error.value.code is ErrorCode.RATE_LIMITED and len(runner.requests) == 1


@pytest.mark.parametrize(
    "runner, code",
    [(StubRunner(error=TimeoutError()), ErrorCode.TIMEOUT), (StubRunner(reply=""), ErrorCode.EMPTY_REPLY)],
)
def test_runner_failures_map_to_public_codes(runner, code):
    service, _ = make_service(runner)
    with pytest.raises(ChatError) as error:
        service.ask(body(), "1.1.1.1")
    assert error.value.code is code


def test_real_runner_timeout_becomes_timeout_error(agent):
    from _career_agent.bll import AdkAgentRunner

    class SlowRunner(AdkAgentRunner):
        async def run_async(self, request):
            import asyncio

            await asyncio.sleep(5)

    service, _ = make_service(SlowRunner(agent, timeout_s=0.1))
    start = time.monotonic()
    with pytest.raises(ChatError) as error:
        service.ask(body(), "1.1.1.1")
    assert error.value.code is ErrorCode.TIMEOUT and time.monotonic() - start < 3
