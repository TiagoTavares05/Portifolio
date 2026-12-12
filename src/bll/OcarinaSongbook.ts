/**
 * BLL — Livro de canções da ocarina (easter egg em homenagem a Zelda).
 * As canções e melodias são originais deste site: só a ideia de "tocar uma sequência
 * de 5 botões para destravar algo" é uma homenagem.
 */
export const OCARINA_NOTES = ["A", "up", "down", "left", "right"] as const;
export type OcarinaNote = (typeof OCARINA_NOTES)[number];

export type SongId = "moon" | "crowd" | "rock";

export interface Song {
    readonly id: SongId;
    readonly notes: readonly OcarinaNote[];
}

export const SONGS: readonly Song[] = Object.freeze([
    { id: "moon", notes: ["up", "up", "down", "down", "A"] },
    { id: "crowd", notes: ["right", "left", "right", "left", "A"] },
    { id: "rock", notes: ["down", "left", "up", "right", "A", "A"] },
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
