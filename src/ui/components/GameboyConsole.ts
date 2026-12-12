import { Component } from "../Component";
import { CyclicSequence } from "../../bll/CyclicSequence";
import type { Translator } from "../../bll/I18nService";

/** UI — Botões A/B do card Gameboy Agent exibindo falas na tela LCD. */
export class GameboyConsole extends Component {
    readonly #i18n: Translator;
    readonly #dialogue: HTMLElement | null;
    readonly #linesA = new CyclicSequence<string>();
    readonly #linesB = new CyclicSequence<string>();

    constructor(root: Element | null, { i18n }: { i18n: Translator }) {
        super(root);
        this.#i18n = i18n;
        this.#dialogue = this.$(".gb-dialogue-box");
    }

    override mount(): this {
        if (!this.#dialogue) return this;
        this.#loadLines();
        this.listen(this.$("[data-gb-button='A']"), "click", () => this.#show(this.#linesA));
        this.listen(this.$("[data-gb-button='B']"), "click", () => this.#show(this.#linesB));
        this.addCleanup(this.#i18n.onChange(() => this.#loadLines()));
        return this;
    }

    #loadLines(): void {
        this.#linesA.reset(this.#i18n.list("projects.gameboy.linesA"));
        this.#linesB.reset(this.#i18n.list("projects.gameboy.linesB"));
    }

    #show(sequence: CyclicSequence<string>): void {
        const line = sequence.next();
        if (line && this.#dialogue) this.#dialogue.textContent = line;
    }
}
