import { STAGE_KM, WORLD_LENGTH, KOM_PROGRESS, INTERMEDIATE_SPRINT_PROGRESS, FINISH_PROGRESS } from '../data/constants';
import { playerInBreakaway, sprintPointsLeader } from '../engine/tactics';
import { weatherLabel } from '../engine/dynamicEvents';
import { STAT_META } from '../data/teams';
import { clamp } from '../engine/math';
import { gameState } from '../state/gameState';
import type { Cyclist } from '../scene/cyclist';
import { createRoadSample, sampleRoad } from '../scene/road';

const elevSample = createRoadSample();
const profileSampleA = createRoadSample();
const profileSampleB = createRoadSample();
const focusSample = createRoadSample();
import { getCourse } from '../data/courses';
import { getPlayerRiders, getPelotonProgress } from '../engine/orders';
import { officialFinishTime } from '../engine/raceGroups';
import { TEAMS } from '../data/teams';

// ===================== UI, EĞİM PROFİLİ & MİNİ MAP =====================
export const ORDER_SHORT = {
    conserve: 'PEL', pace: 'TMP', attack: 'ATK', breakaway: 'KAÇ',
    chase: 'KOV', bidon: 'MAT', protect: 'KOR', train: 'TRN', echelon: 'EŞL',
    mark: 'MRK'
};

export function orderLabel(c: Cyclist): string {
    if (c.breakawayRole === 'sit_on') return 'BEK';
    return (ORDER_SHORT as Record<string, string>)[c.order] || 'PEL';
}

export function buildRosterDOM(): void {
    const list = document.getElementById('roster-list');
    if (!list) return;
    list.innerHTML = '';
    const players = getPlayerRiders();
    players.forEach((c, idx) => {
        const card = document.createElement('div');
        card.id = 'card-' + c.id;
        card.className = 'rider-card rounded-xl py-1 px-1.5 border border-white/10 bg-white/5 hover:bg-white/10';
        card.innerHTML = `
            <div class="flex items-center justify-between text-[11px] mb-0.5">
                <div class="flex items-center gap-1.5 truncate">
                    <span id="rk-${c.id}" class="text-[10px] font-black text-amber-300 w-5">#${c.rank}</span>
                    <span class="font-bold text-white truncate">${c.name}</span>
                    <span class="text-[9px] text-slate-400">(${c.role.slice(0, 3)})</span>
                    <span id="warn-${c.id}" class="hidden text-[10px]" title="Kritik Enerji / Matara">⚠️</span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    <span id="bt-${c.id}" class="text-[9px] text-sky-300 font-bold">2🍾</span>
                    <span id="gl-${c.id}" class="text-[9px] text-lime-300 font-bold">2⚡</span>
                    <span id="od-${c.id}" class="text-[9px] font-black px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">PEL</span>
                </div>
            </div>
            <div class="grid grid-cols-3 gap-1">
                <div class="h-1 bg-slate-800 rounded-full overflow-hidden"><div id="bg-${c.id}" class="h-full bg-emerald-400" style="width:100%"></div></div>
                <div class="h-1 bg-slate-800 rounded-full overflow-hidden"><div id="by-${c.id}" class="h-full bg-amber-400" style="width:100%"></div></div>
                <div class="h-1 bg-slate-800 rounded-full overflow-hidden"><div id="br-${c.id}" class="h-full bg-rose-500" style="width:100%"></div></div>
            </div>
        `;
        card.addEventListener('click', () => selectCyclist(c));
        list.appendChild(card);
    });
}

export function selectCyclist(c: Cyclist): void {
    gameState.selectedCyclist = c;
    gameState.followTeamCar = false;
    updateCommandButtonsUI();
    renderStatsGrid(c);
    updateHUD();
}

