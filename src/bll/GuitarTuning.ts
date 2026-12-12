/** BLL — Afinação padrão da guitarra (usada no power chord do "bis") (padrão E, da 6ª para a 1ª corda) e utilidades de nota. */
export const STANDARD_TUNING = Object.freeze([
    { name: "E2", frequency: 82.41 },
    { name: "A2", frequency: 110.0 },
    { name: "D3", frequency: 146.83 },
    { name: "G3", frequency: 196.0 },
    { name: "B3", frequency: 246.94 },
    { name: "E4", frequency: 329.63 },
] as const);

/** Frequência de uma corda pressionada na casa `fret` (temperamento igual). */
export function frettedFrequency(openFrequency: number, fret: number): number {
    if (!Number.isFinite(fret) || fret < 0 || fret > 24) throw new RangeError("Casa inválida (0–24).");
    return openFrequency * 2 ** (fret / 12);
}

/** Power chord (tônica + quinta + oitava) — o acorde mais metal que existe. */
export function powerChord(rootFrequency: number): [number, number, number] {
    return [rootFrequency, frettedFrequency(rootFrequency, 7), rootFrequency * 2];
}
