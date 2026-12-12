import { Component } from "../Component";

/** UI — "Modo show": as luzes do palco piscam no ritmo por alguns segundos. */
export class StageLights extends Component {
    #timer: ReturnType<typeof setTimeout> | undefined;

    override mount(): this {
        this.addCleanup(() => clearTimeout(this.#timer));
        return this;
    }

    encore(durationMs = 5000): void {
        clearTimeout(this.#timer);
        this.root.classList.add("is-encore");
        this.#timer = setTimeout(() => this.root.classList.remove("is-encore"), durationMs);
    }
}
