import { COURSES, getCourse, type CourseDef } from '../data/courses';
import { TEAMS } from '../data/teams';
import { gameState } from '../state/gameState';
import { setStageMetrics } from '../data/constants';
import { buildRoadSpline } from '../scene/road';
import { buildWorld } from '../scene/world';
import { resetCourseChalk } from '../scene/effects';
import { spawnRaceEntities } from '../engine/race';
import { applyRacePlan } from '../engine/racePlan';
import { applyGraphicsQuality } from '../scene/graphics';

type Role = 'leader' | 'protect' | 'breakaway' | 'sprint' | 'free';
type Strategy = 'protect' | 'breakaway' | 'sprint' | 'aggressive';

const ROLE_LABEL: Record<Role, string> = {
    leader: 'Lider',
    protect: 'Koruyucu',
    breakaway: 'Kaçışçı',
    sprint: 'Sprinter',
    free: 'Serbest'
};

let selectedCourseId = 'anadolu_classic';
let strategy: Strategy = 'protect';
let roles: Record<string, Role> = {};
let sectorId: string | null = null;
let sectorMode: 'attack' | 'tempo' | null = null;

function stars(count: number): string {
    return '⭐'.repeat(count);
}

function playerRiders() {
    return TEAMS[0].riders;
}

function topStats(stats: Record<string, number>): string {
    const labels: Record<string, string> = { flat: 'DÜZ', mountain: 'DAĞ', punch: 'TEP', sprint: 'SPR', accel: 'HIZ', stamina: 'DAY', resistance: 'DİR', recovery: 'TOP', tt: 'ZK', downhill: 'İNİ' };
    return Object.entries(stats).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([key, value]) => `${labels[key]} ${value}`).join(' • ');
}

function defaultRoles(next: Strategy): Record<string, Role> {
    const riders = playerRiders();
    const nextRoles: Record<string, Role> = {};
    riders.forEach(rider => { nextRoles['anadolu_' + rider.num] = 'free'; });
    const leader = riders.find(r => r.role === 'Lider') || riders[0];
    const sprinter = riders.find(r => r.role === 'Sprinter') || riders[2];
    nextRoles['anadolu_' + leader.num] = next === 'sprint' ? 'free' : 'leader';
    nextRoles['anadolu_' + sprinter.num] = 'sprint';
    if (next === 'protect') {
        riders.filter(r => r.role === 'Domestik').forEach(r => { nextRoles['anadolu_' + r.num] = 'protect'; });
    }
    if (next === 'aggressive') {
        const escape = riders.find(r => r.role === 'Puncheur') || riders[3];
        const helper = riders.find(r => r.role === 'Domestik') || riders[4];
        nextRoles['anadolu_' + escape.num] = 'breakaway';
        nextRoles['anadolu_' + helper.num] = 'protect';
    }
    if (next === 'breakaway') {
        const escape = riders.find(r => r.role === 'Puncheur') || riders[3];
        nextRoles['anadolu_' + escape.num] = 'breakaway';
    }
    if (next === 'sprint') nextRoles['anadolu_' + sprinter.num] = 'sprint';
    return nextRoles;
}

function profileStrip(course: CourseDef): string {
    return course.sectors.map(sector => {
        const width = Math.max(8, (sector.endProgress - sector.startProgress) * 100);
        const color = sector.surface === 'pave' ? '#b45309' : sector.surface === 'gravel' ? '#d6b87a' : sector.type === 'climb' ? '#ef4444' : '#64748b';
        return `<span style="width:${width}%;background:${color}"></span>`;
    }).join('');
}

function renderBriefing(): void {
    const course = getCourse(selectedCourseId);
    const cards = document.getElementById('course-cards');
    const book = document.getElementById('roadbook-list');
    const riders = document.getElementById('tactic-riders');
    const sectors = document.getElementById('tactic-sectors');
    const note = document.getElementById('roadbook-note');
    if (!cards || !book || !riders || !sectors || !note) return;

    cards.innerHTML = COURSES.map(item => `
        <button data-course="${item.id}" class="course-card ${item.id === selectedCourseId ? 'selected' : ''}">
            <div class="flex items-center justify-between gap-2">
                <strong>${item.name}</strong>
                <span>${stars(item.difficultyStars)}</span>
            </div>
            <div class="text-[11px] text-slate-300">${item.profileTag} • ${item.distanceKm.toFixed(1)} km</div>
            <div class="text-[10px] text-sky-200">${item.forecastWind} • ${item.forecastWeather}</div>
            <div class="profile-strip">${profileStrip(item)}</div>
        </button>
    `).join('');

    book.innerHTML = course.sectors.filter(sector => sector.stars >= 2).map(sector => `
        <div class="roadbook-row">
            <div class="font-black text-amber-300">${sector.kmLabel}</div>
            <div>
                <div class="font-bold">${sector.name} <span class="text-[10px]">${stars(sector.stars)}</span></div>
                <div class="text-[10px] text-slate-300">${sector.surface === 'pave' ? 'Pavé' : sector.surface === 'gravel' ? 'Toprak' : 'Asfalt'} • ${sector.roadWidth < 8 ? 'Dar' : 'Geniş'} • %${sector.avgGrade.toFixed(1)}</div>
                <div class="text-[10px] text-slate-400">${sector.tip}</div>
            </div>
        </div>
    `).join('');
    note.textContent = course.windNote;

    riders.innerHTML = playerRiders().map(rider => {
        const id = 'anadolu_' + rider.num;
        const role = roles[id] || 'free';
        return `<div class="tactic-rider">
            <div><div class="font-bold">${rider.name}</div><div class="text-[10px] text-slate-400">${topStats(rider.stats)}</div></div>
            <button data-rider="${id}" class="role-btn">${ROLE_LABEL[role]}</button>
        </div>`;
    }).join('');

    sectors.innerHTML = course.keySectorIds.map(id => {
        const sector = course.sectors.find(item => item.id === id)!;
        return `<button data-sector="${id}" class="sector-btn ${sectorId === id ? 'selected' : ''}">${sector.name}</button>`;
    }).join('') + `
        <div class="grid grid-cols-2 gap-1.5 mt-1.5">
            <button data-mode="attack" class="sector-btn ${sectorMode === 'attack' ? 'selected' : ''}">Bu sektörde atağa kaldır</button>
            <button data-mode="tempo" class="sector-btn ${sectorMode === 'tempo' ? 'selected' : ''}">300 m önce öne çek</button>
        </div>`;

    document.querySelectorAll<HTMLButtonElement>('[data-strategy]').forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.strategy === strategy);
    });
}

