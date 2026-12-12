import pytest

from _career_agent.config import Settings
from _career_agent.dal import MarkdownProfileRepository, MemoryCounterStore, UpstashCounterStore


def test_markdown_repository_strips_comments_and_caches(tmp_path):
    path = tmp_path / "perfil.md"
    path.write_text("# Nome\n<!-- nota privada -->\n\n\n\nTexto", encoding="utf-8")
    repo = MarkdownProfileRepository(path)
    assert repo.get_profile() == "# Nome\n\nTexto"
    path.write_text("mudou", encoding="utf-8")
    assert repo.get_profile() == "# Nome\n\nTexto"  # cache


def test_real_profile_is_public_safe():
    profile = MarkdownProfileRepository(Settings().profile_path).get_profile()
    assert "Gentrop" in profile and "Professional Cloud Architect" in profile
    assert "<!--" not in profile
    for private in ("99165", "@gmail", "Tel:"):
        assert private not in profile


def test_memory_counter_resets_after_window():
    now = [0.0]
    store = MemoryCounterStore(clock=lambda: now[0])
    assert [store.incr("k", 10), store.incr("k", 10)] == [1, 2]
    now[0] = 10.5
    assert store.incr("k", 10) == 1


def test_memory_counter_keys_are_independent():
    store = MemoryCounterStore()
    store.incr("a", 60)
    assert store.incr("b", 60) == 1


class FakeHttp:
    def __init__(self, result=None, error=None):
        self.calls, self._result, self._error = [], result, error

    def post(self, path, json):
        self.calls.append((path, json))
        if self._error:
            raise self._error
        return self

    def raise_for_status(self):
        return None

    def json(self):
        return [{"result": self._result}, {"result": 1}]


def test_upstash_store_uses_pipeline_incr_and_expire():
    http = FakeHttp(result=3)
    assert UpstashCounterStore("https://x", "t", client=http).incr("chave", 60) == 3
    assert http.calls == [("/pipeline", [["INCR", "chave"], ["EXPIRE", "chave", "60", "NX"]])]


def test_upstash_store_propagates_errors():
    with pytest.raises(ConnectionError):
        UpstashCounterStore("https://x", "t", client=FakeHttp(error=ConnectionError())).incr("k", 1)
