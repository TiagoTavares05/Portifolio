"""Vercel Function — camada de apresentação HTTP do agente.

POST /api/chat
    corpo:    {"message": "...", "history": [{"role": "user"|"model", "text": "...", "sig": "..."}]}
    resposta: {"reply": "...", "sig": "..."}  ou  {"error": "<código>"}
"""

from __future__ import annotations

import json
import logging
import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from _career_agent.bll import ChatRequestValidator, OriginPolicy  # noqa: E402
from _career_agent.models import ChatError, ErrorCode  # noqa: E402

log = logging.getLogger("career_agent")


class ChatHandler(BaseHTTPRequestHandler):
    SECURITY_HEADERS = {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
    }

    # Pontos de injeção (sobrescritos nos testes).
    @staticmethod
    def chat_service():
        from _career_agent.container import default_chat_service  # import pesado só quando necessário

        return default_chat_service()

    @staticmethod
    def origin_policy() -> OriginPolicy:
        from _career_agent.container import origin_policy

        return origin_policy()

    def do_GET(self):
        self._send_error(ChatError(ErrorCode.METHOD_NOT_ALLOWED), {"Allow": "POST"})

    def do_OPTIONS(self):
        # Sem cabeçalhos CORS de propósito: outros sites não conseguem chamar a API pelo navegador.
        self._send_error(ChatError(ErrorCode.METHOD_NOT_ALLOWED), {"Allow": "POST"})

    def do_POST(self):
        try:
            self._check_transport()
            reply = self.chat_service().ask(self._read_body(), OriginPolicy.client_ip(self.headers))
            self._send_json(200, reply.to_dict())
        except ChatError as error:
            self._send_error(error)
        except Exception as exc:  # nunca vaza detalhes internos para o visitante
            log.exception("chat falhou: %s", type(exc).__name__)
            self._send_error(ChatError(ErrorCode.INTERNAL))

    def _check_transport(self) -> None:
        if not self.origin_policy().is_allowed(self.headers.get("Origin"), self.headers.get("Host")):
            raise ChatError(ErrorCode.FORBIDDEN_ORIGIN)
        if not (self.headers.get("Content-Type") or "").lower().startswith("application/json"):
            raise ChatError(ErrorCode.UNSUPPORTED_MEDIA_TYPE)

    def _read_body(self) -> bytes:
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0:
            raise ChatError(ErrorCode.EMPTY_MESSAGE)
        if length > ChatRequestValidator.MAX_BODY_BYTES:
            raise ChatError(ErrorCode.TOO_LARGE)
        return self.rfile.read(length)

    def _send_error(self, error: ChatError, extra_headers: dict | None = None) -> None:
        self._send_json(error.status, {"error": error.code.value}, extra_headers)

    def _send_json(self, status: int, payload: dict, extra_headers: dict | None = None) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        for name, value in {**self.SECURITY_HEADERS, **(extra_headers or {})}.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):  # noqa: A002
        # Não registra corpo nem query string (privacidade dos visitantes).
        return


# A Vercel só reconhece a função se existir uma *classe* chamada `handler` no arquivo
# (um alias `handler = ChatHandler` não é detectado e o deploy falha).
class handler(ChatHandler):  # noqa: N801
    """Ponto de entrada da Vercel Function."""
