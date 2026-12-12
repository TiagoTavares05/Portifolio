/**
 * BLL — Conversa com o agente ADK em /api/chat.
 * Guarda o histórico (com a assinatura das respostas, exigida pelo servidor) e
 * traduz falhas em códigos que a UI converte em texto via i18n.
 */
export class ChatService {
    static MAX_MESSAGE_LENGTH = 600;
    static MAX_HISTORY = 8;
    static Errors = Object.freeze({
        EMPTY: "empty_message",
        TOO_LONG: "message_too_long",
        BUSY: "busy",
        NETWORK: "network",
        TIMEOUT: "timeout",
        RATE_LIMITED: "rate_limited",
        DAILY_LIMIT: "daily_limit",
        UNAVAILABLE: "unavailable",
        UNKNOWN: "unknown",
    });
    /** Tempo máximo de espera no navegador (o servidor desiste em ~25 s). */
    static REQUEST_TIMEOUT_MS = 35_000;
    /** Espera antes de repetir uma falha de rede (uma única vez). */
    static NETWORK_RETRY_DELAY_MS = 1_200;

    /** Códigos que a UI sabe mostrar como vieram do servidor. */
    static #DISPLAYED = new Set(["empty_message", "message_too_long", "rate_limited", "daily_limit", "timeout", "unavailable", "busy"]);

    #endpoint;
    #fetch;
    #sleep;
    #timeoutMs;
    #getLanguage;
    #history = [];
    #busy = false;

    /**
     * @param {{ endpoint?: string, fetchImpl?: typeof fetch, sleep?: (ms: number) => Promise<void>, timeoutMs?: number, getLanguage?: () => string | undefined }} [options]
     *   getLanguage: idioma atual do site ("pt" | "en"); o agente responde nele.
     */
    constructor({
        endpoint = "/api/chat",
        fetchImpl = globalThis.fetch?.bind(globalThis),
        sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        timeoutMs = ChatService.REQUEST_TIMEOUT_MS,
        getLanguage = () => undefined,
    } = {}) {
        this.#endpoint = endpoint;
        this.#fetch = fetchImpl;
        this.#sleep = sleep;
        this.#timeoutMs = timeoutMs;
        this.#getLanguage = getLanguage;
    }

    get isBusy() {
        return this.#busy;
    }

    /** Cópia do histórico (role "user" | "model"). */
    get history() {
        return this.#history.map(({ role, text }) => ({ role, text }));
    }

    /** @returns {string | null} código de erro ou null se válida */
    validate(text) {
        const message = String(text ?? "").trim();
        if (!message) return ChatService.Errors.EMPTY;
        if (message.length > ChatService.MAX_MESSAGE_LENGTH) return ChatService.Errors.TOO_LONG;
        return null;
    }

    /**
     * Converte qualquer resposta de erro (JSON do servidor, HTML de proxy, status solto)
     * num código que a UI sabe mostrar. Nunca devolve um código desconhecido.
     */
    static toDisplayError(status, data) {
        const code = typeof data?.error === "string" ? data.error : "";
        if (ChatService.#DISPLAYED.has(code)) return code;
        if (status === 429) return ChatService.Errors.RATE_LIMITED;
        if (status === 504) return ChatService.Errors.TIMEOUT;
        if (status === 502 || status === 503) return ChatService.Errors.BUSY;
        if (status === 404 || status === 405) return ChatService.Errors.UNAVAILABLE;
        return ChatService.Errors.UNKNOWN;
    }

    /** @returns {Promise<{ ok: true, reply: string } | { ok: false, error: string }>} */
    async ask(text) {
        const error = this.validate(text);
        if (error) return { ok: false, error };
        if (this.#busy) return { ok: false, error: ChatService.Errors.BUSY };

        const message = String(text).trim();
        this.#busy = true;
        try {
            let result = await this.#post(message, this.#history.slice(-ChatService.MAX_HISTORY));
            if (result.kind === "network") {
                await this.#sleep(ChatService.NETWORK_RETRY_DELAY_MS); // oscilação de rede: tenta mais uma vez
                result = await this.#post(message, this.#history.slice(-ChatService.MAX_HISTORY));
            }
            if (result.kind === "error" && result.data?.error === "invalid_history") {
                // O servidor não reconheceu o histórico (ex.: chave trocada). Recomeça a conversa em vez de travar.
                this.#history = [];
                result = await this.#post(message, []);
            }

            if (result.kind === "network") return { ok: false, error: ChatService.Errors.NETWORK };
            if (result.kind === "timeout") return { ok: false, error: ChatService.Errors.TIMEOUT };
            if (result.kind === "error") return { ok: false, error: ChatService.toDisplayError(result.status, result.data) };

            const { reply, sig } = result.data;
            this.#history.push({ role: "user", text: message }, { role: "model", text: reply, sig });
            this.#history = this.#history.slice(-ChatService.MAX_HISTORY);
            return { ok: true, reply };
        } finally {
            this.#busy = false;
        }
    }

    /** Uma chamada HTTP, classificada em ok | error | network | timeout. Nunca lança. */
    async #post(message, history) {
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), this.#timeoutMs) : null;
        try {
            const response = await this.#fetch(this.#endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message, history, lang: this.#language() }),
                signal: controller?.signal,
            });
            const data = await response.json().catch(() => ({}));
            if (response.ok && typeof data?.reply === "string" && data.reply) return { kind: "ok", data };
            return { kind: "error", status: response.status, data };
        } catch (error) {
            return { kind: error?.name === "AbortError" ? "timeout" : "network" };
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    #language() {
        try {
            return this.#getLanguage() === "en" ? "en" : "pt";
        } catch {
            return "pt";
        }
    }

    reset() {
        this.#history = [];
    }
}
