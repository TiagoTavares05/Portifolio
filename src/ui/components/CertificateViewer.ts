import { Modal } from "./Modal";

/** Só aceita links https para o Credly e imagens locais: um atributo adulterado não vira phishing. */
function isSafeVerifyUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === "https:" && (url.hostname === "www.credly.com" || url.hostname === "credly.com");
    } catch {
        return false;
    }
}

function isLocalImage(value: string): boolean {
    return /^\/?img\/[\w.-]+\.(webp|png|jpe?g)$/i.test(value);
}

/**
 * UI — Modal único para todos os certificados (herda de Modal).
 * Cada botão [data-cert-open] descreve o certificado nos próprios atributos:
 *   data-cert-src, data-cert-width, data-cert-height, data-cert-title,
 *   data-cert-meta, data-cert-alt e (opcional) data-cert-verify.
 */
export class CertificateViewer extends Modal {
    readonly #image: HTMLImageElement | null;
    readonly #title: HTMLElement | null;
    readonly #meta: HTMLElement | null;
    readonly #verify: HTMLAnchorElement | null;

    constructor(root: Element | null, options: { triggers?: (HTMLElement | null)[] } = {}) {
        super(root, options);
        this.#image = this.$<HTMLImageElement>(".cert-modal-img");
        this.#title = this.$(".cert-modal-name");
        this.#meta = this.$(".cert-modal-id");
        this.#verify = this.$<HTMLAnchorElement>(".cert-modal-verify");
    }

    override open(trigger?: HTMLElement): void {
        if (trigger) this.#render(trigger.dataset);
        super.open(trigger);
    }

    #render({ certSrc, certWidth, certHeight, certTitle = "", certMeta = "", certAlt = "", certVerify }: DOMStringMap): void {
        if (this.#image && certSrc && isLocalImage(certSrc)) {
            this.#image.src = certSrc.startsWith("/") ? certSrc : `/${certSrc}`;
            if (certWidth) this.#image.width = Number(certWidth);
            if (certHeight) this.#image.height = Number(certHeight);
            this.#image.alt = certAlt;
        }
        if (this.#title) this.#title.textContent = certTitle;
        if (this.#meta) {
            this.#meta.textContent = certMeta;
            this.#meta.hidden = !certMeta;
        }
        if (this.#verify) {
            const safe = Boolean(certVerify && isSafeVerifyUrl(certVerify));
            this.#verify.hidden = !safe;
            if (safe && certVerify) this.#verify.href = certVerify;
        }
    }
}
