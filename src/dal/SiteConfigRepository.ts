import { Repository } from "./Repository";

export interface SiteConfig {
    contact?: { whatsapp?: string };
    typewriter?: { intervalMs?: number };
}

/** DAL — Configurações do site (contato, tempos de animação) em data/site.json. */
export class SiteConfigRepository extends Repository {
    async getConfig(): Promise<SiteConfig> {
        return (await this.read("site.json")) as SiteConfig;
    }
}
