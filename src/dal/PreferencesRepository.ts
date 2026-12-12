/**
 * DAL — Preferências do visitante no localStorage (idioma).
 * Nada de dado pessoal: só preferências de interface. O acesso ao storage pode lançar
 * exceção (aba anônima, cookies bloqueados), então tudo é protegido e falha em silêncio.
 */
type StorageLike = Pick<Storage, "getItem" | "setItem">;

export class PreferencesRepository {
    static readonly #LANGUAGE_KEY = "portfolio.language";
    readonly #storageProvider: () => StorageLike | null | undefined;

    constructor(storageProvider: () => StorageLike | null | undefined = () => globalThis.localStorage) {
        this.#storageProvider = storageProvider;
    }

    getLanguage(): string | null {
        return this.#get(PreferencesRepository.#LANGUAGE_KEY);
    }

    saveLanguage(code: string): boolean {
        return this.#set(PreferencesRepository.#LANGUAGE_KEY, code);
    }

    #get(key: string): string | null {
        try {
            return this.#storageProvider()?.getItem(key) ?? null;
        } catch {
            return null;
        }
    }

    #set(key: string, value: string): boolean {
        try {
            const storage = this.#storageProvider();
            if (!storage) return false;
            storage.setItem(key, value);
            return true;
        } catch {
            return false;
        }
    }
}
