import { Component } from "../Component";
import { ChatService } from "../../bll/ChatService";
import type { Translator } from "../../bll/I18nService";

/**
 * UI — Janela flutuante do assistente de carreira.
 * Todo texto vindo do modelo entra via textContent (nunca innerHTML), então não há XSS.
 */
export class ChatWidget extends Component {
    readonly #service: ChatService;
    readonly #i18n: Translator;
    readonly #triggers: HTMLElement[];
    readonly #toggle: HTMLButtonElement;
    readonly #panel: HTMLElement;
    readonly #log: HTMLElement;
    readonly #form: HTMLFormElement;
    readonly #input: HTMLTextAreaElement | HTMLInputElement;
    readonly #counter: HTMLElement | null;
    readonly #send: HTMLButtonElement;

    /** triggers: botões fora do widget que abrem o chat (navbar, topo do site). */
    constructor(root: Element | null, { service, i18n, triggers = [] }: { service: ChatService; i18n: Translator; triggers?: HTMLElement[] }) {
        super(root);
        this.#triggers = triggers;
        this.#service = service;
        this.#i18n = i18n;
        this.#toggle = this.#required(".chat-toggle");
        this.#panel = this.#required(".chat-panel");
        this.#log = this.#required(".chat-log");
        this.#form = this.#required(".chat-form");
        this.#input = this.#required(".chat-input");
        this.#counter = this.$(".chat-counter");
        this.#send = this.#required(".chat-send");
    }

    #required<E extends Element>(selector: string): E {
        const el = this.$<E>(selector);
        if (!el) throw new TypeError(`ChatWidget: ${selector} não encontrado.`);
        return el;
    }

    override mount(): this {
        this.#input.maxLength = ChatService.MAX_MESSAGE_LENGTH;
        this.listen(this.#toggle, "click", () => this.#setOpen(Boolean(this.#panel.hidden)));
        this.#triggers.forEach((trigger) =>
            this.listen(trigger, "click", (event) => {
                event.preventDefault();
                this.#setOpen(true);
            })
        );
        this.listen(this.$(".chat-close"), "click", () => this.#setOpen(false));
        this.listen(this.root, "keydown", (event) => {
            if (event.key === "Escape" && !this.#panel.hidden) this.#setOpen(false);
        });
        this.listen(this.#form, "submit", (event) => {
            event.preventDefault();
            void this.#ask(this.#input.value);
        });
        this.listen(this.#input, "keydown", (event) => {
            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                this.#form.requestSubmit();
            }
        });
        this.listen(this.#input, "input", () => this.#updateCounter());
        this.$$("[data-chat-suggestion]").forEach((button) =>
            this.listen(button, "click", () => void this.#ask(button.textContent))
        );
        this.#updateCounter();
        return this;
    }

    #setOpen(open: boolean): void {
        this.#panel.hidden = !open;
        this.#toggle.setAttribute("aria-expanded", String(open));
        this.root.classList.toggle("is-open", open);
        if (open) this.#input.focus();
        else this.#toggle.focus();
    }

    async #ask(rawText: string | null): Promise<void> {
        const text = String(rawText ?? "").trim();
        const invalid = this.#service.validate(text);
        if (invalid || this.#service.isBusy) return;

        this.$(".chat-suggestions")?.setAttribute("hidden", "");
        this.#append("user", text);
        this.#input.value = "";
        this.#updateCounter();
        this.#setBusy(true);
        const typing = this.#append("model", this.#i18n.t("chat.typing"), "is-typing");

        const result = await this.#service.ask(text);
        typing.remove();
        this.#setBusy(false);
        if (result.ok) {
            this.#append("model", result.reply);
        } else {
            const key = `chat.errors.${result.error}`;
            this.#append("error", this.#i18n.has(key) ? this.#i18n.t(key) : this.#i18n.t("chat.errors.unknown"));
        }
        this.#input.focus();
    }

    #append(role: string, text: string, extraClass = ""): HTMLElement {
        const bubble = this.root.ownerDocument.createElement("p");
        bubble.className = `chat-msg chat-msg--${role} ${extraClass}`.trim();
        bubble.textContent = text;
        this.#log.append(bubble);
        this.#log.scrollTop = this.#log.scrollHeight;
        return bubble;
    }

    #setBusy(busy: boolean): void {
        this.#send.disabled = busy;
        this.#log.setAttribute("aria-busy", String(busy));
    }

    #updateCounter(): void {
        if (!this.#counter) return;
        this.#counter.textContent = `${this.#input.value.length}/${this.#input.maxLength}`;
    }
}