export function renderStatsGrid(c: Cyclist | null): void {
    const grid = document.getElementById('focus-stats-grid');
    if (!grid || !c) return;
    grid.innerHTML = '';
    STAT_META.forEach(m => {
        const val = c.stats[m.key as keyof typeof c.stats];
        const col = val >= 88 ? 'text-amber-300 border-amber-400/40 bg-amber-500/10'
                  : val >= 80 ? 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10'
                  : 'text-slate-200 border-white/10 bg-white/5';
        const box = document.createElement('div');
        box.title = `${m.full}: ${val}/99`;
        box.className = `rounded-lg p-1 border ${col}`;
        box.innerHTML = `<div class="text-[8px] font-bold opacity-80">${m.short}</div><div class="text-[11px] font-black">${val}</div>`;
        grid.appendChild(box);
    });
}

export function updateCommandButtonsUI(): void {
    const ids = ['conserve', 'pace', 'attack', 'breakaway', 'chase', 'bidon', 'protect', 'train', 'echelon'];
    ids.forEach(id => {
        const btn = document.getElementById('cmd-' + id);
        if (btn) btn.classList.remove('cmd-active');
    });

    if (gameState.selectedCyclist && gameState.selectedCyclist.team.isPlayer) {
        const activeBtn = document.getElementById('cmd-' + gameState.selectedCyclist.order);
        if (activeBtn) activeBtn.classList.add('cmd-active');
    }
    if (gameState.playerTrainActive) {
        const tb = document.getElementById('cmd-train');
        if (tb) tb.classList.add('cmd-active');
    }
    if (gameState.playerEchelonActive) {
        const eb = document.getElementById('cmd-echelon');
        if (eb) eb.classList.add('cmd-active');
    }
    const carBtn = document.getElementById('btn-car-cam');
    if (carBtn) carBtn.classList.toggle('cmd-active', gameState.followTeamCar);

    const inBreak = playerInBreakaway();
    const relayBtn = document.getElementById('cmd-relay');
    const sitBtn = document.getElementById('cmd-sit-on');
    if (relayBtn) {
        relayBtn.classList.toggle('opacity-50', !inBreak);
        relayBtn.classList.toggle('cmd-active', inBreak && gameState.selectedCyclist?.breakawayRole !== 'sit_on');
    }
    if (sitBtn) {
        sitBtn.classList.toggle('opacity-50', !inBreak);
        sitBtn.classList.toggle('cmd-active', inBreak && gameState.selectedCyclist?.breakawayRole === 'sit_on');
    }
    const gelBtn = document.getElementById('cmd-gel');
    const gelLabel = document.getElementById('gel-btn-label');
    const selected = gameState.selectedCyclist;
    if (gelLabel && selected) {
        gelLabel.textContent = selected.gelDigestTimer > 0
            ? `⏳ ${Math.ceil(selected.gelDigestTimer)}s`
            : `Jel (${selected.gels})`;
    }
    if (gelBtn && selected) {
        gelBtn.classList.toggle('cmd-active', selected.gelDigestTimer > 0 || selected.gelBoostTimer > 0);
        gelBtn.classList.toggle('opacity-50', selected.gels <= 0 && selected.gelDigestTimer <= 0);
    }
}

function setText(id: string, value: string): void {
    const el = document.getElementById(id);
    if (el && el.textContent !== value) el.textContent = value;
}

