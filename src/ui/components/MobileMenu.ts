import { Component } from "../Component";
import type { Translator } from "../../bll/I18nService";

/** UI — Menu hambúrguer: abre/fecha o painel de links no celular. */
export class MobileMenu extends Component {
    readonly #toggle: HTMLButtonElement | null;
    readonly #panel: HTMLElement | null;
    readonly #i18n: Translator | undefined;
    readonly #desktopQuery: MediaQueryList;

    constructor(root: Element | null, { i18n, breakpoint = 960 }: { i18n?: Translator; breakpoint?: number } = {}) {
        super(root);
        this.#toggle = this.$<HTMLButtonElement>(".nav-toggle");
        this.#panel = this.$(".menu");
        this.#i18n = i18n;
        this.#desktopQuery = globalThis.matchMedia(`(min-width: ${breakpoint + 1}px)`);
    }

    get isOpen(): boolean {
        return this.root.classList.contains("is-open");
    }

    override mount(): this {
        const toggle = this.#toggle;
        if (!toggle || !this.#panel) return this;
        const doc = this.root.ownerDocument;

        // Aprimoramento progressivo: só vira hambúrguer quando o JS está ativo.
        this.root.classList.add("has-menu");
        toggle.hidden = false;

        this.listen(toggle, "click", () => this.setOpen(!this.isOpen));
        this.listen(this.#panel, "click", (event) => {
            if ((event.target as Element | null)?.closest("a")) this.setOpen(false);
        });
        this.listen(doc, "keydown", (event) => {
            if ((event as KeyboardEvent).key === "Escape" && this.isOpen) {
                this.setOpen(false);
                toggle.focus();
            }
        });
        this.listen(doc, "click", (event) => {
            if (this.isOpen && !this.root.contains(event.target as Node | null)) this.setOpen(false);
        });
        this.listen(this.#desktopQuery, "change", (event) => {
            if ((event as MediaQueryListEvent).matches) this.setOpen(false);
        });
        if (this.#i18n) this.addCleanup(this.#i18n.onChange(() => this.#updateLabel()));

        this.#updateLabel();
        return this;
    }

    setOpen(open: boolean): void {
        this.root.classList.toggle("is-open", open);
        this.root.ownerDocument.body.classList.toggle("menu-open", open);
        this.#toggle?.setAttribute("aria-expanded", String(open));
        this.#updateLabel();
    }

    #updateLabel(): void {
        if (!this.#i18n?.isReady) return;
        this.#toggle?.setAttribute("aria-label", this.#i18n.t(this.isOpen ? "nav.closeMenu" : "nav.openMenu"));
    }

    override destroy(): void {
        if (this.isOpen) this.setOpen(false);
        this.root.classList.remove("has-menu");
        if (this.#toggle) this.#toggle.hidden = true;
        super.destroy();
    }
}
