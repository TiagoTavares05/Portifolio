"""Testes de ponta a ponta da camada HTTP (api/chat.py) com o ADK real e um modelo falso."""

import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import pytest

from _career_agent.bll import OriginPolicy
from _career_agent.container import build_chat_service


@pytest.fixture
def server(settings, agent):
    import chat

    service = build_chat_service(settings, agent)

    class TestHandler(chat.ChatHandler):
        chat_service = staticmethod(lambda: service)
        origin_policy = staticmethod(lambda: OriginPolicy())

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), TestHandler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{httpd.server_port}"
    httpd.shutdown()


def call(base, payload=None, *, origin=None, content_type="application/json", method="POST", raw=None):
    data = raw if raw is not None else (json.dumps(payload).encode() if payload is not None else None)
    headers = {"Content-Type": content_type, "Origin": origin or base}
    req = urllib.request.Request(base + "/api/chat", data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read()), resp.headers
    except urllib.error.HTTPError as err:
        return err.code, json.loads(err.read()), err.headers


def test_happy_path_and_security_headers(server):
    status, data, headers = call(server, {"message": "Oi"})
    assert status == 200 and data["reply"] == "eco: Oi" and len(data["sig"]) == 64
    assert headers["Cache-Control"] == "no-store"
    assert headers["X-Content-Type-Options"] == "nosniff"
    assert "Access-Control-Allow-Origin" not in headers


def test_signed_reply_is_accepted_back_as_history(server, fake_llm):
    _, first, _ = call(server, {"message": "Oi"})
    history = [{"role": "user", "text": "Oi"}, {"role": "model", "text": first["reply"], "sig": first["sig"]}]
    assert call(server, {"message": "E aí?", "history": history})[0] == 200
    roles = [c.role for c in fake_llm.requests[-1].contents]
    assert roles == ["user", "model", "user"]


@pytest.mark.parametrize(
    "kwargs, expected",
    [
        ({"origin": "https://evil.example"}, (403, "forbidden_origin")),
        ({"content_type": "text/plain"}, (415, "unsupported_media_type")),
        ({"raw": b""}, (400, "empty_message")),
        ({"raw": b"{"}, (400, "invalid_json")),
        ({"method": "GET"}, (405, "method_not_allowed")),
    ],
)
def test_rejections(server, kwargs, expected):
    status, data, _ = call(server, {"message": "Oi"}, **kwargs)
    assert (status, data["error"]) == expected


def test_internal_errors_do_not_leak_details(settings, agent):
    import chat

    class Boom:
        def ask(self, *_):
            raise RuntimeError("segredo interno")

    class TestHandler(chat.ChatHandler):
        chat_service = staticmethod(lambda: Boom())
        origin_policy = staticmethod(lambda: OriginPolicy())

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), TestHandler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        status, data, _ = call(f"http://127.0.0.1:{httpd.server_port}", {"message": "Oi"})
    finally:
        httpd.shutdown()
    assert (status, data) == (500, {"error": "internal"})


def test_vercel_entrypoint_is_a_class_named_handler():
    """A Vercel detecta a função procurando `class handler` no código-fonte."""
    import ast
    import inspect

    import chat

    tree = ast.parse(inspect.getsource(chat))
    assert any(isinstance(node, ast.ClassDef) and node.name == "handler" for node in tree.body)
    assert issubclass(chat.handler, chat.ChatHandler)
