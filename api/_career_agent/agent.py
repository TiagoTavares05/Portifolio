"""Ponto de entrada do ADK: `adk web api/_career_agent` e `adk run api/_career_agent` procuram `root_agent`."""

from .config import Settings
from .container import build_agent

root_agent = build_agent(Settings.from_env())
