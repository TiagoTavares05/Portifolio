import { Component } from "../Component";
import type { SoundEngine } from "../audio/SoundEngine";
import type { Translator } from "../../bll/I18nService";
import {
    NOTE_FREQUENCIES,
    SONGS,
    SongRecognizer,
    isOcarinaNote,
    noteFromKey,
    type OcarinaNote,
    type Song,
} from "../../bll/OcarinaSongbook";

const NOTE_GLYPHS: Readonly<Record<OcarinaNote, string>> = { A: "A", up: "▲", down: "▼", left: "◀", right: "▶" };

/**
 * UI — Ocarina flutuante (easter egg). Toque as notas com os botões ou com setas + A
 * enquanto o painel está aberto; ao completar uma canção do livro, `onSong` é chamado.
 */
export class OcarinaPanel extends Component {
    readonly #sound: SoundEngine;
    readonly #i18n: Translator;
    readonly #onSong: (song: Song) => void;
    readonly #recognizer = new SongRecognizer();
    readonly #toggle: HTMLButtonElement | null;
    readonly #panel: HTMLElement | null;
    readonly #staff: HTMLElement | null;
    readonly #status: HTMLElement | null;

    constructor(
        root: Element | null,
        { sound, i18n, onSong }: { sound: SoundEngine; i18n: Translator; onSong: (song: Song) => void }
    ) {
        super(root);
        this.#sound = sound;
        this.#i18n = i18n;
        this.#onSong = onSong;
        this.#toggle = this.$<HTMLButtonElement>(".ocarina-toggle");
        this.#panel = this.$(".ocarina-panel");
        this.#staff = this.$(".ocarina-staff");
        this.#status = this.$(".ocarina-status");
    }

    get isOpen(): boolean {
        return Boolean(this.#panel && !this.#panel.hidden);
    }

    override mount(): this {
        if (!this.#toggle || !this.#panel) return this;
        this.root.hidden = false;
        this.listen(this.#toggle, "click", () => this.setOpen(!this.isOpen));
        this.listen(this.$(".ocarina-close"), "click", () => this.setOpen(false));
        for (const button of this.$$<HTMLButtonElement>("[data-note]")) {
            this.listen(button, "click", () => {
                const note = button.dataset.note;
                if (isOcarinaNote(note)) this.play(note);
            });
        }
        this.listen(this.root.ownerDocument, "keydown", (event) => this.#onKey(event as KeyboardEvent));
        this.addCleanup(this.#i18n.onChange(() => this.#renderSongbook()));
        this.#renderSongbook();
        return this;
    }

    setOpen(open: boolean): void {
        if (!this.#panel || !this.#toggle) return;
        this.#panel.hidden = !open;
        this.#toggle.setAttribute("aria-expanded", String(open));
        this.root.classList.toggle("is-open", open);
        if (open) this.$<HTMLButtonElement>("[data-note='A']")?.focus();
        else {
            this.#recognizer.clear();
            this.#renderStaff();
            this.#toggle.focus();
        }
    }

    play(note: OcarinaNote): void {
        this.#sound.ocarina(NOTE_FREQUENCIES[note]);
        this.#flash(note);
        const song = this.#recognizer.push(note);
        this.#renderStaff(song ? [] : this.#recognizer.played);
        if (song) {
            this.#setStatus(this.#i18n.t("ocarina.learned", { song: this.#i18n.t(`ocarina.songs.${song.id}.name`) }));
            this.root.classList.remove("is-song");
            void this.root.getBoundingClientRect();
            this.root.classList.add("is-song");
            this.#onSong(song);
        }
    }

    #onKey(event: KeyboardEvent): void {
        if (!this.isOpen || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "Escape") {
            this.setOpen(false);
            return;
        }
        const target = event.target as HTMLElement | null;
        if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
        const note = noteFromKey(event.key);
        if (!note) return;
        event.preventDefault(); // setas não rolam a página enquanto a ocarina está aberta
        this.play(note);
    }

    #flash(note: OcarinaNote): void {
        const button = this.$(`[data-note='${note}']`);
        button?.classList.remove("is-hit");
        void button?.getBoundingClientRect();
        button?.classList.add("is-hit");
    }

    #renderStaff(notes: readonly OcarinaNote[] = this.#recognizer.played): void {
        if (!this.#staff) return;
        const doc = this.root.ownerDocument;
        this.#staff.replaceChildren(
            ...notes.map((note) => {
                const item = doc.createElement("li");
                item.className = `ocarina-note ocarina-note--${note}`;
                item.textContent = NOTE_GLYPHS[note];
                return item;
            })
        );
    }

    #renderSongbook(): void {
        const list = this.$(".ocarina-songbook-list");
        if (!list) return;
        const doc = this.root.ownerDocument;
        list.replaceChildren(
            ...SONGS.map((song) => {
                const item = doc.createElement("li");
                const name = doc.createElement("strong");
                name.textContent = this.#i18n.t(`ocarina.songs.${song.id}.name`);
                const notes = doc.createElement("span");
                notes.className = "ocarina-songbook-notes";
                notes.textContent = song.notes.map((n) => NOTE_GLYPHS[n]).join(" ");
                const effect = doc.createElement("small");
                effect.textContent = this.#i18n.t(`ocarina.songs.${song.id}.effect`);
                item.append(name, notes, effect);
                return item;
            })
        );
    }

    #setStatus(text: string): void {
        if (this.#status) this.#status.textContent = text;
    }
}