export function updateHUD(): void {
    if (!gameState.selectedCyclist) return;

    const leader = gameState.cyclists.reduce((best, c) => (c.progress > best.progress ? c : best), gameState.cyclists[0]);
    const distKm = leader.progress * STAGE_KM;
    setText('hud-dist', distKm.toFixed(2));
    const total = document.getElementById('hud-total');
    if (total) total.textContent = '/ ' + STAGE_KM.toFixed(2) + ' km';
    const mapKm = document.getElementById('map-km');
    if (mapKm) mapKm.textContent = STAGE_KM.toFixed(1) + ' KM';
    const remain = leader.progress >= FINISH_PROGRESS || leader.finished ? 0 : Math.max(0, STAGE_KM - distKm);
    setText('hud-rem', remain.toFixed(2) + ' km');
    document.getElementById('hud-progress')!.style.width = clamp(leader.progress * 100, 0, 100) + '%';

    // Kaçış farkı
    const pelProg = getPelotonProgress();
    const gapMeters = (leader.progress - pelProg) * WORLD_LENGTH;
    const gapSec = Math.round(gapMeters / 12.5);
    document.getElementById('hud-gap')!.textContent = gapSec >= 3 ? `+${gapSec} sn (${leader.name.split(' ')[0]})` : 'Toplu';

    // Rüzgar göstergesi
    const deg = Math.round((gameState.windAngle * 180) / Math.PI);
    const wArrow = document.getElementById('wind-arrow');
    if (wArrow) wArrow.style.transform = `rotate(${deg}deg)`;
    const wPill = document.getElementById('wind-pill');
    const isStrongCross = Math.abs(Math.sin(gameState.windAngle)) > 0.6 && gameState.windSpeedKmh >= 16;
    if (wPill) wPill.classList.toggle('wind-alert', isStrongCross);
    document.getElementById('wind-text')!.textContent = `${Math.round(gameState.windSpeedKmh)} km/s ${isStrongCross ? 'Yan!' : 'Esinti'}`;
    const weatherBadge = document.getElementById('weather-badge');
    if (weatherBadge) {
        weatherBadge.textContent = weatherLabel();
        weatherBadge.classList.toggle('text-amber-200', gameState.weather === 'heatwave');
        weatherBadge.classList.toggle('text-sky-200', gameState.weather === 'rain');
    }
    const flash = document.getElementById('photo-flash');
    if (flash) flash.style.opacity = gameState.finishFlash > 0 ? '0.28' : '0';

    // Stok & Takım arabası durumu
    document.getElementById('car-bottles')!.textContent = String(gameState.carBottles);
    const csHud = document.getElementById('car-status-hud');
    if (csHud) csHud.textContent = gameState.activeCarStatus;

    // Sol kadro kartları
    getPlayerRiders().forEach(c => {
        const card = document.getElementById('card-' + c.id);
        if (card) card.classList.toggle('selected', gameState.selectedCyclist === c && !gameState.followTeamCar);
        const rk = document.getElementById('rk-' + c.id);
        if (rk && rk.textContent !== '#' + c.rank) rk.textContent = '#' + c.rank;
        const bt = document.getElementById('bt-' + c.id);
        if (bt) bt.textContent = c.bottles + '🍾';
        const gl = document.getElementById('gl-' + c.id);
        if (gl) {
            gl.textContent = c.gelDigestTimer > 0 ? `⏳${Math.ceil(c.gelDigestTimer)}s` : `${c.gels}⚡`;
            gl.classList.toggle('text-amber-300', c.gelDigestTimer > 0 || c.gelBoostTimer > 0);
        }
        const od = document.getElementById('od-' + c.id);
        if (od) od.textContent = c.mechanicalState === 'servicing' ? `🔧 ${Math.max(0, 3 - c.serviceTimer).toFixed(1)}s` : (c.mechanicalState !== 'none' ? '🔧' : orderLabel(c));
        const warn = document.getElementById('warn-' + c.id);
        if (warn) warn.classList.toggle('hidden', !(c.greenStamina < 30 || c.yellowEffort < 20 || c.bottles === 0));
        const bg = document.getElementById('bg-' + c.id);
        if (bg) bg.style.width = c.greenStamina + '%';
        const by = document.getElementById('by-' + c.id);
        if (by) by.style.width = c.yellowEffort + '%';
        const br = document.getElementById('br-' + c.id);
        if (br) br.style.width = c.redExplosive + '%';
    });

    // Telsiz hedef başlığı
    document.getElementById('radio-target')!.textContent = gameState.selectedCyclist.name;
    const planBadge = document.getElementById('radio-plan-badge')!;
    if (gameState.selectedCyclist.plannedAttackKm !== null) {
        planBadge.textContent = gameState.selectedCyclist.plannedAttackKm.toFixed(1) + ' KM';
        planBadge.classList.remove('hidden');
    } else {
        planBadge.classList.add('hidden');
    }

    // Sağ üst odak telemetri
    const f = gameState.selectedCyclist;
    document.getElementById('focus-name')!.textContent = `${f.name} (${f.num})`;
    document.getElementById('focus-rank')!.textContent = '#' + f.rank;
    document.getElementById('focus-status')!.textContent = `${f.team.name} • ${f.role} • ${orderLabel(f)}`;
    setText('focus-speed', String(f.speedKmh));
    document.getElementById('focus-bottles')!.textContent = String(f.bottles);
    document.getElementById('focus-gels')!.textContent = String(f.gels);

    const gradePct = (f.currentGrade * 100).toFixed(1);
    const gEl = document.getElementById('focus-grade')!;
    gEl.textContent = (f.currentGrade > 0 ? '+' : '') + gradePct + '%';
    gEl.className = f.currentGrade > 0.04 ? 'text-rose-400' : (f.currentGrade < -0.02 ? 'text-sky-400' : 'text-emerald-400');

    document.getElementById('focus-green-txt')!.textContent = Math.round(f.greenStamina) + '%';
    document.getElementById('focus-green-bar')!.style.width = f.greenStamina + '%';
    document.getElementById('focus-yellow-txt')!.textContent = Math.round(f.yellowEffort) + '%';
    document.getElementById('focus-yellow-bar')!.style.width = f.yellowEffort + '%';
    document.getElementById('focus-red-txt')!.textContent = Math.round(f.redExplosive) + '%';
    document.getElementById('focus-red-bar')!.style.width = f.redExplosive + '%';

    const wExp = document.getElementById('focus-wind-exp')!;
    wExp.textContent = f.windExposed ? 'Yüksek (Açıkta)' : 'Korumalı (Draft)';
    wExp.className = f.windExposed ? 'font-extrabold text-rose-300' : 'font-extrabold text-emerald-300';

    // Yüzen 3D etiket metni
    document.getElementById('float-rank')!.textContent = '#' + f.rank;
    document.getElementById('float-name')!.textContent = f.name;
    document.getElementById('float-speed')!.textContent = f.speedKmh + ' km/s';
    document.getElementById('float-order')!.textContent = orderLabel(f);

    // Sağ alt Eğim Profili & Mini Map çizimi
    drawElevationProfile(f);
    drawMiniMap();
    updateCommandButtonsUI();
}

