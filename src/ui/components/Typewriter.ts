import { Component } from "../Component";
import { CyclicSequence } from "../../bll/CyclicSequence";
import type { Translator } from "../../bll/I18nService";

/** UI — Alterna as frases do subtítulo do hero com efeito de fade. */
export class Typewriter extends Component {
    readonly #i18n: Translator;
    readonly #intervalMs: number;
    readonly #fadeMs: number;
    readonly #phrases = new CyclicSequence<string>();

    constructor(root: Element | null, { i18n, intervalMs = 3800, fadeMs = 250 }: { i18n: Translator; intervalMs?: number | undefined; fadeMs?: number }) {
        super(root);
        this.#i18n = i18n;
        this.#intervalMs = intervalMs;
        this.#fadeMs = Component.prefersReducedMotion() ? 0 : fadeMs;
    }

    override mount(): this {
        this.root.style.transition = `opacity ${this.#fadeMs}ms ease`;
        this.#loadPhrases();
        // Começa já no idioma ativo (o HTML traz a primeira frase em PT).
        const first = this.#phrases.next();
        if (first) this.root.textContent = first;

        const timer = setInterval(() => this.#tick(), this.#intervalMs);
        this.addCleanup(() => clearInterval(timer));
        this.addCleanup(
            this.#i18n.onChange(() => {
                this.#loadPhrases();
                this.root.textContent = this.#phrases.next() ?? this.root.textContent;
            })
        );
        return this;
    }

    #loadPhrases(): void {
        this.#phrases.reset(this.#i18n.list("hero.phrases"));
    }

    #tick(): void {
        if (this.root.ownerDocument.hidden || this.#phrases.isEmpty) return;
        const phrase = this.#phrases.next();
        this.root.style.opacity = "0";
        setTimeout(() => {
            if (phrase) this.root.textContent = phrase;
            this.root.style.opacity = "1";
        }, this.#fadeMs);
    }
}
