import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { ContactMessage } from "../js/models/ContactMessage.js";
import { Language } from "../js/models/Language.js";
import { ContactService } from "../js/bll/ContactService.js";
import { ChatService } from "../js/bll/ChatService.js";
import { CyclicSequence } from "../js/bll/CyclicSequence.js";
import { I18nService } from "../js/bll/I18nService.js";
import { PlaybackSimulator } from "../js/bll/PlaybackSimulator.js";
import { interpolate } from "../js/bll/template.js";

describe("ContactMessage", () => {
    test("normaliza espaços e é válida com nome e mensagem", () => {
        const msg = new ContactMessage({ name: "  Maria   Silva ", message: "  Olá!  " });
        assert.equal(msg.name, "Maria Silva");
        assert.equal(msg.message, "Olá!");
        assert.equal(msg.isValid, true);
    });

    test("aponta campos obrigatórios vazios", () => {
        const errors = new ContactMessage({ name: "   ", message: "" }).validate();
        assert.deepEqual(errors, [ContactMessage.Errors.NAME_REQUIRED, ContactMessage.Errors.MESSAGE_REQUIRED]);
    });

    test("aponta textos acima do limite", () => {
        const errors = new ContactMessage({
            name: "a".repeat(ContactMessage.NAME_MAX_LENGTH + 1),
            message: "b".repeat(ContactMessage.MESSAGE_MAX_LENGTH + 1),
        }).validate();
        assert.deepEqual(errors, [ContactMessage.Errors.NAME_TOO_LONG, ContactMessage.Errors.MESSAGE_TOO_LONG]);
    });
});

describe("ContactService", () => {
    const service = new ContactService({ phoneNumber: "+55 (13) 99165-5339" });

    test("monta link do WhatsApp com texto codificado", () => {
        const result = service.prepare({ name: "Ana", message: "Vamos conversar? 100%" }, "Olá! Me chamo {name}. {message}");
        assert.equal(result.ok, true);
        const url = new URL(result.url);
        assert.equal(url.origin + url.pathname, "https://wa.me/5513991655339");
        assert.equal(url.searchParams.get("text"), "Olá! Me chamo Ana. Vamos conversar? 100%");
    });

    test("não monta link quando a mensagem é inválida", () => {
        const result = service.prepare({ name: "", message: "oi" }, "{name} {message}");
        assert.deepEqual(result, { ok: false, errors: [ContactMessage.Errors.NAME_REQUIRED] });
    });

    test("rejeita número de telefone inválido", () => {
        assert.throws(() => new ContactService({ phoneNumber: "123" }), RangeError);
        assert.throws(() => new ContactService({}), RangeError);
    });
});

describe("Language", () => {
    test("converte códigos de locale", () => {
        assert.equal(Language.from("en-US"), Language.EN);
        assert.equal(Language.from("PT_br"), Language.PT);
        assert.equal(Language.from("fr"), null);
        assert.equal(Language.from(null), null);
    });

    test("alterna em ciclo", () => {
        assert.equal(Language.PT.next(), Language.EN);
        assert.equal(Language.EN.next(), Language.PT);
    });
});

describe("CyclicSequence", () => {
    test("percorre e volta ao início", () => {
        const seq = new CyclicSequence(["a", "b"]);
        assert.deepEqual([seq.next(), seq.next(), seq.next()], ["a", "b", "a"]);
    });

    test("lista vazia devolve undefined e reset troca os itens", () => {
        const seq = new CyclicSequence();
        assert.equal(seq.next(), undefined);
        seq.reset(["x"]);
        assert.equal(seq.next(), "x");
    });
});

describe("PlaybackSimulator", () => {
    test("pausa sem avançar e avança ao voltar a tocar", () => {
        const playback = new PlaybackSimulator({ initialProgress: 45, durationSeconds: 225 });
        assert.equal(playback.currentTime, "01:41");
        assert.equal(playback.toggle(), false);
        assert.equal(playback.progress, 45);
        assert.equal(playback.toggle(), true);
        assert.equal(playback.progress, 70);
        assert.equal(playback.duration, "03:45");
    });
});

