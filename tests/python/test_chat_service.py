import json
import time

import pytest

from _career_agent.bll import AgentRunner, ChatRequestValidator, ChatService, HistorySigner, RateLimiter
from _career_agent.models import ChatError, ErrorCode

from conftest import SECRET


class StubRunner(AgentRunner):
    def __init__(self, reply="resposta", error=None):
        self.reply, self.error, self.requests = reply, error, []

    def run(self, request, timeout_s=None):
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


class ProviderError(Exception):
    def __init__(self, code):
        super().__init__(f"status {code}")
        self.code = code


@pytest.mark.parametrize("status", [429, 503])
def test_provider_overload_becomes_busy(status):
    service, _ = make_service(StubRunner(error=ProviderError(status)))
    with pytest.raises(ChatError) as error:
        service.ask(body(), "1.1.1.1")
    assert error.value.code is ErrorCode.BUSY


def test_other_provider_errors_bubble_up_as_internal():
    service, _ = make_service(StubRunner(error=ProviderError(400)))
    with pytest.raises(ProviderError):
        service.ask(body(), "1.1.1.1")


def test_real_gemini_error_status_is_read():
    from google.genai.errors import ServerError

    err = ServerError(503, {"error": {"message": "high demand", "status": "UNAVAILABLE"}})
    assert ChatService.provider_status(err) == 503


class FlakyRunner(AgentRunner):
    """Falha com os erros dados, em ordem, e depois responde."""

    def __init__(self, *errors, reply="voltou"):
        self.errors, self.reply, self.timeouts = list(errors), reply, []

    def run(self, request, timeout_s=None):
        self.timeouts.append(timeout_s)
        if self.errors:
            raise self.errors.pop(0)
        return self.reply


def no_wait_policy(**overrides):
    from _career_agent.bll import RetryPolicy

    sleeps = []
    options = dict(max_attempts=3, rand=lambda: 1.0, sleep=sleeps.append, min_attempt_s=0)
    options.update(overrides)
    return RetryPolicy(**options), sleeps


def make_retrying_service(runner, **overrides):
    policy, sleeps = no_wait_policy(**overrides)
    signer = HistorySigner(SECRET)
    service = ChatService(
        validator=ChatRequestValidator(signer),
        limiter=RateLimiter(per_ip=5, window_s=60, daily=100),
        runner=runner,
        signer=signer,
        retry=policy,
    )
    return service, sleeps


@pytest.mark.parametrize("status", [429, 500, 502, 503, 504])
def test_transient_provider_errors_are_retried(status):
    runner = FlakyRunner(ProviderError(status), ProviderError(status))
    service, sleeps = make_retrying_service(runner)
    assert service.ask(body(), "1.1.1.1").text == "voltou"
    assert len(runner.timeouts) == 3 and sleeps == [0.6, 1.2]  # backoff exponencial (jitter no teto)


def test_network_error_to_provider_is_retried():
    import httpx

    runner = FlakyRunner(httpx.ConnectError("caiu"))
    service, _ = make_retrying_service(runner)
    assert service.ask(body(), "1.1.1.1").text == "voltou"


def test_gives_up_after_max_attempts_with_busy():
    runner = FlakyRunner(*(ProviderError(429) for _ in range(5)))
    service, sleeps = make_retrying_service(runner)
    with pytest.raises(ChatError) as error:
        service.ask(body(), "1.1.1.1")
    assert error.value.code is ErrorCode.BUSY and len(runner.timeouts) == 3 and len(sleeps) == 2


def test_permanent_errors_are_not_retried():
    runner = FlakyRunner(ProviderError(400))
    service, sleeps = make_retrying_service(runner)
    with pytest.raises(ProviderError):
        service.ask(body(), "1.1.1.1")
    assert len(runner.timeouts) == 1 and sleeps == []


def test_timeouts_are_not_retried():
    runner = FlakyRunner(TimeoutError())
    service, _ = make_retrying_service(runner)
    with pytest.raises(ChatError) as error:
        service.ask(body(), "1.1.1.1")
    assert error.value.code is ErrorCode.TIMEOUT and len(runner.timeouts) == 1


def test_retry_respects_total_time_budget():
    now = [0.0]
    runner = FlakyRunner(*(ProviderError(503) for _ in range(5)))
    policy, _ = no_wait_policy(
        total_budget_s=10, min_attempt_s=4, clock=lambda: now[0], sleep=lambda s: now.__setitem__(0, now[0] + s)
    )

    def slow_run(request, timeout_s=None):
        now[0] += 5  # cada tentativa gasta 5 s
        return FlakyRunner.run(runner, request, timeout_s)

    runner.run = slow_run
    signer = HistorySigner(SECRET)
    service = ChatService(
        validator=ChatRequestValidator(signer),
        limiter=RateLimiter(per_ip=5, window_s=60, daily=100),
        runner=runner,
        signer=signer,
        retry=policy,
    )
    with pytest.raises(ChatError) as error:
        service.ask(body(), "1.1.1.1")
    # 1ª tentativa recebe os 10 s; depois de 5 s + 0,6 s de espera sobram 4,4 s → 2ª tentativa; aí acaba
    assert error.value.code is ErrorCode.BUSY and runner.timeouts == [10, pytest.approx(4.4)]


def test_jitter_is_random_and_capped():
    from _career_agent.bll import RetryPolicy

    policy = RetryPolicy(base_delay_s=1, max_delay_s=3, rand=lambda: 0.5)
    assert [policy.delay(n) for n in (1, 2, 3, 4)] == [0.5, 1.0, 1.5, 1.5]
    real = RetryPolicy(base_delay_s=1, max_delay_s=3)
    assert all(0 <= real.delay(3) <= 3 for _ in range(50))


def test_real_runner_uses_shorter_attempt_timeout(agent):
    from _career_agent.bll import AdkAgentRunner

    class SlowRunner(AdkAgentRunner):
        async def run_async(self, request):
            import asyncio

            await asyncio.sleep(5)

    start = time.monotonic()
    with pytest.raises(TimeoutError):
        SlowRunner(agent, timeout_s=25).run(ChatRequestValidator(HistorySigner(SECRET)).parse(body()), timeout_s=0.1)
    assert time.monotonic() - start < 3


def test_container_enables_retries():
    from _career_agent.config import Settings

    settings = Settings.from_env({"CHAT_MAX_ATTEMPTS": "2"})
    assert settings.max_attempts == 2 and Settings.from_env({}).max_attempts == 3
