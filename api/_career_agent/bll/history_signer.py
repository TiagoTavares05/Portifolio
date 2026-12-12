from __future__ import annotations

import hashlib
import hmac
import secrets


class HistorySigner:
    """Assina as respostas do modelo com HMAC-SHA256.

    O histórico fica no navegador; sem assinatura, qualquer um poderia forjar falas do
    "assistente" e usá-las para prompt injection. Falas do modelo sem assinatura válida são descartadas.
    """

    MIN_SECRET_LENGTH = 32

    def __init__(self, secret: str | bytes = ""):
        raw = secret.encode() if isinstance(secret, str) else secret
        # Sem segredo configurado, usa um aleatório por instância (funciona, mas não entre instâncias).
        self._key = raw if len(raw) >= self.MIN_SECRET_LENGTH else secrets.token_bytes(32)

    def sign(self, text: str) -> str:
        return hmac.new(self._key, b"model\n" + text.encode("utf-8"), hashlib.sha256).hexdigest()

    def verify(self, text: str, signature: object) -> bool:
        return isinstance(signature, str) and hmac.compare_digest(self.sign(text), signature)

    def anonymize(self, value: str) -> str:
        """Hash com a mesma chave, para não guardar IP em claro."""
        return hmac.new(self._key, value.encode(), hashlib.sha256).hexdigest()[:32]
