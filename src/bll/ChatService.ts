/**
 * BLL — Conversa com o agente ADK em /api/chat.
 * Guarda o histórico (com a assinatura das respostas, exigida pelo servidor) e
 * traduz falhas em códigos que a UI converte em texto via i18n.
 */
export const ChatErrors = Object.freeze({
    EMPTY: "empty_message",
    TOO_LONG: "message_too_long",
    BUSY: "busy",
    NETWORK: "network",
    UNKNOWN: "unknown",
} as const);

export type ChatRole = "user" | "model";
export interface ChatTurn {
    role: ChatRole;
    text: string;
    sig?: string;
}
export type ChatResult = { ok: true; reply: string } | { ok: false; error: string };

type FetchImpl = (input: string, init: RequestInit) => Promise<Pick<Response, "ok" | "json">>;

export class ChatService {
    static readonly MAX_MESSAGE_LENGTH = 600;
    static readonly MAX_HISTORY = 8;
    static readonly Errors = ChatErrors;

    readonly #endpoint: string;
    readonly #fetch: FetchImpl | undefined;
    #history: ChatTurn[] = [];
    #busy = false;

    constructor({
        endpoint = "/api/chat",
        fetchImpl = globalThis.fetch?.bind(globalThis),
    }: { endpoint?: string; fetchImpl?: FetchImpl } = {}) {
        this.#endpoint = endpoint;
        this.#fetch = fetchImpl;
    }

    get isBusy(): boolean {
        return this.#busy;
    }

    /** Cópia do histórico (sem as assinaturas). */
    get history(): Omit<ChatTurn, "sig">[] {
        return this.#history.map(({ role, text }) => ({ role, text }));
    }

    /** Código de erro ou null se válida. */
    validate(text: unknown): string | null {
        const message = String(text ?? "").trim();
        if (!message) return ChatErrors.EMPTY;
        if (message.length > ChatService.MAX_MESSAGE_LENGTH) return ChatErrors.TOO_LONG;
        return null;
    }

    async ask(text: unknown): Promise<ChatResult> {
        const error = this.validate(text);
        if (error) return { ok: false, error };
        if (this.#busy) return { ok: false, error: ChatErrors.BUSY };
        if (!this.#fetch) return { ok: false, error: ChatErrors.NETWORK };

        const message = String(text).trim();
        this.#busy = true;
        try {
            let response: Awaited<ReturnType<FetchImpl>>;
            try {
                response = await this.#fetch(this.#endpoint, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify({ message, history: this.#history.slice(-ChatService.MAX_HISTORY) }),
                });
            } catch {
                return { ok: false, error: ChatErrors.NETWORK };
            }

            const data: unknown = await response.json().catch(() => ({}));
            const body = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
            if (!response.ok || typeof body.reply !== "string") {
                return { ok: false, error: typeof body.error === "string" ? body.error : ChatErrors.UNKNOWN };
            }

            const modelTurn: ChatTurn = { role: "model", text: body.reply };
            if (typeof body.sig === "string") modelTurn.sig = body.sig;
            this.#history.push({ role: "user", text: message }, modelTurn);
            this.#history = this.#history.slice(-ChatService.MAX_HISTORY);
            return { ok: true, reply: body.reply };
        } finally {
            this.#busy = false;
        }
    }

    reset(): void {
        this.#history = [];
    }
}
