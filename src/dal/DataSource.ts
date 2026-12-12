/**
 * DAL — Fontes de dados (Strategy).
 * Os repositórios não sabem de onde os dados vêm: só pedem `read(caminho)`.
 *  - StaticDataSource: dados embutidos no bundle.
 *  - HttpJsonDataSource: busca JSON por HTTP com cache (útil para APIs externas, ex.: GitHub).
 */
export class DataAccessError extends Error {
    readonly path: string | undefined;

    constructor(message: string, { cause, path }: { cause?: unknown; path?: string } = {}) {
        super(message, { cause });
        this.name = "DataAccessError";
        this.path = path;
    }
}

export abstract class DataSource {
    abstract read(path: string): Promise<unknown>;
}

export class StaticDataSource extends DataSource {
    readonly #records: Map<string, unknown>;

    /** @param records Mapa caminho → dados */
    constructor(records: Record<string, unknown>) {
        super();
        this.#records = new Map(Object.entries(records));
    }

    async read(path: string): Promise<unknown> {
        if (!this.#records.has(path)) {
            throw new DataAccessError(`Dado não encontrado: ${path}`, { path });
        }
        return this.#records.get(path);
    }
}

export type FetchLike = (input: string) => Promise<Pick<Response, "ok" | "status" | "json">>;

export class HttpJsonDataSource extends DataSource {
    readonly #baseUrl: string;
    readonly #fetch: FetchLike;
    readonly #cache = new Map<string, Promise<unknown>>();

    /**
     * @param baseUrl Ex.: "https://api.github.com/"
     * @param fetchFn Injetável para testes
     */
    constructor(baseUrl: string, fetchFn: FetchLike = (input) => globalThis.fetch(input)) {
        super();
        this.#baseUrl = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
        this.#fetch = fetchFn;
    }

    read(path: string): Promise<unknown> {
        let request = this.#cache.get(path);
        if (!request) {
            request = this.#load(path);
            this.#cache.set(path, request);
            // Falhas não ficam em cache: permite nova tentativa.
            request.catch(() => this.#cache.delete(path));
        }
        return request;
    }

    async #load(path: string): Promise<unknown> {
        const url = `${this.#baseUrl}${path}`;
        let response: Awaited<ReturnType<FetchLike>>;
        try {
            response = await this.#fetch(url);
        } catch (cause) {
            throw new DataAccessError(`Falha de rede ao carregar ${url}`, { cause, path });
        }
        if (!response.ok) {
            throw new DataAccessError(`HTTP ${response.status} ao carregar ${url}`, { path });
        }
        try {
            return await response.json();
        } catch (cause) {
            throw new DataAccessError(`JSON inválido em ${url}`, { cause, path });
        }
    }
}
