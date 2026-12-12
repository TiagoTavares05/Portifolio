/**
 * BLL — Relógio dos "três dias" do modo Lua (homenagem a Majora's Mask).
 * O tempo do jogo corre mais rápido que o real: com a escala padrão (80x),
 * as 72 horas passam em 54 minutos de verdade — e depois o ciclo recomeça.
 */
export const CYCLE_HOURS = 72;
const HOUR_MS = 3_600_000;
const CYCLE_MS = CYCLE_HOURS * HOUR_MS;

export interface MoonTime {
    /** Dia do ciclo: 1, 2 ou 3. */
    readonly day: 1 | 2 | 3;
    /** Horas inteiras restantes (0–71). */
    readonly hoursLeft: number;
    /** Minutos restantes dentro da hora (0–59). */
    readonly minutesLeft: number;
    /** Fração do ciclo já percorrida (0–1): usada para a Lua "descer". */
    readonly progress: number;
    /** "71:59" */
    readonly label: string;
}

export class MoonClock {
    readonly #startedAt: number;
    readonly #scale: number;

    constructor({ startedAt = Date.now(), scale = 80 }: { startedAt?: number; scale?: number } = {}) {
        if (!(scale > 0)) throw new RangeError("MoonClock: escala deve ser positiva.");
        this.#startedAt = startedAt;
        this.#scale = scale;
    }

    at(now: number = Date.now()): MoonTime {
        const elapsedGame = Math.max(0, now - this.#startedAt) * this.#scale;
        const inCycle = elapsedGame % CYCLE_MS;
        const remaining = CYCLE_MS - inCycle;
        const totalMinutesLeft = Math.max(0, Math.ceil(remaining / 60_000) - 1);
        const hoursLeft = Math.floor(totalMinutesLeft / 60);
        const minutesLeft = totalMinutesLeft % 60;
        const day = (Math.min(2, Math.floor(inCycle / (24 * HOUR_MS))) + 1) as 1 | 2 | 3;
        return {
            day,
            hoursLeft,
            minutesLeft,
            progress: inCycle / CYCLE_MS,
            label: `${String(hoursLeft).padStart(2, "0")}:${String(minutesLeft).padStart(2, "0")}`,
        };
    }
}
