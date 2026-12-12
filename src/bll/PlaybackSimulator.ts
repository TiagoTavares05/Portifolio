/** BLL — Simulação do player do card Spotify (estado de play/pause e progresso). */
export class PlaybackSimulator {
    #isPlaying: boolean;
    #progress: number;
    readonly #durationSeconds: number;

    constructor({ durationSeconds = 225, initialProgress = 45, isPlaying = true } = {}) {
        this.#durationSeconds = durationSeconds;
        this.#progress = initialProgress;
        this.#isPlaying = isPlaying;
    }

    get isPlaying(): boolean {
        return this.#isPlaying;
    }

    /** Progresso em % (10–94). */
    get progress(): number {
        return this.#progress;
    }

    get currentTime(): string {
        return PlaybackSimulator.formatTime((this.#progress / 100) * this.#durationSeconds);
    }

    get duration(): string {
        return PlaybackSimulator.formatTime(this.#durationSeconds);
    }

    /** Alterna play/pause; ao voltar a tocar, avança a faixa. */
    toggle(): boolean {
        this.#isPlaying = !this.#isPlaying;
        if (this.#isPlaying) {
            this.#progress = ((this.#progress + 15) % 85) + 10;
        }
        return this.#isPlaying;
    }

    static formatTime(totalSeconds: number): string {
        const secs = Math.max(0, Math.floor(totalSeconds));
        const m = String(Math.floor(secs / 60)).padStart(2, "0");
        const s = String(secs % 60).padStart(2, "0");
        return `${m}:${s}`;
    }
}
