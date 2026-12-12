"""Agente ADK que conversa sobre a carreira do Tiago.

Camadas:
    models/  classes de domínio imutáveis (Turn, ChatRequest, ChatReply, ChatError)
    dal/     acesso a dados: perfil em Markdown e contadores do rate limit
    bll/     regras: validação, assinatura do histórico, origem, rate limit, guardrail,
             instrução, fábrica do agente ADK, runner e o caso de uso ChatService
    container.py  monta tudo a partir da config (injeção de dependências)
    agent.py      expõe `root_agent` para as ferramentas do ADK
A camada de apresentação HTTP fica em api/chat.py.
"""

from . import agent  # noqa: F401
