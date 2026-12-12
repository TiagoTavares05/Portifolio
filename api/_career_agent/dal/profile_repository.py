from __future__ import annotations

import re
from abc import ABC, abstractmethod
from pathlib import Path


class ProfileRepository(ABC):
    """Fonte do texto público que o agente pode usar sobre o Tiago."""

    @abstractmethod
    def get_profile(self) -> str: ...


class MarkdownProfileRepository(ProfileRepository):
    """Lê o perfil de um .md, sem comentários HTML (notas só para o autor). Cacheia em memória."""

    _HTML_COMMENT = re.compile(r"<!--.*?-->", re.DOTALL)

    def __init__(self, path: Path):
        self._path = Path(path)
        self._cache: str | None = None

    def get_profile(self) -> str:
        if self._cache is None:
            text = self._HTML_COMMENT.sub("", self._path.read_text(encoding="utf-8"))
            self._cache = re.sub(r"\n{3,}", "\n\n", text).strip()
        return self._cache
