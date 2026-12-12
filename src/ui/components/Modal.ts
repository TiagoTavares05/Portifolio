import { Component } from "../Component";

/** UI — Modal acessível: abre por gatilhos, fecha por botão, Esc ou clique fora, e devolve o foco. */
export class Modal extends Component {
    readonly #triggers: HTMLElement[];
    readonly #closeButton: HTMLElement | null;
    #lastFocused: HTMLElement | null = null;

    constructor(root: Element | null, { triggers = [] }: { triggers?: (HTMLElement | null)[] } = {}) {
        super(root);
        this.#triggers = triggers.filter((t): t is HTMLElement => t !== null);
        this.#closeButton = this.$("[data-modal-close]");
    }

    get isOpen(): boolean {
        return this.root.classList.contains("active");
    }

    override mount(): this {
        this.#triggers.forEach((trigger) => this.listen(trigger, "click", () => this.open(trigger)));
        this.listen(this.#closeButton, "click", () => this.close());
        this.listen(this.root, "click", (event) => {
            if (event.target === this.root) this.close();
        });
        this.listen(this.root.ownerDocument, "keydown", (event) => {
            if ((event as KeyboardEvent).key === "Escape" && this.isOpen) this.close();
        });
        return this;
    }

    /** @param _trigger Botão que abriu o modal (subclasses usam para preencher o conteúdo). */
    open(_trigger?: HTMLElement): void {
        const doc = this.root.ownerDocument;
        this.#lastFocused = doc.activeElement as HTMLElement | null;
        this.root.classList.add("active");
        this.root.setAttribute("aria-hidden", "false");
        doc.body.classList.add("modal-open");
        this.#closeButton?.focus();
    }

    close(): void {
        if (!this.isOpen) return;
        this.root.classList.remove("active");
        this.root.setAttribute("aria-hidden", "true");
        this.root.ownerDocument.body.classList.remove("modal-open");
        this.#lastFocused?.focus?.();
    }
}
