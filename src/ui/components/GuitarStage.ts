import { Component } from "../Component";
import type { SoundEngine } from "../audio/SoundEngine";
import { STANDARD_TUNING, powerChord } from "../../bll/GuitarTuning";

/**
 * UI — Guitarra do hero. Passar o mouse/dedo pelas cordas faz elas vibrarem (e soarem, com o som ligado).
 * As cordas são <button>s sobrepostos ao SVG, então também funcionam pelo teclado (Tab + Enter).
 */
export class GuitarStage extends Component {
    readonly #sound: SoundEngine;
    #lastString = -1;

    constructor(root: Element | null, { sound }: { sound: SoundEngine }) {
        super(root);
        this.#sound = sound;
    }

    override mount(): this {
        for (const button of this.$$<HTMLButtonElement>("[data-string]")) {
            const index = Number(button.dataset.string);
            this.listen(button, "pointerenter", () => this.#strum(index));
            this.listen(button, "click", () => this.#strum(index, true));
        }
        // Arrastar o dedo pela tela do celular: detecta a corda sob o toque.
        this.listen(this.root, "pointermove", (event) => {
            if (event.pointerType !== "touch") return;
            const target = this.root.ownerDocument.elementFromPoint(event.clientX, event.clientY);
            const index = Number((target as HTMLElement | null)?.dataset?.string ?? -1);
            if (index >= 0 && index !== this.#lastString) this.#strum(index);
        });
        this.listen(this.root, "pointerleave", () => (this.#lastString = -1));
        this.listen(this.$("[data-power-chord]"), "click", () => this.powerChord());
        return this;
    }

    /** Toca o power chord de Mi e faz todas as cordas vibrarem. */
    powerChord(): void {
        this.root.classList.remove("is-chord");
        void this.root.offsetWidth; // reinicia a animação
        this.root.classList.add("is-chord");
        const [root, fifth, octave] = powerChord(STANDARD_TUNING[0].frequency);
        [root, fifth, octave].forEach((frequency, i) => this.#sound.pluck(frequency, { distorted: true, gain: 0.45, delay: i * 0.012 }));
        this.$$("[data-string]").forEach((_, i) => this.#vibrate(i));
    }

    #strum(index: number, force = false): void {
        if (!force && index === this.#lastString) return;
        this.#lastString = index;
        this.#vibrate(index);
        const tuning = STANDARD_TUNING[index];
        if (tuning) this.#sound.pluck(tuning.frequency);
    }

    #vibrate(index: number): void {
        const line = this.$(`[data-string-line="${index}"]`);
        if (!line || Component.prefersReducedMotion()) return;
        line.classList.remove("is-vibrating");
        void line.getBoundingClientRect(); // reinicia a animação
        line.classList.add("is-vibrating");
    }
}
