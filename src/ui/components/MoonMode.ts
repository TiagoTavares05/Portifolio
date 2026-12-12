import { Component } from "../Component";
import { MoonClock } from "../../bll/MoonClock";
import type { Translator } from "../../bll/I18nService";

/**
 * UI — Modo Lua (homenagem a Majora's Mask): o céu escurece, uma lua original desce devagar
 * e um relógio conta as 72 horas. "Voltar ao primeiro dia" (ou tocar a canção de novo) desfaz.
 */
export class MoonMode extends Component {
    readonly #i18n: Translator;
    #clock: MoonClock | null = null;
    #timer: ReturnType<typeof setInterval> | undefined;
    #overlay: HTMLElement | null = null;
    #banner: HTMLElement | null = null;
    #label: HTMLElement | null = null;

    constructor(root: Element | null, { i18n }: { i18n: Translator }) {
        super(root);
        this.#i18n = i18n;
    }

    get isActive(): boolean {
        return this.root.dataset.moon === "on";
    }

    override mount(): this {
        this.addCleanup(this.#i18n.onChange(() => this.#tick()));
        this.addCleanup(() => this.deactivate());
        return this;
    }

    toggle(): void {
        if (this.isActive) this.deactivate();
        else this.activate();
    }

    activate(): void {
        if (this.isActive) return;
        const doc = this.root.ownerDocument;
        this.#clock = new MoonClock();
        this.root.dataset.moon = "on";

        this.#overlay = doc.createElement("div");
        this.#overlay.className = "moon-overlay";
        this.#overlay.setAttribute("aria-hidden", "true");
        const moon = doc.createElement("div");
        moon.className = "moon";
        this.#overlay.append(moon);

        this.#banner = doc.createElement("div");
        this.#banner.className = "moon-banner";
        this.#banner.setAttribute("role", "status");
        this.#label = doc.createElement("span");
        this.#label.className = "moon-banner-text";
        const reset = doc.createElement("button");
        reset.type = "button";
        reset.className = "moon-reset";
        reset.textContent = this.#i18n.t("moon.reset");
        reset.addEventListener("click", () => this.deactivate(), { once: true });
        this.#banner.append(this.#label, reset);

        this.root.append(this.#overlay, this.#banner);
        this.#tick();
        this.#timer = setInterval(() => this.#tick(), 1000);
    }

    deactivate(): void {
        if (!this.isActive) return;
        clearInterval(this.#timer);
        this.#overlay?.remove();
        this.#banner?.remove();
        this.#overlay = this.#banner = this.#label = null;
        this.#clock = null;
        delete this.root.dataset.moon;
        this.root.style.removeProperty("--moon-progress");
    }

    #tick(): void {
        if (!this.#clock || !this.#label) return;
        const time = this.#clock.at();
        this.root.style.setProperty("--moon-progress", time.progress.toFixed(4));
        this.#label.textContent = this.#i18n.t("moon.banner", {
            day: this.#i18n.t(`moon.day${time.day}`),
            time: time.label,
        });
    }
}
