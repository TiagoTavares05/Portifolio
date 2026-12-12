"""Servidor local para testar o site + o agente antes do deploy.

    npm run build && python scripts/dev_server.py   → http://localhost:3000 (site já compilado + chat)
    npm run dev  (em outro terminal)                → http://localhost:5173 com recarga automática;
                                                      o Vite encaminha /api para esta porta 3000.

Serve o site compilado (dist/) e encaminha POST /api/chat para o mesmo handler usado na Vercel.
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

    # Só o que a Vercel publica de verdade (o conteúdo de dist/). Nada de .env, .git, .venv, api/ ou scripts/.
    PUBLIC_DIRS = ("assets", "img", "cv")
    PUBLIC_FILES = ("", "index.html", "robots.txt", "sitemap.xml")

    log_message = SimpleHTTPRequestHandler.log_message

    @classmethod
    def is_public(cls, url_path: str) -> bool:
        from urllib.parse import unquote, urlsplit

        path = unquote(urlsplit(url_path).path).lstrip("/")
        parts = [part for part in path.replace("\\", "/").split("/") if part]
        if any(part.startswith(".") for part in parts):
            return False
        if path in cls.PUBLIC_FILES:
            return True
        return len(parts) >= 2 and parts[0] in cls.PUBLIC_DIRS

    def do_GET(self):
        if not self.is_public(self.path):
            self.send_error(404)
            return
        SimpleHTTPRequestHandler.do_GET(self)

    def do_HEAD(self):
        if not self.is_public(self.path):
            self.send_error(404)
            return
        SimpleHTTPRequestHandler.do_HEAD(self)

    def do_POST(self):
        if self.path.split("?")[0].rstrip("/") == "/api/chat":
            ChatHandler.do_POST(self)
        else:
            self.send_error(404)


def main() -> None:
    port = int(os.environ.get("PORT", "3000"))
    sys.path.insert(0, str(ROOT / "api"))
    from _career_agent.config import Settings

    if not Settings.from_env().has_credentials:
        print("Aviso: chave do modelo não definida no .env (GOOGLE_API_KEY); o chat vai responder 'unavailable'.")
    dist = ROOT / "dist"
    if not (dist / "index.html").exists():
        print("Aviso: dist/ não existe. Rode `npm run build` antes (ou use `npm run dev` para o front).")
    server = ThreadingHTTPServer(("127.0.0.1", port), partial(DevHandler, directory=str(dist)))
    print(f"Site + agente em http://localhost:{port}  (Ctrl+C para parar)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