function previewCourse(courseId: string): void {
    selectedCourseId = courseId;
    gameState.courseId = courseId;
    const course = getCourse(courseId);
    setStageMetrics(course.distanceKm, course.worldLength, course.komProgress, course.sprintProgress);
    buildRoadSpline();
    resetCourseChalk();
    buildWorld();
    applyGraphicsQuality();
    if (!gameState.raceLive) spawnRaceEntities();
    renderBriefing();
}

export function repeatCurrentCourse(): void {
    selectedCourseId = gameState.courseId;
    document.getElementById('finish-modal')?.classList.add('hidden');
    gameState.raceLive = false;
    gameState.raceFinished = false;
    gameState.isPaused = false;
    const pauseIcon = document.getElementById('pause-icon');
    const pauseText = document.getElementById('pause-text');
    if (pauseIcon) pauseIcon.textContent = '⏸';
    if (pauseText) pauseText.textContent = 'Duraklat';
    previewCourse(selectedCourseId);
    spawnRaceEntities();
    applyRacePlan();
    gameState.raceLive = true;
    document.getElementById('briefing')?.classList.add('hidden');
}

export function openBriefing(): void {
    gameState.raceLive = false;
    gameState.isPaused = false;
    const pauseIcon = document.getElementById('pause-icon');
    const pauseText = document.getElementById('pause-text');
    if (pauseIcon) pauseIcon.textContent = '⏸';
    if (pauseText) pauseText.textContent = 'Duraklat';
    document.getElementById('briefing')?.classList.remove('hidden');
    previewCourse(selectedCourseId);
}

export function bindBriefing(): void {
    roles = defaultRoles(strategy);
    const root = document.getElementById('briefing');
    if (!root) return;
    root.addEventListener('click', event => {
        const target = event.target as HTMLElement;
        const courseBtn = target.closest<HTMLElement>('[data-course]');
        if (courseBtn?.dataset.course) {
            sectorId = null;
            previewCourse(courseBtn.dataset.course);
            return;
        }
        const strategyBtn = target.closest<HTMLElement>('[data-strategy]');
        if (strategyBtn?.dataset.strategy) {
            strategy = strategyBtn.dataset.strategy as Strategy;
            roles = defaultRoles(strategy);
            renderBriefing();
            return;
        }
        const riderBtn = target.closest<HTMLElement>('[data-rider]');
        if (riderBtn?.dataset.rider) {
            const order: Role[] = ['leader', 'protect', 'breakaway', 'sprint', 'free'];
            const current = roles[riderBtn.dataset.rider] || 'free';
            roles[riderBtn.dataset.rider] = order[(order.indexOf(current) + 1) % order.length];
            renderBriefing();
            return;
        }
        const sectorBtn = target.closest<HTMLElement>('[data-sector]');
        if (sectorBtn?.dataset.sector) {
            sectorId = sectorBtn.dataset.sector;
            renderBriefing();
            return;
        }
        const modeBtn = target.closest<HTMLElement>('[data-mode]');
        if (modeBtn?.dataset.mode) {
            sectorMode = modeBtn.dataset.mode as 'attack' | 'tempo';
            renderBriefing();
        }
    });

    document.getElementById('btn-start-race')?.addEventListener('click', () => {
        const leaderId = Object.entries(roles).find(([, role]) => role === 'leader')?.[0] || 'anadolu_01';
        gameState.tacticPlan = { strategy, leaderId, roles: { ...roles }, sectorId, sectorMode };
        previewCourse(selectedCourseId);
        applyRacePlan();
        gameState.raceLive = true;
        document.getElementById('briefing')?.classList.add('hidden');
    });
}
