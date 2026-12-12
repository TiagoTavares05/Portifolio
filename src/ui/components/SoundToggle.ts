import { Component } from "../Component";
import type { SoundEngine } from "../audio/SoundEngine";
import type { Translator } from "../../bll/I18nService";

/** UI — Botão 🔊/🔇 da navbar. Sem Web Audio no navegador, o botão nem aparece. */
export class SoundToggle extends Component<HTMLButtonElement> {
    readonly #sound: SoundEngine;
    readonly #i18n: Translator;

    constructor(root: Element | null, { sound, i18n }: { sound: SoundEngine; i18n: Translator }) {
        super(root);
        this.#sound = sound;
        this.#i18n = i18n;
    }

    override mount(): this {
        if (!this.#sound.supported) return this;
        this.root.hidden = false;
        this.listen(this.root, "click", () => this.#sound.setEnabled(!this.#sound.enabled));
        this.addCleanup(this.#sound.onChange(() => this.render()));
        this.addCleanup(this.#i18n.onChange(() => this.render()));
        this.render();
        return this;
    }

    render(): void {
        const on = this.#sound.enabled;
        this.root.setAttribute("aria-pressed", String(on));
        this.root.textContent = on ? "🔊" : "🔇";
        this.root.setAttribute("aria-label", this.#i18n.t(on ? "sound.turnOff" : "sound.turnOn"));
        this.root.title = this.#i18n.t(on ? "sound.turnOff" : "sound.turnOn");
    }
}
