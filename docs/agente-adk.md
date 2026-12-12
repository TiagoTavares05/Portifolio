# Assistente de IA do portfólio (Google ADK)

Um agente em Python com Google ADK, usando **Gemini 3.5 Flash-Lite** (camada gratuita do Google AI Studio), com o 3.5 Flash
como reserva via `FallbackModel` do ADK, responde perguntas sobre a carreira do Tiago num chat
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
  bll/prompt_guard.py       PromptGuard         (before_model_callback: bloqueia jailbreak e uso genérico)
  bll/output_guard.py       OutputGuard         (after_model_callback: troca código, textos longos e vazamentos pela recusa)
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
- Trocar de modelo é configuração: `CHAT_MODEL=claude-haiku-5-5` + `ANTHROPIC_API_KEY` usa a
  integração nativa do ADK com a API da Anthropic (`AnthropicLlm`).

## Foco e idioma

O agente destaca o lado técnico da carreira (programação, IA, Google ADK, projetos no GCP) e as
certificações Google Cloud. O site envia o idioma atual (`lang`: `pt` ou `en`) e o agente responde
nele; no modo inglês ele traduz os fatos do perfil (que está em português), e as recusas também saem em inglês.

## Segurança

| Risco | Proteção |
| --- | --- |
| Vazar a chave do modelo | Chave só em variável de ambiente da Vercel; o navegador só fala com `/api/chat` |
| Prompt injection | Instrução com regras fixas, mensagens tratadas como dados, `PromptGuard` antes do modelo, sem ferramentas |
| Usar o chat como LLM grátis | Instrução proíbe tarefas gerais; `PromptGuard` barra pedidos de código, textos, traduções e troca de papel sem chamar o modelo; `OutputGuard` descarta respostas com código, longas (>1500 caracteres) ou que vazem a instrução; `effort=low` e `max_tokens=1024` |
| Falas do assistente forjadas no histórico | Cada resposta sai assinada (HMAC); falas sem assinatura válida são descartadas |
| Abuso e custo | 10 perguntas a cada 10 min e 40 por dia por visitante, teto global de 300/dia, histórico de no máximo 8 falas e 6000 caracteres; tudo configurável; Redis opcional |
| Uso por outros sites | Só aceita `Origin` do próprio domínio; sem CORS; exige `application/json` |
| XSS | O front insere respostas com `textContent` |
| Dados pessoais | O perfil é público e revisado; o agente não passa telefone/e-mail; IP guardado só como hash; nada de conteúdo em log |
| Erros | Respostas com códigos genéricos, sem stack trace |
| Instabilidade do Gemini | 429/5xx e falhas de rede até o provedor: até 3 tentativas com backoff exponencial + jitter, dentro de um orçamento de 25 s (`CHAT_MAX_ATTEMPTS`); em cada tentativa o `FallbackModel` ainda tenta o modelo reserva. Timeout não é repetido |
| Erros no navegador | Tempo limite de 35 s, uma nova tentativa em falha de rede, histórico rejeitado reinicia a conversa sozinho, e qualquer erro (até HTML de proxy) vira uma mensagem amigável traduzida |

Na camada gratuita do Gemini não há cobrança: se o limite gratuito acabar, o chat responde com erro
até o dia seguinte. Atenção: na camada gratuita o Google pode usar as conversas para melhorar os
produtos dele (por isso o chat avisa para não enviar dados pessoais). Se um dia usar uma chave paga
(Gemini ou Claude), defina um limite de gasto no console do provedor.

## Rodar localmente (Windows / PowerShell)

```powershell
py -3.13 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env      # depois edite .env e cole sua GOOGLE_API_KEY
python -m pytest            # testes (não usam a chave)
npm ci; npm run build        # compila o site (Vite + TypeScript) em dist/
python scripts\dev_server.py   # site compilado + chat em http://localhost:3000
# ou, com recarga automática: deixe o dev_server rodando e, em outro terminal, `npm run dev` (http://localhost:5173)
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
