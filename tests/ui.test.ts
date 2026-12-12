// @vitest-environment happy-dom
import { test, describe } from "vitest";
import assert from "node:assert/strict";

import { renderRichText, tokenize, decodeEntities } from "../src/ui/richText";
import { DomTranslator } from "../src/ui/DomTranslator";
import { Language } from "../src/models/Language";
import type { Translator } from "../src/bll/I18nService";

function fakeI18n(dict: Record<string, string>): Translator {
    return {
        language: Language.PT,
        isReady: true,
        has: (k) => k in dict,
        t: (k) => dict[k] ?? k,
        list: () => [],
        onChange: () => () => undefined,
    };
}

describe("renderRichText (sem innerHTML)", () => {
    test("mantém <strong>/<code> e decodifica entidades", () => {
        const el = document.createElement("p");
        renderRichText(el, "Olá <strong>Tiago</strong> &amp; <code>x</code>");
        assert.equal(el.querySelector("strong")?.textContent, "Tiago");
        assert.equal(el.querySelector("code")?.textContent, "x");
        assert.equal(el.textContent, "Olá Tiago & x");
    });

    test("tags perigosas viram texto literal, nunca elementos", () => {
        const el = document.createElement("p");
        renderRichText(el, '<img src=x onerror="alert(1)"><script>alert(1)</script><strong>ok</strong>');
        assert.equal(el.querySelector("img, script"), null);
        assert.equal(el.querySelector("strong")?.textContent, "ok");
        assert.ok(el.textContent?.includes("<script>"));
    });

    test("entidade escapada não vira tag", () => {
        const el = document.createElement("p");
        renderRichText(el, "&lt;script&gt;alert(1)&lt;/script&gt;");
        assert.equal(el.querySelector("script"), null);
        assert.equal(el.textContent, "<script>alert(1)</script>");
    });

    test("tokenizer e entidades", () => {
        assert.deepEqual(tokenize("a<br>b").map((t) => t.type), ["text", "void", "text"]);
        assert.equal(decodeEntities("&quot;&#39;&lt;"), "\"'<");
    });
});

describe("DomTranslator", () => {
    test("traduz texto, texto rico e só atributos seguros", () => {
        document.body.replaceChildren();
        const wrap = document.createElement("div");
        const title = document.createElement("span");
        title.dataset.i18n = "a";
        const rich = document.createElement("p");
        rich.dataset.i18nHtml = "b";
        const link = document.createElement("a");
        link.dataset.i18nAttr = "href:evil;title:t";
        link.setAttribute("href", "#ok");
        wrap.append(title, rich, link);
        document.body.append(wrap);

        new DomTranslator(document, fakeI18n({ a: "<b>x</b>", b: "<strong>y</strong>", evil: "javascript:alert(1)", t: "Título" })).apply();

        assert.equal(title.textContent, "<b>x</b>");
        assert.equal(rich.querySelector("strong")?.textContent, "y");
        assert.equal(link.getAttribute("href"), "#ok", "href nunca vem do dicionário");
        assert.equal(link.title, "Título");
        assert.equal(document.documentElement.lang, "pt-BR");
    });
});
