import { WORLD_LENGTH } from '../data/constants';
import { gameState } from '../state/gameState';

type RadioKind = 'calm' | 'attack' | 'alert' | 'normal';

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let ambientBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let started = false;

let wheelFilter: BiquadFilterNode | null = null;
let wheelGain: GainNode | null = null;
let chainGain: GainNode | null = null;
let freehubGain: GainNode | null = null;
let windFilter: BiquadFilterNode | null = null;
let windGain: GainNode | null = null;
let rainGain: GainNode | null = null;
let wetTireGain: GainNode | null = null;
let crowdFilter: BiquadFilterNode | null = null;
let crowdGain: GainNode | null = null;
let chainLfoDepth: GainNode | null = null;

let masterVolume = 0.75;
let lastRadioAt = 0;
let lastBonkAt = 0;
let lastBellAt = 0;
let lastPhotoAt = 0;
let hidden = false;
let unlocked = false;

function audioContextCtor(): typeof AudioContext | null {
    const w = window as Window & { webkitAudioContext?: typeof AudioContext };
    return window.AudioContext || w.webkitAudioContext || null;
}

function makeNoiseBuffer(context: AudioContext, seconds: number, pink: boolean): AudioBuffer {
    const length = Math.floor(context.sampleRate * seconds);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        if (!pink) {
            data[i] = white;
            continue;
        }
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.96300 * b1 + white * 0.2965164;
        b2 = 0.57000 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    }
    return buffer;
}

function makeClickBuffer(context: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(context.sampleRate * seconds);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    const step = Math.floor(context.sampleRate * 0.038);
    for (let i = 0; i < length; i += step) {
        const clickLen = Math.floor(context.sampleRate * 0.004);
        for (let j = 0; j < clickLen && i + j < length; j++) {
            const env = 1 - j / clickLen;
            data[i + j] = (Math.random() * 2 - 1) * env * env;
        }
    }
    return buffer;
}

function loopNoise(context: AudioContext, buffer: AudioBuffer, dest: AudioNode): AudioBufferSourceNode {
    const src = context.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(dest);
    src.start();
    return src;
}

function setGain(node: GainNode | null, value: number, timeConstant = 0.08): void {
    if (!node || !ctx) return;
    node.gain.setTargetAtTime(value, ctx.currentTime, timeConstant);
}

function buildGraph(context: AudioContext): void {
    masterGain = context.createGain();
    masterGain.gain.value = gameState.soundEnabled ? masterVolume : 0;
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 12;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.18;
    masterGain.connect(compressor);
    compressor.connect(context.destination);

    ambientBus = context.createGain();
    sfxBus = context.createGain();
    ambientBus.gain.value = 1;
    sfxBus.gain.value = 1;
    ambientBus.connect(masterGain);
    sfxBus.connect(masterGain);

    const pink = makeNoiseBuffer(context, 2.5, true);
    const white = makeNoiseBuffer(context, 2.2, false);

    wheelFilter = context.createBiquadFilter();
    wheelFilter.type = 'bandpass';
    wheelFilter.frequency.value = 220;
    wheelFilter.Q.value = 0.7;
    wheelGain = context.createGain();
    wheelGain.gain.value = 0;
    loopNoise(context, pink, wheelFilter);
    wheelFilter.connect(wheelGain);
    wheelGain.connect(ambientBus);

    const chainFilter = context.createBiquadFilter();
    chainFilter.type = 'bandpass';
    chainFilter.frequency.value = 1400;
    chainFilter.Q.value = 2.4;
    chainGain = context.createGain();
    chainGain.gain.value = 0;
    loopNoise(context, white, chainFilter);
    chainFilter.connect(chainGain);
    chainGain.connect(ambientBus);
    const chainLfo = context.createOscillator();
    chainLfo.type = 'sine';
    chainLfo.frequency.value = 2.4;
    chainLfoDepth = context.createGain();
    chainLfoDepth.gain.value = 0;
    chainLfo.connect(chainLfoDepth);
    chainLfoDepth.connect(chainGain.gain);
    chainLfo.start();

    const hubFilter = context.createBiquadFilter();
    hubFilter.type = 'bandpass';
    hubFilter.frequency.value = 4200;
    hubFilter.Q.value = 6;
    freehubGain = context.createGain();
    freehubGain.gain.value = 0;
    loopNoise(context, makeClickBuffer(context, 2.4), hubFilter);
    hubFilter.connect(freehubGain);
    freehubGain.connect(ambientBus);

    windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.6;
    windGain = context.createGain();
    windGain.gain.value = 0;
    loopNoise(context, pink, windFilter);
    windFilter.connect(windGain);
    windGain.connect(ambientBus);
    const windLfo = context.createOscillator();
    windLfo.frequency.value = 0.18;
    const windLfoDepth = context.createGain();
    windLfoDepth.gain.value = 160;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windFilter.frequency);
    windLfo.start();

    const rainFilter = context.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 2800;
    rainFilter.Q.value = 0.5;
    rainGain = context.createGain();
    rainGain.gain.value = 0;
    loopNoise(context, white, rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(ambientBus);

    const tireFilter = context.createBiquadFilter();
    tireFilter.type = 'highpass';
    tireFilter.frequency.value = 1800;
    wetTireGain = context.createGain();
    wetTireGain.gain.value = 0;
    loopNoise(context, pink, tireFilter);
    tireFilter.connect(wetTireGain);
    wetTireGain.connect(ambientBus);

    crowdFilter = context.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 860;
    crowdFilter.Q.value = 0.8;
    crowdGain = context.createGain();
    crowdGain.gain.value = 0;
    loopNoise(context, pink, crowdFilter);
    crowdFilter.connect(crowdGain);
    crowdGain.connect(ambientBus);

    started = true;
}

