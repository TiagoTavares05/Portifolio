import { Language } from "../models/Language";
import type { Dictionary } from "../dal/TranslationRepository";
import { interpolate, type TemplateParams } from "./template";

export interface TranslationSource {
    getDictionary(code: string): Promise<Dictionary>;
}
export interface LanguagePreferences {
    getLanguage(): string | null;
    saveLanguage(code: string): boolean;
}
export type LanguageListener = (language: Language) => void;

/** Contrato mínimo usado pelos componentes de UI (facilita testes com dublês). */
export interface Translator {
    readonly language: Language | null;
    readonly isReady: boolean;
    has(key: string): boolean;
    t(key: string, params?: TemplateParams): string;
    list(key: string): string[];
    onChange(listener: LanguageListener): () => void;
}

/**
 * BLL — Internacionalização.
 * Decide o idioma (preferência salva → idioma do navegador → padrão),
 * carrega dicionários via repositório, resolve chaves com fallback e notifica mudanças.
 */
export class I18nService implements Translator {
    readonly #repository: TranslationSource;
    readonly #preferences: LanguagePreferences;
    readonly #navigatorLanguages: readonly string[];
    #language: Language | null = null;
    #dictionary: Dictionary = {};
    #fallback: Dictionary = {};
    readonly #listeners = new Set<LanguageListener>();

    constructor({
        repository,
        preferences,
        navigatorLanguages = [],
    }: {
        repository: TranslationSource;
        preferences: LanguagePreferences;
        navigatorLanguages?: readonly string[];
    }) {
        this.#repository = repository;
        this.#preferences = preferences;
        this.#navigatorLanguages = navigatorLanguages;
    }

    get language(): Language | null {
        return this.#language;
    }

    get isReady(): boolean {
        return this.#language !== null;
    }

    /** Idioma inicial: escolha salva > navegador > padrão. */
    resolveInitialLanguage(): Language {
        const saved = Language.from(this.#preferences.getLanguage());
        if (saved) return saved;
        for (const candidate of this.#navigatorLanguages) {
            const language = Language.from(candidate);
            if (language) return language;
        }
        return Language.DEFAULT;
    }

    async init(): Promise<void> {
        await this.setLanguage(this.resolveInitialLanguage(), { persist: false });
    }

    async setLanguage(value: string | Language, { persist = true } = {}): Promise<Language> {
        const language = Language.from(value) ?? Language.DEFAULT;
        const [dictionary, fallback] = await Promise.all([
            this.#repository.getDictionary(language.code),
            language.equals(Language.DEFAULT)
                ? null
                : this.#repository.getDictionary(Language.DEFAULT.code).catch((): Dictionary => ({})),
        ]);

        this.#dictionary = dictionary ?? {};
        this.#fallback = fallback ?? this.#dictionary;
        const changed = !language.equals(this.#language);
        this.#language = language;
        if (persist) this.#preferences.saveLanguage(language.code);
        if (changed) this.#listeners.forEach((listener) => listener(language));
        return language;
    }

    toggle(): Promise<Language> {
        return this.setLanguage((this.#language ?? Language.DEFAULT).next());
    }

    has(key: string): boolean {
        return this.#lookup(key) !== undefined;
    }

    /** Texto traduzido; devolve a própria chave se não existir. */
    t(key: string, params?: TemplateParams): string {
        const value = this.#lookup(key);
        if (typeof value !== "string") return key;
        return params ? interpolate(value, params) : value;
    }

    /** Lista traduzida (ex.: frases do typewriter); [] se não existir. */
    list(key: string): string[] {
        const value = this.#lookup(key);
        return Array.isArray(value) ? value : [];
    }

    /** @returns função para cancelar a inscrição */
    onChange(listener: LanguageListener): () => void {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    }

    #lookup(key: string): Dictionary[string] | undefined {
        return I18nService.#resolve(this.#dictionary, key) ?? I18nService.#resolve(this.#fallback, key);
    }

    static #resolve(source: Dictionary, key: string): Dictionary[string] | undefined {
        let node: Dictionary[string] | undefined = source;
        for (const part of key.split(".")) {
            if (!node || typeof node !== "object" || Array.isArray(node)) return undefined;
            node = node[part];
        }
        return node;
    }
}
