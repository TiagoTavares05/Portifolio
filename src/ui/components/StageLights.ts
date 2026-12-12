import { Component } from "../Component";
import type { SoundEngine } from "../audio/SoundEngine";
import { STANDARD_TUNING, powerChord } from "../../bll/GuitarTuning";

/** UI — "Bis": o fundo do show pisca no ritmo por alguns segundos e soa um power chord distorcido. */
export class StageLights extends Component {
    readonly #sound: SoundEngine;
    #timer: ReturnType<typeof setTimeout> | undefined;

    constructor(root: Element | null, { sound }: { sound: SoundEngine }) {
        super(root);
        this.#sound = sound;
    }

    override mount(): this {
        this.addCleanup(() => clearTimeout(this.#timer));
        return this;
    }

    encore(durationMs = 5000): void {
        clearTimeout(this.#timer);
        this.root.classList.add("is-encore");
        powerChord(STANDARD_TUNING[0].frequency).forEach((frequency, i) =>
            this.#sound.pluck(frequency, { distorted: true, gain: 0.45, delay: i * 0.012 })
        );
        this.#timer = setTimeout(() => this.root.classList.remove("is-encore"), durationMs);
    }
}
