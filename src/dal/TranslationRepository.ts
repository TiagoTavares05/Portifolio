import { Repository } from "./Repository";

export type Dictionary = { [key: string]: string | string[] | Dictionary };

/** DAL — Dicionários de tradução (data/i18n/{codigo}.json). */
export class TranslationRepository extends Repository {
    async getDictionary(languageCode: string): Promise<Dictionary> {
        return (await this.read(`i18n/${languageCode}.json`)) as Dictionary;
    }
}
