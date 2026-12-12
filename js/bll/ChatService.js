/**
 * BLL — Conversa com o agente ADK em /api/chat.
 * Guarda o histórico (com a assinatura das respostas, exigida pelo servidor) e
 * traduz falhas em códigos que a UI converte em texto via i18n.
 */
export class ChatService {
    static MAX_MESSAGE_LENGTH = 600;
    static MAX_HISTORY = 12;
    static Errors = Object.freeze({
        EMPTY: "empty_message",
        TOO_LONG: "message_too_long",
        BUSY: "busy",
        NETWORK: "network",
        UNKNOWN: "unknown",
    });

    #endpoint;
    #fetch;
    #history = [];
    #busy = false;

    /** @param {{ endpoint?: string, fetchImpl?: typeof fetch }} [options] */
    constructor({ endpoint = "/api/chat", fetchImpl = globalThis.fetch?.bind(globalThis) } = {}) {
        this.#endpoint = endpoint;
        this.#fetch = fetchImpl;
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

    /** @returns {Promise<{ ok: true, reply: string } | { ok: false, error: string }>} */
    async ask(text) {
        const error = this.validate(text);
        if (error) return { ok: false, error };
        if (this.#busy) return { ok: false, error: ChatService.Errors.BUSY };

        const message = String(text).trim();
        this.#busy = true;
        try {
            let response;
            try {
                response = await this.#fetch(this.#endpoint, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ message, history: this.#history.slice(-ChatService.MAX_HISTORY) }),
                });
            } catch {
                return { ok: false, error: ChatService.Errors.NETWORK };
            }

            const data = await response.json().catch(() => ({}));
            if (!response.ok || typeof data.reply !== "string") {
                return { ok: false, error: typeof data.error === "string" ? data.error : ChatService.Errors.UNKNOWN };
            }

            this.#history.push({ role: "user", text: message }, { role: "model", text: data.reply, sig: data.sig });
            this.#history = this.#history.slice(-ChatService.MAX_HISTORY);
            return { ok: true, reply: data.reply };
        } finally {
            this.#busy = false;
        }
    }

    reset() {
        this.#history = [];
    }
}
