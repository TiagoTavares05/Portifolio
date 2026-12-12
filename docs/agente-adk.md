# Assistente de IA do portfólio (Google ADK)

Um agente em Python com Google ADK responde perguntas sobre a carreira do Tiago num chat
flutuante do site. Ele roda como Vercel Function em `/api/chat`.

## Arquitetura

```
index.html + js/ui/components/ChatWidget.js   (UI: janela de chat, só textContent)
        │  fetch POST /api/chat
        ▼
api/chat.py  ChatHandler                       (apresentação HTTP: origem, content-type, status)
        ▼
api/_career_agent/
  bll/chat_service.py  ChatService              (caso de uso: valida → limita → agente → assina)
  bll/request_validator.py  ChatRequestValidator
  bll/history_signer.py     HistorySigner       (HMAC das respostas do modelo)
  bll/origin_policy.py      OriginPolicy
  bll/rate_limiter.py       RateLimiter
  bll/prompt_guard.py       PromptGuard         (before_model_callback do ADK)
  bll/instruction_builder.py InstructionBuilder (regras + perfil)
  bll/agent_factory.py      CareerAgentFactory  (cria o LlmAgent)
  bll/agent_runner.py       AgentRunner / AdkAgentRunner (Runner do ADK, sem estado)
  dal/profile_repository.py MarkdownProfileRepository (lê data/perfil.md)
  dal/counter_store.py      MemoryCounterStore / UpstashCounterStore
  models/                   Turn, ChatRequest, ChatReply, ChatError, ErrorCode
  config.py                 Settings (variáveis de ambiente)
  container.py              composition root (injeção de dependências)
  agent.py                  root_agent para `adk web` / `adk run`
```

Por que essas camadas:
- **models** são dataclasses imutáveis, sem I/O: fáceis de testar e de passar entre camadas.
- **DAL** existe porque há duas fontes de dados de verdade: o arquivo do perfil e os contadores
  do rate limit (memória ou Redis). Cada uma tem uma interface (`ProfileRepository`, `CounterStore`)
  e implementações trocáveis.
- **BLL** concentra as regras e depende só das interfaces da DAL e da porta `AgentRunner`. Assim os
  testes trocam o Gemini por um modelo falso e o Redis por memória.
- **container.py** é o único lugar que escolhe implementações concretas.
- O ADK pede `root_agent` em `agent.py`; esse arquivo só chama o container.

## Segurança

| Risco | Proteção |
| --- | --- |
| Vazar a chave do Gemini | Chave só em variável de ambiente da Vercel; o navegador só fala com `/api/chat` |
| Prompt injection | Instrução com regras fixas, mensagens tratadas como dados, `PromptGuard` antes do modelo, sem ferramentas |
| Falas do assistente forjadas no histórico | Cada resposta sai assinada (HMAC); falas sem assinatura válida são descartadas |
| Abuso e custo | Limite por IP (15 a cada 10 min) e teto diário global (300), configuráveis; Redis opcional |
| Uso por outros sites | Só aceita `Origin` do próprio domínio; sem CORS; exige `application/json` |
| XSS | O front insere respostas com `textContent` |
| Dados pessoais | O perfil é público e revisado; o agente não passa telefone/e-mail; IP guardado só como hash; nada de conteúdo em log |
| Erros | Respostas com códigos genéricos, sem stack trace |

Recomendado também: definir um limite de gasto/quota no projeto do Google AI Studio.

## Rodar localmente (Windows / PowerShell)

```powershell
py -3.13 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env      # depois edite .env e cole sua GOOGLE_API_KEY
python -m pytest            # testes (não usam a chave)
python scripts\dev_server.py   # site + chat em http://localhost:3000
adk web api\_career_agent   # interface de debug do ADK em http://localhost:8000
```

## Publicar na Vercel

1. Em **Project → Settings → Environment Variables**, cadastre `GOOGLE_API_KEY` e
   `CHAT_HISTORY_SECRET` (gere com `python -c "import secrets; print(secrets.token_urlsafe(48))"`).
2. Opcional: adicione o Upstash Redis pela Vercel Marketplace para o rate limit valer entre instâncias.
3. Faça o deploy. A Vercel instala `requirements.txt` e publica `api/chat.py` como função.

## Editar o que o agente sabe

Edite `api/_career_agent/data/perfil.md`. Tudo ali pode ser dito publicamente. Rode
`python -m pytest` antes de subir: um teste confere que não há telefone/e-mail no perfil.
