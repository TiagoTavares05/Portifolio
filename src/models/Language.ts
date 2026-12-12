/** Model — Idioma suportado pelo site (objeto de valor imutável). */
export class Language {
    static readonly #registry = new Map<string, Language>();

    /**
     * @param code Código curto usado nos arquivos (pt, en)
     * @param locale Valor para <html lang>
     * @param label Rótulo curto exibido no botão
     */
    constructor(
        readonly code: string,
        readonly locale: string,
        readonly label: string
    ) {
        Object.freeze(this);
    }

    static readonly PT = Language.#register(new Language("pt", "pt-BR", "PT"));
    static readonly EN = Language.#register(new Language("en", "en", "EN"));
    static readonly DEFAULT: Language = Language.PT;

    static #register(language: Language): Language {
        Language.#registry.set(language.code, language);
        return language;
    }

    static get supported(): Language[] {
        return [...Language.#registry.values()];
    }

    /** Converte "en-US", "PT_br", Language etc. no idioma suportado, ou null. */
    static from(value: unknown): Language | null {
        if (value instanceof Language) return value;
        if (typeof value !== "string" || value.trim() === "") return null;
        const code = value.trim().toLowerCase().split(/[-_]/)[0] ?? "";
        return Language.#registry.get(code) ?? null;
    }

    /** Próximo idioma da lista (usado pelo botão de alternância). */
    next(): Language {
        const all = Language.supported;
        return all[(all.indexOf(this) + 1) % all.length] ?? Language.DEFAULT;
    }

    equals(other: unknown): boolean {
        return other instanceof Language && other.code === this.code;
    }
}
