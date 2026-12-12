import dataclasses

import pytest

from _career_agent.models import ChatError, ChatReply, ChatRequest, ErrorCode, Role, Turn


def test_models_are_immutable():
    turn = Turn(Role.USER, "oi")
    with pytest.raises(dataclasses.FrozenInstanceError):
        turn.text = "outro"


def test_chat_request_defaults_to_empty_history():
    assert ChatRequest("oi").history == ()


def test_chat_reply_serializes_for_the_frontend():
    assert ChatReply("texto", "abc").to_dict() == {"reply": "texto", "sig": "abc"}


@pytest.mark.parametrize("code", list(ErrorCode))
def test_every_error_code_has_an_http_status(code):
    assert 400 <= ChatError(code).status < 600


def test_error_codes_match_frontend_translations():
    import json
    from pathlib import Path

    root = Path(__file__).resolve().parents[2]
    for lang in ("pt", "en"):
        errors = json.loads((root / f"src/data/i18n/{lang}.json").read_text(encoding="utf-8"))["chat"]["errors"]
        visible = {"empty_message", "message_too_long", "rate_limited", "daily_limit", "timeout", "unavailable", "busy"}
        assert visible <= set(errors), f"faltam traduções em {lang}.json"
        assert "unknown" in errors
