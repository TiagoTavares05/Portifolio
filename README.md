# Portfólio — Tiago Tavares

Site pessoal de **Tiago Tavares**, AI Engineer certificado em Google Cloud. A página apresenta a carreira,
as certificações e os projetos. Também tem um **assistente de IA feito com Google ADK**, que responde
perguntas sobre a carreira do Tiago em português ou inglês. O visual é temático e mistura rock e metal,
São Paulo FC, Pokémon e Zelda (Ocarina of Time e Majora's Mask), em um layout escuro e limpo.

- **Front-end:** Vite + TypeScript estrito, sem framework, com HTML semântico e CSS próprio.
- **Back-end:** uma Vercel Function em Python (`api/chat.py`) com um agente Google ADK e Gemini.
- **Hospedagem:** Vercel, com cabeçalhos de segurança rígidos (CSP com Trusted Types, HSTS, COOP/CORP).

---

## Sumário

1. [Como rodar](#como-rodar)
2. [Arquitetura do front-end](#arquitetura-do-front-end)
3. [Agente de IA (Google ADK)](#agente-de-ia-google-adk)
4. [Segurança](#segurança)
5. [Qualidade e testes](#qualidade-e-testes)
6. [Deploy na Vercel](#deploy-na-vercel)
7. [Temas e easter eggs](#temas-e-easter-eggs)
8. [Estrutura de pastas](#estrutura-de-pastas)
9. [Créditos de imagens](#créditos-de-imagens)

---

## Como rodar

Requisitos: **Node.js 20.19+** (testado no 24) e **Python 3.12+** (3.13 recomendado), só para o agente.

```bash
npm ci              # instala as dependências exatas do package-lock.json
npm run dev         # site com recarga automática em http://localhost:5173
npm run check       # typecheck + lint + testes do front
npm run build       # gera dist/ (tsc --noEmit && vite build)
npm run preview     # serve dist/ em http://localhost:4173 com os mesmos cabeçalhos da Vercel
```

### Chat do agente em ambiente local

O site chama `POST /api/chat`. Nos modos `dev` e `preview`, o Vite encaminha `/api` para o servidor
Python na porta 3000.

```powershell
py -3.13 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env          # edite .env e cole sua GOOGLE_API_KEY (nunca versionado)
npm run build                   # o dev_server também serve dist/
python scripts\dev_server.py    # agente em http://127.0.0.1:3000
```

> Use `gemini-3.5-flash-lite`, o padrão. Ele responde em 1 a 2 s. Uma linha antiga
> `GEMINI_MODEL=gemini-3.8-flash` no `.env` troca o padrão por um modelo que vive sobrecarregado e
> pode levar mais de 25 s para responder.

---

## Arquitetura do front-end

O código fica em `src/` e é dividido em camadas, de modo que cada uma só depende da camada abaixo dela.

```
src/
├─ main.ts            Composition root: cria os serviços e monta os componentes
├─ models/            Objetos de valor imutáveis (Language, ContactMessage)
├─ dal/               Acesso a dados: JSON de i18n/config e localStorage (só o idioma)
├─ bll/               Regras de negócio puras, sem DOM, 100% testáveis
│   ├─ I18nService        tradução + troca de idioma com listeners
│   ├─ ChatService        conversa com /api/chat (timeout, retry, códigos de erro, idioma)
│   ├─ ContactService     valida e monta o link do WhatsApp
│   ├─ OcarinaSongbook    canções da ocarina + reconhecedor de sequência
│   ├─ MoonClock          relógio de 72 h do "modo lua"
│   └─ GuitarTuning       frequências para o power chord (Web Audio)
├─ ui/                Componentes de interface (classe base Component)
│   ├─ DomTranslator      aplica traduções só em atributos permitidos
│   ├─ richText           renderiza <strong>/<em>/<code>/<br> sem innerHTML
│   ├─ audio/SoundEngine  síntese com Web Audio (pluck Karplus-Strong, ocarina)
│   └─ components/        ChatWidget, CertificateViewer, OcarinaPanel, MoonMode...
├─ data/              i18n/pt.json, i18n/en.json, site.json
└─ styles/            styles.css (base) + clean.css (tema atual)
```

**Decisões principais**

- **TypeScript estrito**, com `strict`, `noUncheckedIndexedAccess` e `verbatimModuleSyntax`. Erros de
  tipo quebram o build.
- **Sem framework.** O site é praticamente estático, e componentes pequenos com a classe `Component`
  bastam. Isso deixa o bundle em cerca de 55 kB (19 kB gzip).
- **Injeção de dependências no `main.ts`.** Cada serviço recebe o que usa, como `fetchImpl`, `sleep` e
  `storage`. Por isso os testes trocam rede e relógio por versões falsas.
- **Internacionalização** com dicionários JSON. Um teste garante que PT e EN têm exatamente as mesmas
  chaves.
- **Fontes self-hosted** com `@fontsource`. O site não faz nenhuma requisição a terceiros, o que
  permite uma CSP com `'self'` em tudo.
- **Acessibilidade:** link "pular para o conteúdo", `aria-*` nos componentes interativos, foco visível,
  navegação por teclado (a ocarina aceita setas e a tecla A) e `prefers-reduced-motion`.
- **Responsivo:** breakpoints em 600, 960 e 1180 px. Os testes de navegador conferem que não há
  rolagem horizontal no celular.

---

## Agente de IA (Google ADK)

O agente fica em `api/_career_agent/`, com arquitetura em camadas. O documento completo está em
[`docs/agente-adk.md`](docs/agente-adk.md).

```
api/chat.py                 HTTP: origem, content-type, códigos de status
└─ bll/chat_service.py      caso de uso: valida → limita → agente → assina a resposta
   ├─ request_validator     tamanho, histórico, idioma (pt/en)
   ├─ history_signer        HMAC das respostas do modelo (histórico não pode ser forjado)
   ├─ origin_policy         só aceita o próprio domínio
   ├─ rate_limiter          por visitante e global (memória ou Upstash Redis)
   ├─ prompt_guard          bloqueia jailbreak e uso como "LLM grátis" antes do modelo
   ├─ output_guard          descarta código, textos longos e vazamento da instrução
   ├─ retry_policy          backoff exponencial com jitter para 429/5xx
   └─ agent_factory         LlmAgent sem ferramentas, Gemini 3.5 Flash-Lite com Flash de reserva
```

- **Persona:** o agente fala principalmente da parte de programação e IA do Tiago e destaca as
  certificações Google Cloud.
- **Idioma:** o site manda `lang: "pt" | "en"` conforme o idioma escolhido, e o agente responde nele.
- **Conhecimento:** o agente só sabe o que está em `api/_career_agent/data/perfil.md`, um texto
  público e revisado. Um teste garante que esse arquivo não tem telefone nem e-mail.
- **No navegador:** o `ChatService` tem timeout de 35 s, repete uma vez em falha de rede, recomeça a
  conversa se o histórico for rejeitado e mostra uma mensagem amigável para qualquer erro.

---

## Segurança

| Risco | Proteção |
| --- | --- |
| Vazar a chave do Gemini | A chave só existe em variável de ambiente (Vercel ou `.env` local). O navegador fala apenas com `/api/chat`. O `.env` é ignorado pelo git e pelo deploy (`.gitignore`, `.vercelignore`) |
| XSS | Nenhum `innerHTML`, `outerHTML`, `insertAdjacentHTML` ou `eval`, e o ESLint barra esses usos. O texto rico passa por um tokenizer com allowlist, e as respostas do chat entram com `textContent` |
| Injeção de script | **CSP** `script-src 'self'` + `require-trusted-types-for 'script'; trusted-types 'none'`, sem estilos ou scripts inline |
| Clickjacking | `frame-ancestors 'none'` + `X-Frame-Options: DENY` |
| Downgrade / MITM | HSTS com `preload` + `upgrade-insecure-requests` |
| Isolamento | `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy: same-origin`, `Origin-Agent-Cluster` |
| Rastreamento | Sem cookies, sem analytics e sem fontes ou CDNs de terceiros. O `localStorage` guarda só o idioma |
| Permissões do navegador | `Permissions-Policy` desliga câmera, microfone, geolocalização, pagamento, USB etc. |
| Abuso do agente | Rate limit por visitante e global, `PromptGuard`, `OutputGuard`, histórico assinado com HMAC, `Origin` obrigatório |
| Links externos | `rel="noopener noreferrer"`. O visualizador de certificados só aceita URLs `https://www.credly.com/` e imagens locais |
| Dependências | `npm audit` e `pip-audit` sem vulnerabilidades conhecidas. O CI roda `npm audit --audit-level=high` |
| Metadados de fotos | A foto do show teve EXIF/GPS removidos antes de entrar no site |

**Sessão / login:** o site não tem login, então não há sessão nem senha para roubar. Se um dia existir
uma área administrativa, o caminho recomendado é **passkeys (WebAuthn)**, que prendem a sessão a uma
chave de hardware, como Windows Hello, Touch ID ou YubiKey.

**Segredos a cadastrar na Vercel:** `GOOGLE_API_KEY` e `CHAT_HISTORY_SECRET`. Se algum deles for
colado em chat, e-mail ou print, gere um novo e troque na Vercel.

---

## Qualidade e testes

| Ferramenta | O que cobre |
| --- | --- |
| `tsc --noEmit` | Tipos estritos em `src/`, `tests/` e `vite.config.ts` |
| ESLint (flat config + typescript-eslint strict) | Boas práticas e as regras de segurança acima |
| Vitest + happy-dom (46 testes) | BLL (chat, i18n, contato, ocarina, relógio da lua), DAL, renderização segura de texto rico e paridade PT/EN |
| pytest (150+ testes) | Agente: validação, guardrails, rate limit, assinatura HMAC, retry, API HTTP e servidor local |
| Playwright (manual) | Capturas em desktop, tablet e celular, erros de console sob a CSP de produção e overflow horizontal |

O **CI** (`.github/workflows/tests.yml`) roda typecheck, lint, testes, build e `npm audit` no
front-end, e pytest no agente. Os testes do agente usam um modelo falso e não precisam da chave nem de
rede.

---

## Deploy na Vercel

`vercel.json` define:

- `framework: vite`, `installCommand: npm ci`, `buildCommand: npm run build`, `outputDirectory: dist`.
- Função Python `api/chat.py` (`maxDuration: 30`), com `requirements.txt` fixando as versões.
- Cabeçalhos de segurança em todas as rotas.
- Cache: `/assets/*` imutável por 1 ano (arquivos com hash), `/img/*` por 30 dias e `/api/*` com
  `no-store`.

Passos: cadastre `GOOGLE_API_KEY` e `CHAT_HISTORY_SECRET` em **Project → Settings → Environment
Variables**. Não defina `GEMINI_MODEL`, ou defina como `gemini-3.5-flash-lite`. Depois faça o merge na
`main`.

---

## Temas e easter eggs

| Seção | Tema |
| --- | --- |
| Início | Clean e minimalista: fundo sólido, círculo vermelho atrás da foto |
| Sobre | Estádio do Morumbi em ilustração própria e escudo tricolor estilizado |
| Certificações | Céu roxo do "Dia Final", com cidade e torre do relógio |
| Carreira | Foto do Tiago no show do Slipknot (Knotfest), com véu escuro |
| Stack | Laboratório com três pokébolas na mesa |
| Projetos | Campo de Hyrule à noite, Triforce e Master Sword no pedestal |
| Contato | Palco cartoon com Tiago e a namorada na frente de uma banda mascarada + backstage pass |

**Ocarina** (botão no canto inferior esquerdo, ou setas + tecla A):

| Canção | Notas | Efeito |
| --- | --- | --- |
| Canção do Tempo | ▶ A ▼ ▶ A ▼ | Lua e relógio de 72 h |
| Canção da Epona | ▲ ◀ ▶ ▲ ◀ ▶ | A torcida tricolor invade a página |
| Bolero do Fogo | ▼ A ▼ A ▶ ▼ ▶ ▼ | Luzes do palco + power chord (Web Audio) |
| Canção de Ninar da Zelda | ◀ ▲ ▶ ◀ ▲ ▶ | Leva até Hyrule e faz a Master Sword brilhar |

Todo o áudio é sintetizado na hora com Web Audio, sem arquivos de som, e só toca depois de um clique
do visitante.

---

## Estrutura de pastas

```
.
├─ index.html            Página única (SEO, Open Graph, JSON-LD)
├─ src/                  Front-end em TypeScript (ver arquitetura)
├─ public/               Arquivos servidos como estão: img/, cv/, robots.txt, sitemap.xml
├─ api/                  Vercel Function em Python + agente ADK
├─ tests/                Vitest (front) e tests/python (agente)
├─ scripts/dev_server.py Servidor local: dist/ + /api/chat
├─ docs/agente-adk.md    Documentação detalhada do agente
├─ vercel.json           Build, função, cabeçalhos e cache
├─ vite.config.ts        Build, proxy do /api e cabeçalhos de produção no preview
└─ eslint.config.js      Regras de qualidade e segurança
```

---

## Créditos de imagens

- **Máscara (render 3D):** Stardemy. **Lua (fan art):** Jonathan
  ([@lidrol14](https://www.instagram.com/lidrol14/)). Usadas com permissão dos autores, com crédito
  no site.
- Zelda, Majora's Mask, Pokémon e as demais referências a jogos são marcas da Nintendo / The Pokémon
  Company. As referências a Slipknot e ao São Paulo FC pertencem aos seus donos. Este é um site pessoal
  e não comercial, feito como homenagem.
- As demais ilustrações (estádio, Hyrule, laboratório, palco, cidade, espada e escudo estilizado) são
  originais deste projeto e foram feitas em SVG ou geradas a partir de SVG.
