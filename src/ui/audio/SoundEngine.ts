/**
 * UI — Sons sintetizados na hora com Web Audio (nenhum arquivo de áudio, nada de terceiros).
 *  - pluck(): corda de guitarra (algoritmo Karplus–Strong), com distorção opcional.
 *  - ocarina(): nota soprada (senoide + vibrato).
 * Só toca em resposta a um clique/tecla do visitante (ocarina e "bis"): nada de som automático.
 * O AudioContext só é criado depois desse gesto, como exigem os navegadores.
 */
export class SoundEngine {
    #enabled = true;
    #context: AudioContext | null = null;
    #master: GainNode | null = null;
    #drive: WaveShaperNode | null = null;

    get enabled(): boolean {
        return this.#enabled;
    }

    get supported(): boolean {
        return typeof globalThis.AudioContext === "function";
    }

    setEnabled(enabled: boolean): void {
        this.#enabled = enabled && this.supported;
    }

    /** Corda dedilhada. `distorted` liga o "pedal" de distorção. */
    pluck(frequency: number, { distorted = false, gain = 0.5, delay = 0 } = {}): void {
        const ctx = this.#ready();
        if (!ctx || !this.#master) return;
        const duration = distorted ? 1.6 : 2.4;
        const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
        const data = buffer.getChannelData(0);
        const period = Math.max(2, Math.round(ctx.sampleRate / frequency));
        for (let i = 0; i < data.length; i++) {
            if (i < period) data[i] = Math.random() * 2 - 1;
            else data[i] = 0.996 * 0.5 * ((data[i - period] ?? 0) + (data[i - period + 1] ?? 0));
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const volume = ctx.createGain();
        volume.gain.value = gain;
        source.connect(volume);
        volume.connect(distorted ? this.#distortion(ctx) : this.#master);
        source.start(ctx.currentTime + delay);
    }

    /** Nota de ocarina (~0,45 s). */
    ocarina(frequency: number): void {
        const ctx = this.#ready();
        if (!ctx || !this.#master) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = frequency;

        const vibrato = ctx.createOscillator();
        vibrato.frequency.value = 5.5;
        const vibratoDepth = ctx.createGain();
        vibratoDepth.gain.value = frequency * 0.012;
        vibrato.connect(vibratoDepth).connect(osc.frequency);

        const envelope = ctx.createGain();
        envelope.gain.setValueAtTime(0, now);
        envelope.gain.linearRampToValueAtTime(0.35, now + 0.06);
        envelope.gain.setValueAtTime(0.35, now + 0.3);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

        osc.connect(envelope).connect(this.#master);
        osc.start(now);
        vibrato.start(now);
        osc.stop(now + 0.62);
        vibrato.stop(now + 0.62);
    }

    #ready(): AudioContext | null {
        if (!this.#enabled) return null;
        const ctx = this.#ensureContext();
        if (ctx?.state === "suspended") void ctx.resume();
        return ctx;
    }

    #ensureContext(): AudioContext | null {
        if (this.#context || !this.supported) return this.#context;
        this.#context = new AudioContext();
        this.#master = this.#context.createGain();
        this.#master.gain.value = 0.25;
        this.#master.connect(this.#context.destination);
        return this.#context;
    }

    #distortion(ctx: AudioContext): AudioNode {
        if (!this.#drive && this.#master) {
            const curve = new Float32Array(1024);
            for (let i = 0; i < curve.length; i++) {
                const x = (i / (curve.length - 1)) * 2 - 1;
                curve[i] = Math.tanh(x * 6);
            }
            this.#drive = ctx.createWaveShaper();
            this.#drive.curve = curve;
            this.#drive.oversample = "4x";
            const tone = ctx.createBiquadFilter();
            tone.type = "lowpass";
            tone.frequency.value = 3200;
            this.#drive.connect(tone).connect(this.#master);
        }
        return this.#drive ?? this.#master ?? ctx.destination;
    }
}
