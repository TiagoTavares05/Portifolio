import { test, describe } from "vitest";
import assert from "node:assert/strict";

import { DataAccessError, HttpJsonDataSource, StaticDataSource } from "../src/dal/DataSource";
import { TranslationRepository } from "../src/dal/TranslationRepository";
import { SiteConfigRepository } from "../src/dal/SiteConfigRepository";

describe("StaticDataSource + repositórios", () => {
    const source = new StaticDataSource({
        "site.json": { contact: { whatsapp: "5513991655339" } },
        "i18n/pt.json": { hello: "Olá" },
    });

    test("repositórios leem pelo caminho certo", async () => {
        assert.deepEqual(await new TranslationRepository(source).getDictionary("pt"), { hello: "Olá" });
        assert.equal((await new SiteConfigRepository(source).getConfig()).contact?.whatsapp, "5513991655339");
    });

    test("caminho inexistente gera DataAccessError", async () => {
        await assert.rejects(new TranslationRepository(source).getDictionary("fr"), DataAccessError);
    });

    test("injeção inválida é bloqueada", () => {
        // @ts-expect-error — testa a proteção em tempo de execução
        assert.throws(() => new TranslationRepository({}), TypeError);
    });
});

describe("HttpJsonDataSource", () => {
    test("busca uma vez e reaproveita o cache", async () => {
        let calls = 0;
        const source = new HttpJsonDataSource("https://exemplo.test", async (url) => {
            calls++;
            assert.equal(url, "https://exemplo.test/a.json");
            return { ok: true, status: 200, json: async () => ({ a: 1 }) };
        });
        assert.deepEqual(await source.read("a.json"), { a: 1 });
        await source.read("a.json");
        assert.equal(calls, 1);
    });

    test("erro HTTP não fica em cache", async () => {
        let ok = false;
        const source = new HttpJsonDataSource("https://exemplo.test/", async () => ({
            ok,
            status: 500,
            json: async () => ({ fine: true }),
        }));
        await assert.rejects(source.read("x.json"), DataAccessError);
        ok = true;
        assert.deepEqual(await source.read("x.json"), { fine: true });
    });
});