function applyMaster(): void {
    if (!masterGain || !ctx) return;
    const silent = !gameState.soundEnabled || hidden;
    masterGain.gain.setTargetAtTime(silent ? 0 : masterVolume, ctx.currentTime, 0.08);
}

export function unlockAudio(): AudioContext | null {
    unlocked = true;
    try {
        if (!ctx) {
            const AC = audioContextCtor();
            if (!AC) return null;
            ctx = new AC();
            gameState.audioCtx = ctx;
            buildGraph(ctx);
        }
        if (ctx.state === 'suspended') void ctx.resume();
        applyMaster();
        return ctx;
    } catch {
        return null;
    }
}

export function ensureAudio(): AudioContext | null {
    if (!unlocked) return null;
    return unlockAudio();
}

export function setMasterVolume(value: number): void {
    masterVolume = Math.max(0, Math.min(1, value));
    gameState.masterVolume = masterVolume;
    applyMaster();
}

export function syncMute(): void {
    applyMaster();
}

function sfxReady(): AudioContext | null {
    const context = ensureAudio();
    if (!context || context.state !== 'running' || !sfxBus || !gameState.soundEnabled) return null;
    return context;
}

function tone(context: AudioContext, freq: number, dur: number, type: OscillatorType, gainValue: number, dest: AudioNode, slideTo?: number): void {
    const osc = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.02);
    osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
    };
}

function noiseBurst(context: AudioContext, dur: number, freq: number, gainValue: number, type: BiquadFilterType = 'bandpass'): void {
    if (!sfxBus) return;
    const buffer = makeNoiseBuffer(context, Math.max(0.08, dur), false);
    const src = context.createBufferSource();
    src.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = context.createGain();
    const now = context.currentTime;
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(sfxBus);
    src.start(now);
    src.stop(now + dur + 0.02);
    src.onended = () => {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
    };
}

export function playRadio(kind: RadioKind = 'normal'): void {
    const context = sfxReady();
    if (!context || !sfxBus) return;
    const nowMs = performance.now();
    if (nowMs - lastRadioAt < 150) return;
    lastRadioAt = nowMs;
    noiseBurst(context, 0.06, 1800, 0.05);
    const hi = kind === 'attack' ? 1680 : kind === 'calm' ? 980 : kind === 'alert' ? 1320 : 1480;
    const lo = kind === 'attack' ? 1280 : 1150;
    window.setTimeout(() => {
        const live = sfxReady();
        if (!live || !sfxBus) return;
        tone(live, lo, 0.045, 'sine', 0.045, sfxBus, hi);
        if (kind === 'alert') {
            window.setTimeout(() => {
                const again = sfxReady();
                if (again && sfxBus) tone(again, lo, 0.045, 'sine', 0.04, sfxBus, hi);
            }, 70);
        }
    }, 55);
}

export function playFlammeBell(): void {
    const context = sfxReady();
    if (!context || !sfxBus) return;
    tone(context, 880, 0.18, 'triangle', 0.06, sfxBus, 1320);
    window.setTimeout(() => {
        const live = sfxReady();
        if (live && sfxBus) tone(live, 1174, 0.22, 'sine', 0.05, sfxBus);
    }, 120);
}