let elevCache: HTMLCanvasElement | null = null;
let mapCache: HTMLCanvasElement | null = null;
let cacheCourseId = '';
let cacheMaxElev = 38;

function ensureHudCache(): void {
    const elev = document.getElementById('elev-canvas') as HTMLCanvasElement | null;
    const map = document.getElementById('minimap-canvas') as HTMLCanvasElement | null;
    if (!elev || !map) return;
    if (elevCache && mapCache && cacheCourseId === gameState.courseId) return;
    cacheCourseId = gameState.courseId;
    elevCache = document.createElement('canvas');
    elevCache.width = elev.width;
    elevCache.height = elev.height;
    mapCache = document.createElement('canvas');
    mapCache.width = map.width;
    mapCache.height = map.height;
    paintElevationBackground(elevCache);
    paintMiniMapBackground(mapCache);
}

function paintElevationBackground(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d')!;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    let courseMaxElev = 0;
    for (let i = 0; i <= 80; i++) courseMaxElev = Math.max(courseMaxElev, sampleRoad(i / 80, elevSample).pos.y);
    const maxElev = Math.max(12, courseMaxElev * 1.15);
    const steps = 80;
    for (let i = 0; i < steps; i++) {
        const t0 = i / steps;
        const t1 = (i + 1) / steps;
        const s0 = sampleRoad(t0, profileSampleA);
        const yA = s0.pos.y;
        const gradeA = s0.grade;
        const surfaceA = s0.surface;
        const s1 = sampleRoad(t1, profileSampleB);
        const yB = s1.pos.y;
        const x0 = t0 * w, x1 = t1 * w;
        const y0 = h - 6 - (yA / maxElev) * (h - 14);
        const y1 = h - 6 - (yB / maxElev) * (h - 14);

        const g = gradeA;
        ctx.fillStyle = surfaceA === 'pave' ? 'rgba(180,83,9,0.78)'
                      : surfaceA === 'gravel' ? 'rgba(214,184,122,0.8)'
                      : g > 0.05 ? 'rgba(239,68,68,0.68)'
                      : g > 0.025 ? 'rgba(249,115,22,0.62)'
                      : g < -0.02 ? 'rgba(56,189,248,0.5)'
                      : 'rgba(16,185,129,0.5)';
        ctx.beginPath();
        ctx.moveTo(x0, h);
        ctx.lineTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x1, h);
        ctx.closePath();
        ctx.fill();
    }

    // Ara sprint ve KOM dikey çizgileri
    const sprintX = INTERMEDIATE_SPRINT_PROGRESS * w;
    ctx.strokeStyle = 'rgba(74,222,128,0.85)';
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(sprintX, 4);
    ctx.lineTo(sprintX, h);
    ctx.stroke();
    const course = getCourse(gameState.courseId);
    if (course.sectors.some(sector => sector.type === 'climb')) {
        const komX = KOM_PROGRESS * w;
        ctx.strokeStyle = 'rgba(239,68,68,0.6)';
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(komX, 4);
        ctx.lineTo(komX, h);
        ctx.stroke();
    }
    ctx.setLineDash([]);
    const oneKmX = ((STAGE_KM - 1) / STAGE_KM) * w;
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 8px Inter, sans-serif';
    ctx.fillText('1K', oneKmX - 6, 10);
    cacheMaxElev = maxElev;
}

