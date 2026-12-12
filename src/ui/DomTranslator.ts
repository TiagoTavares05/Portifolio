import type { Translator } from "../bll/I18nService";
import { renderRichText } from "./richText";

/**
 * UI — Aplica as traduções no DOM.
 *  data-i18n="chave"            → textContent
 *  data-i18n-html="chave"       → texto rico seguro (só <strong>, <em>, <code>, <br>), sem innerHTML
 *  data-i18n-attr="alt:chave;title:chave2"
 */
const SAFE_ATTRIBUTES = new Set(["alt", "title", "aria-label", "placeholder", "data-cert-alt", "content"]);

export class DomTranslator {
    readonly #document: Document;
    readonly #i18n: Translator;

    constructor(document: Document, i18n: Translator) {
        this.#document = document;
        this.#i18n = i18n;
    }

    apply(): void {
        const i18n = this.#i18n;
        const doc = this.#document;
        if (!i18n.isReady || !i18n.language) return;

        doc.documentElement.lang = i18n.language.locale;
        if (i18n.has("meta.title")) doc.title = i18n.t("meta.title");
        const description = doc.querySelector<HTMLMetaElement>('meta[name="description"]');
        if (description && i18n.has("meta.description")) description.content = i18n.t("meta.description");

        doc.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
            const key = el.dataset.i18n;
            if (key && i18n.has(key)) el.textContent = i18n.t(key);
        });
        doc.querySelectorAll<HTMLElement>("[data-i18n-html]").forEach((el) => {
            const key = el.dataset.i18nHtml;
            if (key && i18n.has(key)) renderRichText(el, i18n.t(key));
        });
        doc.querySelectorAll<HTMLElement>("[data-i18n-attr]").forEach((el) => {
            for (const pair of (el.dataset.i18nAttr ?? "").split(";")) {
                const [attr, key] = pair.split(":").map((part) => part.trim());
                // Só atributos inofensivos: nunca href/src/on* vindos de dicionário.
                if (attr && key && SAFE_ATTRIBUTES.has(attr) && i18n.has(key)) el.setAttribute(attr, i18n.t(key));
            }
        });
    }
}
