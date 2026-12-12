"""Servidor local para testar o site + o agente antes do deploy.

    python scripts/dev_server.py            → http://localhost:3000

Serve os arquivos estáticos e encaminha POST /api/chat para o mesmo handler usado na Vercel.
Lê as variáveis do arquivo .env na raiz (copie de .env.example).
"""

from __future__ import annotations

import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "api"))

try:
    from dotenv import load_dotenv  # vem junto com o google-adk

    load_dotenv(ROOT / ".env")
except ImportError:
    pass

from chat import ChatHandler  # noqa: E402


class DevHandler(ChatHandler, SimpleHTTPRequestHandler):
    """GET serve os arquivos do site; POST /api/chat vai para o mesmo handler da Vercel."""

    do_GET = SimpleHTTPRequestHandler.do_GET
    do_HEAD = SimpleHTTPRequestHandler.do_HEAD
    log_message = SimpleHTTPRequestHandler.log_message

    def do_POST(self):
        if self.path.split("?")[0].rstrip("/") == "/api/chat":
            ChatHandler.do_POST(self)
        else:
            self.send_error(404)


def main() -> None:
    port = int(os.environ.get("PORT", "3000"))
    if not os.environ.get("GOOGLE_API_KEY"):
        print("Aviso: GOOGLE_API_KEY não definida no .env; o chat vai responder 'unavailable'.")
    server = ThreadingHTTPServer(("127.0.0.1", port), partial(DevHandler, directory=str(ROOT)))
    print(f"Site + agente em http://localhost:{port}  (Ctrl+C para parar)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
