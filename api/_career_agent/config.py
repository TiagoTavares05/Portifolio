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
    model: str = "gemini-3.8-flash"
    temperature: float = 0.3
    max_output_tokens: int = 1024
    timeout_s: float = 25.0
    history_secret: str = ""
    allowed_origins: frozenset[str] = field(default_factory=frozenset)
    rate_limit_per_ip: int = 15
    rate_limit_window_s: int = 600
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
        vertex = env.get("GOOGLE_GENAI_USE_VERTEXAI", "").lower() in ("1", "true", "yes")
        return cls(
            model=env.get("GEMINI_MODEL") or cls.model,
            history_secret=env.get("CHAT_HISTORY_SECRET", ""),
            allowed_origins=origins,
            rate_limit_per_ip=_int(env, "CHAT_RATE_LIMIT_PER_IP", cls.rate_limit_per_ip),
            rate_limit_window_s=_int(env, "CHAT_RATE_LIMIT_WINDOW_S", cls.rate_limit_window_s),
            daily_limit=_int(env, "CHAT_DAILY_LIMIT", cls.daily_limit),
            redis_url=env.get("UPSTASH_REDIS_REST_URL") or env.get("KV_REST_API_URL"),
            redis_token=env.get("UPSTASH_REDIS_REST_TOKEN") or env.get("KV_REST_API_TOKEN"),
            has_credentials=bool(env.get("GOOGLE_API_KEY")) or vertex,
        )