describe("interpolate", () => {
    test("substitui marcadores conhecidos e preserva os desconhecidos", () => {
        assert.equal(interpolate("{a}-{b}", { a: 1 }), "1-{b}");
    });
});

describe("I18nService", () => {
    const dictionaries = {
        pt: { hello: "Olá {name}", only: { pt: "só pt" }, list: ["um", "dois"] },
        en: { hello: "Hello {name}", list: ["one", "two"] },
    };

    function createService({ saved = null, navigatorLanguages = [] } = {}) {
        const preferences = {
            value: saved,
            getLanguage() {
                return this.value;
            },
            saveLanguage(code) {
                this.value = code;
                return true;
            },
        };
        const repository = {
            async getDictionary(code) {
                if (!dictionaries[code]) throw new Error(`sem ${code}`);
                return dictionaries[code];
            },
        };
        return { service: new I18nService({ repository, preferences, navigatorLanguages }), preferences };
    }

    test("prioriza preferência salva, depois navegador, depois padrão", () => {
        assert.equal(createService({ saved: "en", navigatorLanguages: ["pt-BR"] }).service.resolveInitialLanguage(), Language.EN);
        assert.equal(createService({ navigatorLanguages: ["fr-FR", "en-GB"] }).service.resolveInitialLanguage(), Language.EN);
        assert.equal(createService({ navigatorLanguages: ["fr-FR"] }).service.resolveInitialLanguage(), Language.PT);
    });

    test("traduz com parâmetros, listas e fallback para PT", async () => {
        const { service } = createService({ saved: "en" });
        await service.init();
        assert.equal(service.t("hello", { name: "Ana" }), "Hello Ana");
        assert.deepEqual(service.list("list"), ["one", "two"]);
        assert.equal(service.t("only.pt"), "só pt");
        assert.equal(service.t("missing.key"), "missing.key");
        assert.equal(service.has("missing.key"), false);
    });

    test("toggle troca idioma, persiste e notifica ouvintes", async () => {
        const { service, preferences } = createService();
        await service.init();
        const seen = [];
        const unsubscribe = service.onChange((language) => seen.push(language.code));

        await service.toggle();
        assert.equal(service.language, Language.EN);
        assert.equal(preferences.value, "en");

        unsubscribe();
        await service.toggle();
        assert.deepEqual(seen, ["en"]);
    });
});


