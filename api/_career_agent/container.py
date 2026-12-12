"""Composition root: monta DAL → BLL a partir das Settings. Único lugar que conhece as implementações."""

from __future__ import annotations

from functools import lru_cache

from google.adk.agents import LlmAgent

from .bll import (
    AdkAgentRunner,
    CareerAgentFactory,
    ChatRequestValidator,
    ChatService,
    HistorySigner,
    InstructionBuilder,
    OriginPolicy,
    PromptGuard,
    RateLimiter,
    RetryPolicy,
)
from .config import Settings
from .dal import MarkdownProfileRepository, UpstashCounterStore


def build_agent(settings: Settings) -> LlmAgent:
    instructions = InstructionBuilder(MarkdownProfileRepository(settings.profile_path))
    return CareerAgentFactory(settings, instructions, PromptGuard()).create()


def build_chat_service(settings: Settings, agent: LlmAgent | None = None) -> ChatService:
    signer = HistorySigner(settings.history_secret)
    store = (
        UpstashCounterStore(settings.redis_url, settings.redis_token)
        if settings.redis_url and settings.redis_token
        else None
    )
    limiter = RateLimiter(
        per_ip=settings.rate_limit_per_ip,
        window_s=settings.rate_limit_window_s,
        daily=settings.daily_limit,
        per_ip_daily=settings.per_ip_daily_limit,
        store=store,
        anonymize=signer.anonymize,
    )
    return ChatService(
        validator=ChatRequestValidator(signer),
        limiter=limiter,
        runner=AdkAgentRunner(agent or build_agent(settings), timeout_s=settings.timeout_s),
        signer=signer,
        available=settings.has_credentials,
        retry=RetryPolicy(max_attempts=settings.max_attempts, total_budget_s=settings.timeout_s),
    )


@lru_cache(maxsize=1)
def default_settings() -> Settings:
    return Settings.from_env()


@lru_cache(maxsize=1)
def default_chat_service() -> ChatService:
    from .agent import root_agent  # reaproveita o mesmo agente exposto ao `adk web`

    return build_chat_service(default_settings(), root_agent)


def origin_policy() -> OriginPolicy:
    return OriginPolicy(default_settings().allowed_origins)
