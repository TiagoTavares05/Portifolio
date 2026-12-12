/**
 * UI — Classe base dos componentes.
 * Centraliza o registro de eventos/observers e a limpeza em destroy().
 */
export type Cleanup = () => void;

export abstract class Component<TRoot extends Element = HTMLElement> {
    readonly root: TRoot;
    readonly #cleanups: Cleanup[] = [];

    constructor(root: Element | null) {
        if (!(root instanceof Element)) {
            throw new TypeError(`${new.target.name}: elemento raiz não encontrado.`);
        }
        this.root = root as TRoot;
    }

    /** Subclasses sobrescrevem e retornam `this`. */
    mount(): this {
        return this;
    }

    destroy(): void {
        this.#cleanups.splice(0).reverse().forEach((cleanup) => cleanup());
    }

    /** Atalho para querySelector dentro do componente. */
    $<E extends Element = HTMLElement>(selector: string): E | null {
        return this.root.querySelector<E>(selector);
    }

    $$<E extends Element = HTMLElement>(selector: string): E[] {
        return [...this.root.querySelectorAll<E>(selector)];
    }

    /** addEventListener com remoção automática no destroy(). */
    listen<K extends keyof HTMLElementEventMap>(
        target: EventTarget | null | undefined,
        type: K,
        handler: (event: HTMLElementEventMap[K]) => void,
        options?: AddEventListenerOptions
    ): void;
    listen(target: EventTarget | null | undefined, type: string, handler: (event: Event) => void, options?: AddEventListenerOptions): void;
    listen(target: EventTarget | null | undefined, type: string, handler: (event: Event) => void, options?: AddEventListenerOptions): void {
        if (!target) return;
        target.addEventListener(type, handler, options);
        this.addCleanup(() => target.removeEventListener(type, handler, options));
    }

    addCleanup(cleanup: Cleanup): void {
        this.#cleanups.push(cleanup);
    }

    static prefersReducedMotion(): boolean {
        return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    }
}
