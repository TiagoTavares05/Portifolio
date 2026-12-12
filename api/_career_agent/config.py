"""Configuração lida das variáveis de ambiente, num objeto imutável."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

PACKAGE_DIR = Path(__file__).resolve().parent


def _int(env: dict, name: str, default: int) -> int:
    try:
        return max(1, int(env.get(name, default)))
    except (TypeError, ValueError):
        return default


@dataclass(frozen=True)
class Settings:
    # Gemini Flash: tem camada gratuita no Google AI Studio. Claude continua suportado
    # (CHAT_MODEL=claude-haiku-5-5 + ANTHROPIC_API_KEY).
    # 3.5 Flash-Lite respondeu em 1-2 s nos testes; o 3.8 Flash vivia sobrecarregado ("high demand").
    model: str = "gemini-3.5-flash-lite"
    # Modelos tentados, em ordem, quando o principal falha por sobrecarga/limite (429, 5xx).
    fallback_models: tuple[str, ...] = ("gemini-3.5-flash",)
    effort: str = "low"  # só Claude: pouco raciocínio, respostas curtas e rápidas
    temperature: float = 0.3  # só Gemini (o Haiku 5.5 rejeita sampling fora do padrão)
    max_output_tokens: int = 1024
    timeout_s: float = 25.0  # orçamento total por pergunta, somando as novas tentativas (Vercel: 30 s)
    max_attempts: int = 3  # tentativas no mesmo modelo para 429/5xx (backoff exponencial + jitter)
    history_secret: str = ""
    allowed_origins: frozenset[str] = field(default_factory=frozenset)
    rate_limit_per_ip: int = 10
    rate_limit_window_s: int = 600
    per_ip_daily_limit: int = 40
    daily_limit: int = 300
    redis_url: str | None = None
    redis_token: str | None = None
    has_credentials: bool = False
    profile_path: Path = PACKAGE_DIR / "data" / "perfil.md"

    @classmethod
    def from_env(cls, env: dict | None = None) -> "Settings":
        env = dict(os.environ if env is None else env)
        origins = frozenset(
            o.strip().rstrip("/").lower() for o in env.get("ALLOWED_ORIGINS", "").split(",") if o.strip()
        )
        model = env.get("CHAT_MODEL") or env.get("GEMINI_MODEL") or cls.model
        return cls(
            model=model,
            effort=env.get("CHAT_EFFORT") or cls.effort,
            fallback_models=cls._fallbacks(model, env),
            history_secret=env.get("CHAT_HISTORY_SECRET", ""),
            allowed_origins=origins,
            rate_limit_per_ip=_int(env, "CHAT_RATE_LIMIT_PER_IP", cls.rate_limit_per_ip),
            rate_limit_window_s=_int(env, "CHAT_RATE_LIMIT_WINDOW_S", cls.rate_limit_window_s),
            per_ip_daily_limit=_int(env, "CHAT_PER_IP_DAILY_LIMIT", cls.per_ip_daily_limit),
            daily_limit=_int(env, "CHAT_DAILY_LIMIT", cls.daily_limit),
            max_attempts=max(1, _int(env, "CHAT_MAX_ATTEMPTS", cls.max_attempts)),
            redis_url=env.get("UPSTASH_REDIS_REST_URL") or env.get("KV_REST_API_URL"),
            redis_token=env.get("UPSTASH_REDIS_REST_TOKEN") or env.get("KV_REST_API_TOKEN"),
            has_credentials=cls.credentials_present(model, env),
        )

    @classmethod
    def _fallbacks(cls, model: str, env: dict) -> tuple[str, ...]:
        if "CHAT_FALLBACK_MODELS" in env:
            return tuple(m.strip() for m in env["CHAT_FALLBACK_MODELS"].split(",") if m.strip())
        return cls.fallback_models if model.startswith("gemini-") else ()

    @property
    def is_claude(self) -> bool:
        return self.model.startswith("claude-")

    @staticmethod
    def credentials_present(model: str, env: dict) -> bool:
        if model.startswith("claude-"):
            return bool(env.get("ANTHROPIC_API_KEY") or env.get("ANTHROPIC_AUTH_TOKEN"))
        vertex = env.get("GOOGLE_GENAI_USE_VERTEXAI", "").lower() in ("1", "true", "yes")
        return bool(env.get("GOOGLE_API_KEY")) or vertex
