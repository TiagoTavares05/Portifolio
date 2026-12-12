import { Component } from "../Component";
import { ContactMessage, type ContactErrorCode } from "../../models/ContactMessage";
import type { ContactService } from "../../bll/ContactService";
import type { Translator } from "../../bll/I18nService";

/** UI — Formulário de contato. A validação e o link ficam no ContactService (BLL). */
export class ContactForm extends Component<HTMLFormElement> {
    static readonly #FIELD_BY_ERROR: Record<ContactErrorCode, string> = {
        [ContactMessage.Errors.NAME_REQUIRED]: "nome",
        [ContactMessage.Errors.NAME_TOO_LONG]: "nome",
        [ContactMessage.Errors.MESSAGE_REQUIRED]: "mensagem",
        [ContactMessage.Errors.MESSAGE_TOO_LONG]: "mensagem",
    };

    readonly #service: ContactService | null;
    readonly #i18n: Translator;
    readonly #openUrl: (url: string) => void;
    readonly #feedback: HTMLElement | null;

    constructor(
        root: Element | null,
        {
            service,
            i18n,
            // noopener/noreferrer: a aba do WhatsApp não tem acesso a esta página.
            openUrl = (url) => void window.open(url, "_blank", "noopener,noreferrer"),
        }: { service: ContactService | null; i18n: Translator; openUrl?: (url: string) => void }
    ) {
        super(root);
        this.#service = service;
        this.#i18n = i18n;
        this.#openUrl = openUrl;
        this.#feedback = this.$(".form-feedback");
    }

    override mount(): this {
        this.listen(this.root, "submit", (event) => {
            event.preventDefault();
            this.#submit();
        });
        this.listen(this.root, "input", (event) => {
            (event.target as Element | null)?.removeAttribute("aria-invalid");
        });
        this.addCleanup(this.#i18n.onChange(() => this.#showFeedback("")));
        return this;
    }

    #submit(): void {
        if (!this.#service) {
            this.#showFeedback(this.#i18n.t("contact.errors.unavailable"), "error");
            return;
        }

        const data = new FormData(this.root);
        const result = this.#service.prepare(
            { name: data.get("nome"), message: data.get("mensagem") },
            this.#i18n.t("contact.whatsappTemplate")
        );

        this.$$("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));

        if (!result.ok) {
            const fields = result.errors.map(
                (code) => this.root.elements.namedItem(ContactForm.#FIELD_BY_ERROR[code]) as HTMLElement | null
            );
            fields.forEach((field) => field?.setAttribute("aria-invalid", "true"));
            fields[0]?.focus();
            this.#showFeedback(result.errors.map((code) => this.#i18n.t(`contact.errors.${code}`)).join(" "), "error");
            return;
        }

        this.#showFeedback(this.#i18n.t("contact.success"), "success");
        this.#openUrl(result.url);
    }

    #showFeedback(message: string, status = ""): void {
        if (!this.#feedback) return;
        this.#feedback.textContent = message;
        this.#feedback.dataset.status = status;
    }
}
