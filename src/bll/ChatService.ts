/**
 * BLL — Conversa com o agente ADK em /api/chat.
 * Guarda o histórico (com a assinatura das respostas, exigida pelo servidor), manda o idioma
 * do site (o agente responde em PT ou EN), repete uma vez em falha de rede e traduz qualquer
 * falha num código que a UI converte em texto via i18n.
 */
export const ChatErrors = Object.freeze({
    EMPTY: "empty_message",
    TOO_LONG: "message_too_long",
    BUSY: "busy",
    NETWORK: "network",
    TIMEOUT: "timeout",
    RATE_LIMITED: "rate_limited",
    DAILY_LIMIT: "daily_limit",
    UNAVAILABLE: "unavailable",
    UNKNOWN: "unknown",
} as const);

export type ChatRole = "user" | "model";
export interface ChatTurn {
    role: ChatRole;
    text: string;
    sig?: string;
}
export type ChatResult = { ok: true; reply: string } | { ok: false; error: string };
export type ChatLanguage = "pt" | "en";

type FetchResponse = Pick<Response, "ok" | "status" | "json">;
type FetchImpl = (input: string, init: RequestInit) => Promise<FetchResponse>;
type Body = Record<string, unknown>;
type PostResult =
    | { kind: "ok"; data: Body & { reply: string } }
    | { kind: "error"; status: number; data: Body }
    | { kind: "network" }
    | { kind: "timeout" };

export interface ChatServiceOptions {
    endpoint?: string;
    fetchImpl?: FetchImpl;
    sleep?: (ms: number) => Promise<void>;
    timeoutMs?: number;
    /** Idioma atual do site ("pt" | "en"); o agente responde nele. */
    getLanguage?: () => string | undefined;
}

export class ChatService {
    static readonly MAX_MESSAGE_LENGTH = 600;
    static readonly MAX_HISTORY = 8;
    /** Tempo máximo de espera no navegador (o servidor desiste em ~25 s). */
    static readonly REQUEST_TIMEOUT_MS = 35_000;
    /** Espera antes de repetir uma falha de rede (uma única vez). */
    static readonly NETWORK_RETRY_DELAY_MS = 1_200;
    static readonly Errors = ChatErrors;

    /** Códigos que a UI sabe mostrar como vieram do servidor. */
    static readonly #DISPLAYED: ReadonlySet<string> = new Set([
        ChatErrors.EMPTY,
        ChatErrors.TOO_LONG,
        ChatErrors.RATE_LIMITED,
        ChatErrors.DAILY_LIMIT,
        ChatErrors.TIMEOUT,
        ChatErrors.UNAVAILABLE,
        ChatErrors.BUSY,
    ]);

    readonly #endpoint: string;
    readonly #fetch: FetchImpl | undefined;
    readonly #sleep: (ms: number) => Promise<void>;
    readonly #timeoutMs: number;
    readonly #getLanguage: () => string | undefined;
    #history: ChatTurn[] = [];
    #busy = false;

    constructor({
        endpoint = "/api/chat",
        fetchImpl = globalThis.fetch?.bind(globalThis),
        sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        timeoutMs = ChatService.REQUEST_TIMEOUT_MS,
        getLanguage = () => undefined,
    }: ChatServiceOptions = {}) {
        this.#endpoint = endpoint;
        this.#fetch = fetchImpl;
        this.#sleep = sleep;
        this.#timeoutMs = timeoutMs;
        this.#getLanguage = getLanguage;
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

    /**
     * Converte qualquer resposta de erro (JSON do servidor, HTML de proxy, status solto)
     * num código que a UI sabe mostrar. Nunca devolve um código desconhecido.
     */
    static toDisplayError(status: number, data: unknown): string {
        const code = data && typeof data === "object" && typeof (data as Body).error === "string" ? String((data as Body).error) : "";
        if (ChatService.#DISPLAYED.has(code)) return code;
        if (status === 429) return ChatErrors.RATE_LIMITED;
        if (status === 504) return ChatErrors.TIMEOUT;
        if (status === 502 || status === 503) return ChatErrors.BUSY;
        if (status === 404 || status === 405) return ChatErrors.UNAVAILABLE;
        return ChatErrors.UNKNOWN;
    }

    async ask(text: unknown): Promise<ChatResult> {
        const error = this.validate(text);
        if (error) return { ok: false, error };
        if (this.#busy) return { ok: false, error: ChatErrors.BUSY };
        if (!this.#fetch) return { ok: false, error: ChatErrors.NETWORK };

        const message = String(text).trim();
        this.#busy = true;
        try {
            let result = await this.#post(message, this.#history.slice(-ChatService.MAX_HISTORY));
            if (result.kind === "network") {
                await this.#sleep(ChatService.NETWORK_RETRY_DELAY_MS); // oscilação de rede: tenta mais uma vez
                result = await this.#post(message, this.#history.slice(-ChatService.MAX_HISTORY));
            }
            if (result.kind === "error" && result.data.error === "invalid_history") {
                // O servidor não reconheceu o histórico (ex.: chave trocada). Recomeça a conversa em vez de travar.
                this.#history = [];
                result = await this.#post(message, []);
            }

            if (result.kind === "network") return { ok: false, error: ChatErrors.NETWORK };
            if (result.kind === "timeout") return { ok: false, error: ChatErrors.TIMEOUT };
            if (result.kind === "error") return { ok: false, error: ChatService.toDisplayError(result.status, result.data) };

            const { reply, sig } = result.data;
            const modelTurn: ChatTurn = { role: "model", text: reply };
            if (typeof sig === "string") modelTurn.sig = sig;
            this.#history.push({ role: "user", text: message }, modelTurn);
            this.#history = this.#history.slice(-ChatService.MAX_HISTORY);
            return { ok: true, reply };
        } finally {
            this.#busy = false;
        }
    }

    reset(): void {
        this.#history = [];
    }

    /** Uma chamada HTTP, classificada em ok | error | network | timeout. Nunca lança. */
    async #post(message: string, history: ChatTurn[]): Promise<PostResult> {
        const fetchImpl = this.#fetch;
        if (!fetchImpl) return { kind: "network" };
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), this.#timeoutMs) : null;
        try {
            const init: RequestInit = {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({ message, history, lang: this.#language() }),
            };
            if (controller) init.signal = controller.signal;
            const response = await fetchImpl(this.#endpoint, init);
            const raw: unknown = await response.json().catch(() => ({}));
            const data = (raw && typeof raw === "object" ? raw : {}) as Body;
            if (response.ok && typeof data.reply === "string" && data.reply) {
                return { kind: "ok", data: data as Body & { reply: string } };
            }
            return { kind: "error", status: response.status, data };
        } catch (error) {
            return { kind: (error as { name?: string } | null)?.name === "AbortError" ? "timeout" : "network" };
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    #language(): ChatLanguage {
        try {
            return this.#getLanguage() === "en" ? "en" : "pt";
        } catch {
            return "pt";
        }
    }
}
