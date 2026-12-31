import { gameState } from '../state/gameState';

// ===================== PROSEDÜREL SES (WEB AUDIO - MÖÖ & ALKIŞ) =====================
export function ensureAudio(): AudioContext | null {
    if (!gameState.soundEnabled) return null;
    try {
        if (!gameState.audioCtx) {
            const AC = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (AC) gameState.audioCtx = new AC();
        }
        if (gameState.audioCtx && gameState.audioCtx.state === 'suspended') {
            gameState.audioCtx.resume();
        }
        return gameState.audioCtx;
    } catch (e) {
        return null;
    }
}

export function playMooSound(isCalf: boolean): void {
    const ctx = ensureAudio();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const dur = isCalf ? 0.85 : 1.35;
    const baseFreq = isCalf ? (220 + Math.random() * 30) : (115 + Math.random() * 20);

    // Ana vokal osilatör (sawtooth) + gövde tınısı (triangle)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';

    osc1.frequency.setValueAtTime(baseFreq * 0.88, now);
    osc1.frequency.linearRampToValueAtTime(baseFreq * 1.12, now + dur * 0.25);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq * 0.78, now + dur);

    osc2.frequency.setValueAtTime(baseFreq * 1.76, now);
    osc2.frequency.linearRampToValueAtTime(baseFreq * 2.15, now + dur * 0.25);
    osc2.frequency.exponentialRampToValueAtTime(baseFreq * 1.52, now + dur);

    // Formant filtresi ("M-ööö" ağız açılımı)
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(isCalf ? 420 : 260, now);
    filter.frequency.linearRampToValueAtTime(isCalf ? 980 : 620, now + dur * 0.32);
    filter.frequency.exponentialRampToValueAtTime(isCalf ? 380 : 240, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isCalf ? 0.08 : 0.12, now + 0.12);
    gain.gain.setValueAtTime(isCalf ? 0.07 : 0.10, now + dur * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
}
