import { test, describe } from "vitest";
import assert from "node:assert/strict";

import { SONGS, SongRecognizer, noteFromKey, isOcarinaNote, NOTE_FREQUENCIES, OCARINA_NOTES } from "../src/bll/OcarinaSongbook";
import { MoonClock, CYCLE_HOURS } from "../src/bll/MoonClock";
import { STANDARD_TUNING, frettedFrequency, powerChord } from "../src/bll/GuitarTuning";
import { PreferencesRepository } from "../src/dal/PreferencesRepository";

describe("OcarinaSongbook", () => {
    test("reconhece a canção pelo fim da sequência, mesmo com notas erradas antes", () => {
        const recognizer = new SongRecognizer();
        const moon = SONGS.find((s) => s.id === "moon");
        assert.ok(moon);
        recognizer.push("left");
        recognizer.push("A");
        let match = null;
        for (const note of moon.notes) match = recognizer.push(note);
        assert.equal(match?.id, "moon");
        assert.deepEqual(recognizer.played, [], "buffer é limpo após reconhecer");
    });

    test("sequência incompleta não dispara nada", () => {
        const recognizer = new SongRecognizer();
        assert.equal(recognizer.push("up"), null);
        assert.equal(recognizer.push("up"), null);
        assert.deepEqual(recognizer.played, ["up", "up"]);
    });

    test("nenhuma canção é sufixo de outra (senão uma esconderia a outra)", () => {
        for (const a of SONGS) {
            for (const b of SONGS) {
                if (a === b) continue;
                const tail = b.notes.slice(-a.notes.length).join(",");
                assert.notEqual(tail, a.notes.join(","), `${a.id} é sufixo de ${b.id}`);
            }
        }
    });

    test("teclado: setas e A viram notas; o resto é ignorado", () => {
        assert.equal(noteFromKey("ArrowUp"), "up");
        assert.equal(noteFromKey("a"), "A");
        assert.equal(noteFromKey("x"), null);
        assert.equal(isOcarinaNote("left"), true);
        assert.equal(isOcarinaNote("C"), false);
    });

    test("cada nota tem frequência distinta", () => {
        const freqs = OCARINA_NOTES.map((n) => NOTE_FREQUENCIES[n]);
        assert.equal(new Set(freqs).size, OCARINA_NOTES.length);
    });
});

describe("MoonClock", () => {
    test("começa no Dia 1 com 71:59 restantes", () => {
        const clock = new MoonClock({ startedAt: 0, scale: 1 });
        const t = clock.at(0);
        assert.equal(t.day, 1);
        assert.equal(t.label, "71:59");
        assert.equal(t.progress, 0);
    });

    test("avança de dia e chega ao fim do ciclo", () => {
        const clock = new MoonClock({ startedAt: 0, scale: 1 });
        const hour = 3_600_000;
        assert.equal(clock.at(25 * hour).day, 2);
        assert.equal(clock.at(49 * hour).day, 3);
        const end = clock.at(CYCLE_HOURS * hour - 30_000);
        assert.equal(end.day, 3);
        assert.equal(end.label, "00:00");
        assert.equal(clock.at(CYCLE_HOURS * hour).day, 1, "o ciclo recomeça");
    });

    test("escala acelera o tempo (80x: 72h em 54 min)", () => {
        const clock = new MoonClock({ startedAt: 0, scale: 80 });
        assert.equal(clock.at(27 * 60_000).day, 2);
        assert.throws(() => new MoonClock({ scale: 0 }), RangeError);
    });
});

describe("GuitarTuning", () => {
    test("afinação padrão E e casa 12 = oitava", () => {
        assert.deepEqual(STANDARD_TUNING.map((s) => s.name), ["E2", "A2", "D3", "G3", "B3", "E4"]);
        assert.ok(Math.abs(frettedFrequency(110, 12) - 220) < 1e-9);
        assert.throws(() => frettedFrequency(110, 30), RangeError);
    });

    test("power chord = tônica, quinta e oitava", () => {
        const [root, fifth, octave] = powerChord(100);
        assert.equal(root, 100);
        assert.ok(Math.abs(fifth - 149.83) < 0.01);
        assert.equal(octave, 200);
    });
});

describe("PreferencesRepository (som)", () => {
    test("som começa desligado e a escolha é salva", () => {
        const store = new Map<string, string>();
        const repo = new PreferencesRepository(() => ({
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => void store.set(k, v),
        }));
        assert.equal(repo.getSoundEnabled(), false);
        assert.equal(repo.saveSoundEnabled(true), true);
        assert.equal(repo.getSoundEnabled(), true);
    });

    test("storage bloqueado não quebra o site", () => {
        const repo = new PreferencesRepository(() => {
            throw new Error("SecurityError");
        });
        assert.equal(repo.getSoundEnabled(), false);
        assert.equal(repo.saveSoundEnabled(true), false);
    });
});

describe("Dicionários PT/EN", () => {
    test("têm exatamente as mesmas chaves (nenhum texto fica sem tradução)", async () => {
        const pt = (await import("../src/data/i18n/pt.json")).default as Record<string, unknown>;
        const en = (await import("../src/data/i18n/en.json")).default as Record<string, unknown>;
        const keys = (node: unknown, prefix = ""): string[] =>
            node && typeof node === "object" && !Array.isArray(node)
                ? Object.entries(node).flatMap(([k, v]) => keys(v, `${prefix}${k}.`))
                : [prefix.slice(0, -1)];
        assert.deepEqual(keys(en).sort(), keys(pt).sort());
    });

    test("toda canção tem nome e efeito traduzidos", async () => {
        const pt = (await import("../src/data/i18n/pt.json")).default;
        for (const song of SONGS) {
            assert.ok(pt.ocarina.songs[song.id].name);
            assert.ok(pt.ocarina.songs[song.id].effect);
        }
    });
});