export function playVictory(): void {
    const context = sfxReady();
    if (!context || !sfxBus) return;
    [523, 659, 784, 1046].forEach((freq, i) => {
        window.setTimeout(() => {
            const live = sfxReady();
            if (live && sfxBus) tone(live, freq, 0.22, i % 2 === 0 ? 'triangle' : 'sine', 0.05, sfxBus);
        }, i * 70);
    });
}

export function playGelStart(): void {
    const context = sfxReady();
    if (!context || !sfxBus) return;
    tone(context, 420, 0.16, 'triangle', 0.04, sfxBus, 760);
}

export function playGelHit(): void {
    const context = sfxReady();
    if (!context || !sfxBus) return;
    tone(context, 660, 0.18, 'sine', 0.05, sfxBus, 990);
    tone(context, 990, 0.2, 'triangle', 0.035, sfxBus);
}

export function playBottle(): void {
    const context = sfxReady();
    if (!context || !sfxBus) return;
    tone(context, 880, 0.12, 'sine', 0.04, sfxBus, 1320);
}

export function playPuncture(): void {
    const context = sfxReady();
    if (!context) return;
    noiseBurst(context, 0.45, 1800, 0.08, 'highpass');
    playRadio('alert');
}

export function playServiceDone(): void {
    const context = sfxReady();
    if (!context || !sfxBus) return;
    tone(context, 1400, 0.04, 'square', 0.03, sfxBus);
    window.setTimeout(() => {
        const live = sfxReady();
        if (live && sfxBus) tone(live, 1600, 0.04, 'square', 0.03, sfxBus);
    }, 70);
}

export function playShutter(): void {
    const context = sfxReady();
    if (!context) return;
    const nowMs = performance.now();
    if (nowMs - lastPhotoAt < 90) return;
    lastPhotoAt = nowMs;
    noiseBurst(context, 0.035, 4200, 0.045, 'highpass');
}

export function playMooSound(isCalf: boolean, pan = 0): void {
    const context = sfxReady();
    if (!context || !sfxBus) return;
    const now = context.currentTime;
    const dur = isCalf ? 0.85 : 1.35;
    const baseFreq = isCalf ? (220 + Math.random() * 30) : (115 + Math.random() * 20);

    const osc1 = context.createOscillator();
    const osc2 = context.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(baseFreq * 0.88, now);
    osc1.frequency.linearRampToValueAtTime(baseFreq * 1.12, now + dur * 0.25);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq * 0.78, now + dur);
    osc2.frequency.setValueAtTime(baseFreq * 1.76, now);
    osc2.frequency.linearRampToValueAtTime(baseFreq * 2.15, now + dur * 0.25);
    osc2.frequency.exponentialRampToValueAtTime(baseFreq * 1.52, now + dur);

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(isCalf ? 420 : 260, now);
    filter.frequency.linearRampToValueAtTime(isCalf ? 980 : 620, now + dur * 0.32);
    filter.frequency.exponentialRampToValueAtTime(isCalf ? 380 : 240, now + dur);

    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isCalf ? 0.08 : 0.12, now + 0.12);
    gain.gain.setValueAtTime(isCalf ? 0.07 : 0.10, now + dur * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const panner = context.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(sfxBus);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
    osc2.onended = () => {
        osc1.disconnect();
        osc2.disconnect();
        filter.disconnect();
        gain.disconnect();
        panner.disconnect();
    };
}