export function drawElevationProfile(focusRider: Cyclist): void {
    const canvas = document.getElementById('elev-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    ensureHudCache();
    const ctx = canvas.getContext('2d')!;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (elevCache) ctx.drawImage(elevCache, 0, 0);

    const fx = focusRider.progress * w;
    const fy = h - 6 - (sampleRoad(focusRider.progress, focusSample).pos.y / cacheMaxElev) * (h - 14);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(fx, fy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const badge = document.getElementById('profile-grade-badge');
    if (badge) {
        const gp = (focusRider.currentGrade * 100).toFixed(1);
        badge.textContent = (focusRider.currentGrade > 0 ? '+' : '') + gp + '%';
    }
}

function mapPoint(pos: THREE.Vector3, w: number, h: number): { x: number; y: number } {
    return {
        x: 14 + (-pos.z / WORLD_LENGTH) * (w - 28),
        y: h * 0.5 + (pos.x / 230) * (h - 24)
    };
}

function paintMiniMapBackground(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d')!;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const mapPt = (pos: THREE.Vector3) => mapPoint(pos, w, h);

    // Yol çizgisi
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    for (let i = 0; i < gameState.roadSamples.length - 6; i += 6) {
        const a = gameState.roadSamples[i];
        const b = gameState.roadSamples[i + 6];
        const p0 = mapPt(a.pos);
        const p1 = mapPt(b.pos);
        ctx.strokeStyle = a.surface === 'pave' ? 'rgba(180,83,9,0.9)' : a.surface === 'gravel' ? 'rgba(214,184,122,0.95)' : 'rgba(148, 163, 184, 0.7)';
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
    }

    // S ve F işaretleri
    const pS = mapPt(gameState.roadSamples[0].pos);
    const pF = mapPt(gameState.roadSamples[gameState.roadSamples.length - 1].pos);
    ctx.font = 'bold 9px Inter, sans-serif';
    ctx.fillStyle = '#34d399';
    ctx.fillText('S', pS.x - 3, pS.y - 6);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('F', pF.x - 3, pF.y - 6);

    const sprintSample = gameState.roadSamples[Math.round(INTERMEDIATE_SPRINT_PROGRESS * (gameState.roadSamples.length - 1))];
    if (sprintSample) {
        const sp = mapPt(sprintSample.pos);
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
    }
    const flammeSample = gameState.roadSamples[Math.round(((STAGE_KM - 1) / STAGE_KM) * (gameState.roadSamples.length - 1))];
    if (flammeSample) {
        const fp = mapPt(flammeSample.pos);
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 8px Inter, sans-serif';
        ctx.fillText('1K', fp.x - 4, fp.y - 5);
    }
}

export function drawMiniMap(): void {
    const canvas = document.getElementById('minimap-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    ensureHudCache();
    const ctx = canvas.getContext('2d')!;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (mapCache) ctx.drawImage(mapCache, 0, 0);
    const mapPt = (pos: THREE.Vector3) => mapPoint(pos, w, h);

    // Takım arabası
    if (gameState.teamCar) {
        const cp = mapPt(gameState.teamCar.mesh.position);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(cp.x - 3, cp.y - 2, 6, 4);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(cp.x - 3, cp.y - 2, 6, 4);
    }

    // Bisikletçiler
    for (let i = 0; i < gameState.cyclists.length; i++) {
        const c = gameState.cyclists[i];
        const mp = mapPt(c.root.position);
        ctx.fillStyle = c.team.hex;
        ctx.beginPath();
        ctx.arc(mp.x, mp.y, c === gameState.selectedCyclist ? 4.2 : 2.6, 0, Math.PI * 2);
        ctx.fill();
    }

    // Seçili sürücü vurgu halkası
    if (gameState.selectedCyclist) {
        const sp = mapPt(gameState.selectedCyclist.root.position);
        const pulseR = 6 + Math.sin(performance.now() * 0.01) * 2;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, pulseR, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function finishGapLabel(c: Cyclist, winner: Cyclist | undefined, idx: number): string {
    if (!c.finished) return (c.progress * STAGE_KM).toFixed(2) + ' km';
    if (idx === 0 || !winner) return 'Kazanan';
    const gap = (c.officialTime || c.exactFinishTime || c.finishTime) - (winner.officialTime || winner.exactFinishTime || winner.finishTime);
    return '+' + gap.toFixed(3) + 's';
}

export function openFinishModal(): void {
    if (gameState.raceFinished) return;
    gameState.raceFinished = true;
    const modal = document.getElementById('finish-modal');
    const table = document.getElementById('finish-table');
    if (!modal || !table) return;

    gameState.cyclists.forEach(c => { c.officialTime = c.finished ? officialFinishTime(c) : 0; });
    const ranked = gameState.cyclists.slice().sort((a, b) => {
        const at = a.officialTime || a.exactFinishTime || a.finishTime;
        const bt = b.officialTime || b.exactFinishTime || b.finishTime;
        if (a.finished && b.finished) return at - bt;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.progress - a.progress;
    });

    const winner = ranked.find(c => c.finished) || ranked[0];
    const sprintLeader = sprintPointsLeader();
    const kom = gameState.komWinner;
    const fighter = gameState.cyclists.slice().sort((a, b) => b.breakawayKm - a.breakawayKm)[0];
    const summary = document.getElementById('finish-subtitle');
    if (summary) {
        summary.innerHTML = `
            <div class="finish-award"><span>🏆 Etap Şampiyonu</span><strong>${winner ? winner.name : '-'}</strong><em>${winner ? winner.officialTime.toFixed(2) + 's' : ''}</em></div>
            <div class="finish-award"><span>🔴 KOM</span><strong>${kom ? kom.name : '-'}</strong><em>10 p</em></div>
            <div class="finish-award"><span>💚 Sprint Lideri</span><strong>${sprintLeader ? sprintLeader.name : '-'}</strong><em>${sprintLeader ? sprintLeader.sprintPoints + ' p' : ''}</em></div>
            <div class="finish-award"><span>🔥 En Savaşçı</span><strong>${fighter ? fighter.name : '-'}</strong><em>${fighter ? fighter.breakawayKm.toFixed(2) + ' km' : ''}</em></div>
        `;
    }

    const photo = document.getElementById('photo-finish-banner');
    const first = ranked[0];
    const second = ranked[1];
    if (photo) {
        const gap = first?.finished && second?.finished
            ? Math.abs((second.exactFinishTime || second.finishTime) - (first.exactFinishTime || first.finishTime))
            : 99;
        if (gap < 0.5) {
            photo.textContent = `📸 FOTO-FİNİŞ  ${first.name} — ${second.name}  +${gap.toFixed(3)} sn`;
            photo.classList.remove('hidden');
        } else {
            photo.classList.add('hidden');
        }
    }

    const bestPlayer = ranked.find(c => c.team.isPlayer);
    const bestPlace = bestPlayer ? ranked.indexOf(bestPlayer) + 1 : 0;
    const teamNote = bestPlayer
        ? `<div class="finish-row player mb-2"><span>#${bestPlace}</span><span>${bestPlayer.name}</span><span>Sadece Takımım (Anadolu Pro)</span><span>${bestPlayer.role}</span><span>${finishGapLabel(bestPlayer, ranked[0], bestPlace - 1)}</span><span></span><span>${bestPlayer.sprintPoints}p</span></div>`
        : '';
    table.innerHTML = teamNote + ranked.map((c, idx) => {
        const badges = [
            idx === 0 ? '🏆' : '',
            c.is3KmProtected ? '<span title="Son 3 km kuralıyla grup süresi uygulandı">🛡️ 3KM</span>' : '',
            sprintLeader === c ? '💚' : '',
            kom === c ? '⛰️' : ''
        ].join(' ');
        return `<div class="finish-row ${c.team.isPlayer ? 'player' : ''}">
            <span>#${idx + 1}</span>
            <span>${c.name}</span>
            <span>${c.team.name}</span>
            <span>${c.role}</span>
            <span>${finishGapLabel(c, ranked[0], idx)}</span>
            <span>${badges}</span>
            <span>${c.sprintPoints}p</span>
        </div>`;
    }).join('');

    const teamTable = document.getElementById('finish-teams');
    if (teamTable) {
        const teams = TEAMS.map(team => {
            const best = ranked.filter(c => c.team.id === team.id && c.finished).slice(0, 3);
            const total = best.reduce((sum, c) => sum + c.officialTime, 0);
            return { team, total, count: best.length };
        }).sort((a, b) => a.total - b.total);
        const lead = teams[0]?.total || 0;
        teamTable.innerHTML = teams.map((row, idx) => `<div class="finish-row ${row.team.isPlayer ? 'player' : ''}"><span>#${idx + 1}</span><span>${row.team.name}</span><span>${row.total.toFixed(2)}s</span><span>${idx === 0 ? 'Lider' : '+' + (row.total - lead).toFixed(2) + 's'}</span></div>`).join('');
    }

    const stats = document.getElementById('finish-stats');
    if (stats) {
        const fastest = gameState.cyclists.slice().sort((a, b) => b.maxSpeedKmh - a.maxSpeedKmh)[0];
        const players = ranked.filter(c => c.team.isPlayer);
        const avgPlace = players.reduce((sum, c) => sum + ranked.indexOf(c) + 1, 0) / Math.max(1, players.length);
        const teamRank = TEAMS.map(team => {
            const best = ranked.filter(c => c.team.id === team.id && c.finished).slice(0, 3);
            return { id: team.id, total: best.reduce((sum, c) => sum + c.officialTime, 0) };
        }).sort((a, b) => a.total - b.total).findIndex(row => row.id === 'anadolu') + 1;
        const placePrize = Math.max(0, 3000 - (ranked.indexOf(players[0]) * 180));
        const komPrize = kom?.team.isPlayer ? 800 : 0;
        const sprintPrize = sprintLeader?.team.isPlayer ? 600 : 0;
        const teamPrize = teamRank === 1 ? 1200 : teamRank === 2 ? 600 : 250;
        stats.innerHTML = `
            <div>En yüksek hız: <strong>${fastest ? fastest.name + ' · ' + fastest.maxSpeedKmh + ' km/s' : '-'}</strong></div>
            <div>En uzun kaçış: <strong>${fighter ? fighter.name + ' · ' + fighter.breakawayKm.toFixed(2) + ' km' : '-'}</strong></div>
            <div>Anadolu Pro ortalama derece: <strong>${avgPlace.toFixed(1)}</strong></div>
            <div>Matara / jel: <strong>${gameState.bottlesUsed} / ${gameState.gelsUsed}</strong></div>
            <div>Eşelon / tren: <strong>${gameState.echelonUsed ? 'Evet' : 'Hayır'} / ${gameState.trainUsed ? 'Evet' : 'Hayır'}</strong></div>
            <div>Ödül: etap €${placePrize} + KOM €${komPrize} + sprint €${sprintPrize} + takım €${teamPrize} = <strong>€${placePrize + komPrize + sprintPrize + teamPrize}</strong></div>
        `;
    }
    modal.classList.remove('hidden');
}