describe("ChatService", () => {
    const reply = (status, body) => async () => ({ ok: status < 400, status, json: async () => body });

    test("valida mensagem vazia e longa sem chamar a API", async () => {
        let calls = 0;
        const service = new ChatService({ fetchImpl: async () => (calls++, null) });
        assert.deepEqual(await service.ask("   "), { ok: false, error: ChatService.Errors.EMPTY });
        assert.deepEqual(await service.ask("a".repeat(ChatService.MAX_MESSAGE_LENGTH + 1)), {
            ok: false,
            error: ChatService.Errors.TOO_LONG,
        });
        assert.equal(calls, 0);
    });

    test("envia histórico com assinatura e guarda a resposta", async () => {
        const bodies = [];
        const service = new ChatService({
            fetchImpl: async (url, init) => {
                assert.equal(url, "/api/chat");
                assert.equal(init.headers["Content-Type"], "application/json");
                bodies.push(JSON.parse(init.body));
                return { ok: true, status: 200, json: async () => ({ reply: `r${bodies.length}`, sig: `s${bodies.length}` }) };
            },
        });
        assert.deepEqual(await service.ask(" Oi "), { ok: true, reply: "r1" });
        await service.ask("De novo");
        assert.deepEqual(bodies[0], { message: "Oi", history: [], lang: "pt" });
        assert.deepEqual(bodies[1].history, [
            { role: "user", text: "Oi" },
            { role: "model", text: "r1", sig: "s1" },
        ]);
        assert.deepEqual(service.history.at(-1), { role: "model", text: "r2" });
    });

    test("repassa o código de erro do servidor e não grava no histórico", async () => {
        const service = new ChatService({ fetchImpl: reply(429, { error: "rate_limited" }) });
        assert.deepEqual(await service.ask("Oi"), { ok: false, error: "rate_limited" });
        assert.deepEqual(service.history, []);
    });

    test("falha de rede vira erro 'network'", async () => {
        const service = new ChatService({
            sleep: async () => {},
            fetchImpl: async () => {
                throw new TypeError("offline");
            },
        });
        assert.deepEqual(await service.ask("Oi"), { ok: false, error: ChatService.Errors.NETWORK });
        assert.equal(service.isBusy, false);
    });

    test("limita o histórico enviado", async () => {
        let last;
        const service = new ChatService({
            fetchImpl: async (_url, init) => {
                last = JSON.parse(init.body);
                return { ok: true, status: 200, json: async () => ({ reply: "ok", sig: "x" }) };
            },
        });
        for (let i = 0; i < 10; i++) await service.ask(`q${i}`);
        assert.equal(last.history.length, ChatService.MAX_HISTORY);
    });
    test("repete uma vez quando a rede oscila", async () => {
        let calls = 0;
        const waits = [];
        const service = new ChatService({
            sleep: async (ms) => waits.push(ms),
            fetchImpl: async () => {
                if (calls++ === 0) throw new TypeError("oscilou");
                return { ok: true, status: 200, json: async () => ({ reply: "ok", sig: "s" }) };
            },
        });
        assert.deepEqual(await service.ask("Oi"), { ok: true, reply: "ok" });
        assert.equal(calls, 2);
        assert.deepEqual(waits, [ChatService.NETWORK_RETRY_DELAY_MS]);
    });

    test("desiste depois do tempo limite com erro de timeout", async () => {
        const service = new ChatService({
            timeoutMs: 10,
            fetchImpl: (_url, init) =>
                new Promise((_resolve, reject) =>
                    init.signal.addEventListener("abort", () => reject(Object.assign(new Error("x"), { name: "AbortError" }))),
                ),
        });
        assert.deepEqual(await service.ask("Oi"), { ok: false, error: ChatService.Errors.TIMEOUT });
        assert.equal(service.isBusy, false);
    });

    test("histórico rejeitado: recomeça a conversa e pergunta de novo", async () => {
        const bodies = [];
        const service = new ChatService({
            fetchImpl: async (_url, init) => {
                const body = JSON.parse(init.body);
                bodies.push(body);
                if (bodies.length === 2 && body.history.length) {
                    return { ok: false, status: 400, json: async () => ({ error: "invalid_history" }) };
                }
                return { ok: true, status: 200, json: async () => ({ reply: "r" + bodies.length, sig: "s" }) };
            },
        });
        await service.ask("primeira");
        assert.deepEqual(await service.ask("segunda"), { ok: true, reply: "r3" });
        assert.deepEqual(bodies[2].history, []);
        assert.deepEqual(service.history.map((t) => t.text), ["segunda", "r3"]);
    });

    test("todo erro vira uma mensagem conhecida, mesmo sem JSON", async () => {
        const cases = [
            [500, { error: "internal" }, "unknown"],
            [502, { error: "empty_reply" }, "busy"],
            [503, { error: "busy" }, "busy"],
            [503, { error: "unavailable" }, "unavailable"],
            [504, null, "timeout"],
            [429, null, "rate_limited"],
            [404, null, "unavailable"],
            [403, { error: "forbidden_origin" }, "unknown"],
            [200, { reply: "" }, "unknown"],
        ];
        for (const [status, body, expected] of cases) {
            const service = new ChatService({
                fetchImpl: async () => ({
                    ok: status < 400,
                    status,
                    json: async () => {
                        if (body === null) throw new SyntaxError("html");
                        return body;
                    },
                }),
            });
            assert.deepEqual(await service.ask("Oi"), { ok: false, error: expected }, `status ${status}`);
        }
    });
    test("envia o idioma do site para o agente responder nele", async () => {
        const sent = [];
        let lang = "en";
        const service = new ChatService({
            getLanguage: () => lang,
            fetchImpl: async (_url, init) => {
                sent.push(JSON.parse(init.body).lang);
                return { ok: true, status: 200, json: async () => ({ reply: "ok", sig: "s" }) };
            },
        });
        await service.ask("Hi");
        lang = "pt";
        await service.ask("Oi");
        lang = "xx";
        await service.ask("Oi");
        assert.deepEqual(sent, ["en", "pt", "pt"]);
    });
});
