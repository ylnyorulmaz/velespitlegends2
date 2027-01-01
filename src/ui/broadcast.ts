import { STAGE_KM } from '../data/constants';
import { gameState } from '../state/gameState';
import { computeRaceGroups } from '../engine/raceGroups';
import { selectCyclist } from './hud';

let lastGapPaint = 0;
let shownGaps: number[] = [];
let lastGroupHtml = '';

export function pushRadioLog(text: string): void {
    const leader = gameState.cyclists.reduce((best, c) => (!best || c.progress > best.progress ? c : best), gameState.cyclists[0]);
    const km = leader ? leader.progress * STAGE_KM : 0;
    const last = gameState.radioLog[0];
    if (last && last.text === text && performance.now() - last.at < 2500) return;
    gameState.radioLog.unshift({ km, text, at: performance.now() });
    gameState.radioLog = gameState.radioLog.slice(0, 3);
    renderRadioLog();
}

let lastRadioHtml = '';

export function renderRadioLog(): void {
    const el = document.getElementById('radio-log');
    if (!el) return;
    const now = performance.now();
    const html = gameState.radioLog.map(item => {
        const faded = now - item.at > 11000;
        return `<div class="radio-log-row ${faded ? 'faded' : ''}">${item.km.toFixed(1)} km • ${item.text}</div>`;
    }).join('');
    if (html === lastRadioHtml) return;
    lastRadioHtml = html;
    el.innerHTML = html;
}

export function updateBroadcast(): void {
    if (!gameState.raceLive) return;
    const groups = computeRaceGroups().slice(0, 4);
    const now = performance.now();
    if (now - lastGapPaint > 500 || shownGaps.length !== groups.length) {
        shownGaps = groups.map(group => group.gapSec);
        lastGapPaint = now;
    }
    const el = document.getElementById('tv-groups');
    if (el) {
        const html = groups.map((group, index) => {
            const players = group.riders.filter(c => c.team.isPlayer);
            const mark = players.length ? `<span class="text-red-400">● ${players[0].name.split(' ')[0]}${players.length > 1 ? ' +' + (players.length - 1) : ''}</span>` : '';
            const gap = index === 0 ? 'LİDER' : `+${Math.round(shownGaps[index] ?? group.gapSec)}s`;
            return `<button data-group-front="${group.front.id}" class="tv-group-row">
                <span class="font-black text-amber-300">${group.label} (${group.riders.length})</span>
                <span class="font-mono text-emerald-300">${gap}</span>
                ${mark}
            </button>`;
        }).join('');
        if (html !== lastGroupHtml) {
            el.innerHTML = html;
            lastGroupHtml = html;
        }
    }
    const badge = document.getElementById('three-km-badge');
    if (badge) badge.classList.toggle('hidden', !gameState.threeKmActive);
    renderRadioLog();
}

export function bindBroadcast(): void {
    document.getElementById('tv-groups')?.addEventListener('click', event => {
        const btn = (event.target as HTMLElement).closest<HTMLElement>('[data-group-front]');
        const rider = gameState.cyclists.find(c => c.id === btn?.dataset.groupFront);
        if (rider) selectCyclist(rider);
    });
}

export function showFlammeBanner(): void {
    const el = document.getElementById('flamme-banner');
    if (!el) return;
    el.classList.remove('hidden');
    window.setTimeout(() => el.classList.add('hidden'), 3000);
}
