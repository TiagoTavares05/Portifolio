"""O servidor local não pode expor arquivos privados (.env, código, venv)."""

import importlib.util
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("dev_server", ROOT / "scripts" / "dev_server.py")
dev_server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dev_server)
is_public = dev_server.DevHandler.is_public


@pytest.mark.parametrize("path", ["/", "/index.html", "/css/styles.css", "/js/app.bundle.js", "/img/tiago.jpeg",
                                  "/data/i18n/pt.json", "/cv/Tiago_Tavares_CV_PT.pdf", "/index.html?x=1"])
def test_site_files_are_served(path):
    assert is_public(path)


@pytest.mark.parametrize("path", ["/.env", "/%2Eenv", "/.git/config", "/.venv/pyvenv.cfg", "/api/chat.py",
                                  "/api/_career_agent/data/perfil.md", "/scripts/dev_server.py", "/requirements.txt",
                                  "/css/../.env", "/css/%2E%2E/.env", "/img/.hidden", "/package.json", "/css"])
def test_private_files_are_blocked(path):
    assert not is_public(path)
