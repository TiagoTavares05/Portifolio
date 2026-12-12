import { Component } from "../Component";
import type { Translator } from "../../bll/I18nService";

const COLORS = ["#e30613", "#ffffff", "#111111"] as const;

/** UI — "Festa da torcida": chuva de papel picado tricolor + faixa com o grito da arquibancada. */
export class CrowdCelebration extends Component {
    readonly #i18n: Translator;
    #busy = false;

    constructor(root: Element | null, { i18n }: { i18n: Translator }) {
        super(root);
        this.#i18n = i18n;
    }

    celebrate(): void {
        if (this.#busy) return;
        this.#busy = true;
        const doc = this.root.ownerDocument;
        const layer = doc.createElement("div");
        layer.className = "crowd-layer";
        layer.setAttribute("aria-hidden", "true");

        if (!Component.prefersReducedMotion()) {
            for (let i = 0; i < 90; i++) {
                const piece = doc.createElement("span");
                piece.className = "confetti";
                piece.style.setProperty("--x", `${Math.random() * 100}vw`);
                piece.style.setProperty("--drift", `${(Math.random() - 0.5) * 30}vw`);
                piece.style.setProperty("--delay", `${Math.random() * 0.8}s`);
                piece.style.setProperty("--spin", `${(Math.random() * 4 + 1) * 360}deg`);
                piece.style.setProperty("--color", COLORS[i % COLORS.length] ?? "#e30613");
                layer.append(piece);
            }
        }

        const banner = doc.createElement("p");
        banner.className = "crowd-banner";
        banner.setAttribute("role", "status");
        banner.textContent = this.#i18n.t("crowd.chant");

        this.root.append(layer, banner);
        const timer = setTimeout(() => {
            layer.remove();
            banner.remove();
            this.#busy = false;
        }, 4500);
        this.addCleanup(() => clearTimeout(timer));
    }
}
