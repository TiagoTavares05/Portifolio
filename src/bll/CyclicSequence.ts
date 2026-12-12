/** BLL — Percorre uma lista em ciclo (frases do typewriter, falas do Game Boy). */
export class CyclicSequence<T> {
    #items: T[];
    #index = 0;

    constructor(items: readonly T[] = []) {
        this.#items = [...items];
    }

    get size(): number {
        return this.#items.length;
    }

    get isEmpty(): boolean {
        return this.#items.length === 0;
    }

    /** Devolve o item atual e avança (volta ao início no fim). */
    next(): T | undefined {
        if (this.isEmpty) return undefined;
        const item = this.#items[this.#index];
        this.#index = (this.#index + 1) % this.#items.length;
        return item;
    }

    /** Troca os itens (ex.: mudança de idioma) e recomeça do início. */
    reset(items: readonly T[] = this.#items): void {
        this.#items = [...items];
        this.#index = 0;
    }
}
