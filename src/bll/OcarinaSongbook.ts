/**
 * BLL — Livro de canções da ocarina (easter egg em homenagem a Zelda).
 * As sequências de botões são as do jogo (Ocarina of Time); cada uma destrava um efeito do site.
 */
export const OCARINA_NOTES = ["A", "up", "down", "left", "right"] as const;
export type OcarinaNote = (typeof OCARINA_NOTES)[number];

export type SongId = "time" | "epona" | "bolero" | "lullaby";

export interface Song {
    readonly id: SongId;
    readonly notes: readonly OcarinaNote[];
}

export const SONGS: readonly Song[] = Object.freeze([
    // Song of Time: o relógio de 3 dias de Majora's Mask (lua).
    { id: "time", notes: ["right", "A", "down", "right", "A", "down"] },
    // Epona's Song: a torcida tricolor chega galopando.
    { id: "epona", notes: ["up", "left", "right", "up", "left", "right"] },
    // Bolero of Fire: palco em chamas, power chord.
    { id: "bolero", notes: ["down", "A", "down", "A", "right", "down", "right", "down"] },
    // Zelda's Lullaby: leva até Hyrule e acorda a Master Sword.
    { id: "lullaby", notes: ["left", "up", "right", "left", "up", "right"] },
]);

/** Frequências (Hz) de cada botão: escala pentatônica de Ré, como uma ocarina de 5 furos. */
export const NOTE_FREQUENCIES: Readonly<Record<OcarinaNote, number>> = Object.freeze({
    A: 293.66, // D4
    down: 349.23, // F4
    right: 440.0, // A4
    left: 493.88, // B4
    up: 587.33, // D5
});

export function isOcarinaNote(value: unknown): value is OcarinaNote {
    return typeof value === "string" && (OCARINA_NOTES as readonly string[]).includes(value);
}

/** Mapeia teclas do teclado para notas (setas + A/Enter). */
export function noteFromKey(key: string): OcarinaNote | null {
    switch (key) {
        case "ArrowUp":
            return "up";
        case "ArrowDown":
            return "down";
        case "ArrowLeft":
            return "left";
        case "ArrowRight":
            return "right";
        case "a":
        case "A":
            return "A";
        default:
            return null;
    }
}

/** Guarda as últimas notas tocadas e avisa quando o fim delas forma uma canção. */
export class SongRecognizer {
    readonly #songs: readonly Song[];
    readonly #capacity: number;
    #played: OcarinaNote[] = [];

    constructor(songs: readonly Song[] = SONGS) {
        this.#songs = songs;
        this.#capacity = Math.max(1, ...songs.map((song) => song.notes.length));
    }

    get played(): readonly OcarinaNote[] {
        return [...this.#played];
    }

    /** Registra uma nota; devolve a canção reconhecida (e limpa o buffer) ou null. */
    push(note: OcarinaNote): Song | null {
        this.#played = [...this.#played, note].slice(-this.#capacity);
        const match = this.#songs.find((song) => SongRecognizer.#endsWith(this.#played, song.notes));
        if (match) this.#played = [];
        return match ?? null;
    }

    clear(): void {
        this.#played = [];
    }

    static #endsWith(played: readonly OcarinaNote[], notes: readonly OcarinaNote[]): boolean {
        if (played.length < notes.length) return false;
        const offset = played.length - notes.length;
        return notes.every((note, i) => played[offset + i] === note);
    }
}
