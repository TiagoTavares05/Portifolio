import { Component } from "../Component";
import type { I18nService } from "../../bll/I18nService";

/** UI — Botão PT/EN. Delega a troca ao I18nService e reflete o idioma ativo. */
export class LanguageSwitcher extends Component<HTMLButtonElement> {
    readonly #i18n: I18nService;

    constructor(root: Element | null, { i18n }: { i18n: I18nService }) {
        super(root);
        this.#i18n = i18n;
    }

    override mount(): this {
        // Sem dicionários carregados não há como traduzir: o botão continua oculto.
        if (!this.#i18n.isReady) return this;
        this.root.hidden = false;

        this.listen(this.root, "click", async () => {
            this.root.disabled = true;
            try {
                await this.#i18n.toggle();
            } catch (error) {
                console.warn("Não foi possível trocar o idioma.", error);
            } finally {
                this.root.disabled = false;
            }
        });
        this.addCleanup(this.#i18n.onChange(() => this.render()));
        this.render();
        return this;
    }

    render(): void {
        const language = this.#i18n.language;
        if (!language) return;
        this.$$("[data-lang]").forEach((el) => el.classList.toggle("is-active", el.dataset.lang === language.code));
        this.root.setAttribute("aria-label", this.#i18n.t("nav.switchLanguage"));
    }
}
