import { DataSource } from "./DataSource";

/** DAL — Classe base dos repositórios: recebe a fonte de dados por injeção de dependência. */
export abstract class Repository {
    readonly #source: DataSource;

    constructor(source: DataSource) {
        if (!(source instanceof DataSource)) {
            throw new TypeError(`${new.target.name}: informe uma DataSource.`);
        }
        this.#source = source;
    }

    protected read(path: string): Promise<unknown> {
        return this.#source.read(path);
    }
}