function playCowbell(pan: number): void {
    const context = sfxReady();
    if (!context || !sfxBus) return;
    const nowMs = performance.now();
    if (nowMs - lastBellAt < 1400) return;
    lastBellAt = nowMs;
    [0, 0.16, 0.32].forEach((delay, idx) => {
        window.setTimeout(() => {
            const live = sfxReady();
            if (!live || !sfxBus) return;
            const osc = live.createOscillator();
            const mod = live.createOscillator();
            const modGain = live.createGain();
            const filter = live.createBiquadFilter();
            const gain = live.createGain();
            const panner = live.createStereoPanner();
            const t = live.currentTime;
            osc.type = 'square';
            osc.frequency.value = idx === 1 ? 810 : 540;
            mod.frequency.value = 6.5;
            modGain.gain.value = 18;
            filter.type = 'bandpass';
            filter.frequency.value = idx === 1 ? 810 : 540;
            filter.Q.value = 4;
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.exponentialRampToValueAtTime(0.035, t + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
            panner.pan.value = pan;
            mod.connect(modGain);
            modGain.connect(osc.frequency);
            osc.connect(filter);
            filter.connect(gain);
            gain.connect(panner);
            panner.connect(sfxBus);
            osc.start(t);
            mod.start(t);
            osc.stop(t + 0.2);
            mod.stop(t + 0.2);
            osc.onended = () => {
                osc.disconnect();
                mod.disconnect();
                modGain.disconnect();
                filter.disconnect();
                gain.disconnect();
                panner.disconnect();
            };
        }, delay * 1000);
    });
}

function playHeartbeat(): void {
    const context = sfxReady();
    if (!context || !sfxBus) return;
    const nowMs = performance.now();
    if (nowMs - lastBonkAt < 15000) return;
    lastBonkAt = nowMs;
    tone(context, 65, 0.12, 'sine', 0.05, sfxBus);
    window.setTimeout(() => {
        const live = sfxReady();
        if (live && sfxBus) tone(live, 65, 0.14, 'sine', 0.04, sfxBus);
    }, 180);
}

export function updateSoundscape(): void {
    if (!started || !ctx || !gameState.soundEnabled) {
        setGain(ambientBus, 0);
        return;
    }
    applyMaster();
    const quiet = gameState.isPaused || hidden || gameState.raceFinished;
    setGain(ambientBus, quiet ? 0 : 1);
    if (quiet) return;

    const rider = gameState.selectedCyclist;
    if (!rider) return;
    const speed = rider.speedKmh;
    const nearby = gameState.cyclists.filter(c => Math.abs(c.progress - rider.progress) * WORLD_LENGTH < 8).length;
    const pack = Math.min(1, nearby / 10);
    const effort = rider.order === 'attack' || rider.speed > 12;

    if (wheelFilter) wheelFilter.frequency.setTargetAtTime(180 + Math.min(440, speed * 8), ctx.currentTime, 0.08);
    setGain(wheelGain, 0.015 + Math.min(0.05, speed / 900) + pack * 0.012);
    setGain(chainGain, effort ? 0.012 : 0.002);
    if (chainLfoDepth) chainLfoDepth.gain.setTargetAtTime(effort ? 0.006 : 0, ctx.currentTime, 0.08);
    setGain(freehubGain, rider.currentGrade < -0.025 && speed > 48 ? 0.012 : 0);

    const crosswind = Math.abs(Math.sin(gameState.windAngle)) > 0.6 && gameState.windSpeedKmh >= 16;
    const exposed = rider.windExposed || crosswind;
    const windBoost = (gameState.windSpeedKmh / 28) * (exposed ? 1 : 0.35);
    if (windFilter) windFilter.frequency.setTargetAtTime(exposed ? 580 : 460, ctx.currentTime, 0.08);
    setGain(windGain, 0.008 + windBoost * 0.03);
    const raining = gameState.weather === 'rain';
    setGain(rainGain, raining ? 0.03 * Math.max(0.25, gameState.weatherBlend) : 0, 1);
    setGain(wetTireGain, raining ? 0.018 * Math.max(0.25, gameState.weatherBlend) : 0, 1);

    let nearestCrowd = 999;
    for (let i = 0; i < gameState.spectators.length; i++) {
        const d = Math.abs(gameState.spectators[i].progress - rider.progress) * WORLD_LENGTH;
        if (d < nearestCrowd) nearestCrowd = d;
    }
    const crowd = nearestCrowd < 28 ? (1 - nearestCrowd / 28) : 0;
    setGain(crowdGain, crowd * 0.04);
    if (crowdFilter) crowdFilter.frequency.setTargetAtTime(700 + crowd * 400, ctx.currentTime, 0.08);

    if (rider.progress > 0.44 && rider.progress < 0.56 && crowd > 0.25) {
        playCowbell(rider.lateral >= 0 ? 0.35 : -0.35);
    }

    if (rider.greenStamina < 20 || rider.yellowEffort < 12) playHeartbeat();
}

export function bindSoundLifecycle(): void {
    document.addEventListener('visibilitychange', () => {
        hidden = document.visibilityState === 'hidden';
        applyMaster();
        if (hidden) setGain(ambientBus, 0);
    });
}

export function radioKindForMessage(msg: string): RadioKind {
    if (msg.includes('ATAK') || msg.includes('atak')) return 'attack';
    if (msg.includes('LASTİK') || msg.includes('kaydı') || msg.includes('Sıcak')) return 'alert';
    if (msg.includes('Peloton') || msg.includes('peloton') || msg.includes('koruyor')) return 'calm';
    return 'normal';
}
