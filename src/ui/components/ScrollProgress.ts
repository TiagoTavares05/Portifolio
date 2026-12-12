import { Component } from "../Component";

/** UI — Faixa tricolor no topo que enche conforme a rolagem (via transform, sem reflow). */
export class ScrollProgress extends Component {
    #frame = 0;

    override mount(): this {
        const win = this.root.ownerDocument.defaultView;
        if (!win) return this;
        const update = (): void => {
            this.#frame = 0;
            const el = this.root.ownerDocument.documentElement;
            const max = el.scrollHeight - el.clientHeight;
            const ratio = max > 0 ? Math.min(1, Math.max(0, win.scrollY / max)) : 0;
            this.root.style.transform = `scaleX(${ratio})`;
        };
        const schedule = (): void => {
            if (!this.#frame) this.#frame = win.requestAnimationFrame(update);
        };
        this.listen(win, "scroll", schedule, { passive: true });
        this.listen(win, "resize", schedule, { passive: true });
        this.addCleanup(() => win.cancelAnimationFrame(this.#frame));
        update();
        return this;
    }
}
