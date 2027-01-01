import { INTERMEDIATE_SPRINT_PROGRESS, KOM_PROGRESS, STAGE_KM, WORLD_LENGTH, metersToProgress } from '../data/constants';
import { gameState } from '../state/gameState';
import type { Cyclist } from '../scene/cyclist';
import { getPelotonProgress, showRadioToast } from './orders';
import { computeRaceGroups } from './raceGroups';
import { playGelHit, playGelStart, playVictory } from '../audio/soundEngine';

const INTERMEDIATE_POINTS = [10, 6, 4, 2];
const FINISH_POINTS = [20, 12, 8, 4];
const GEL_DIGEST = 16;
const GEL_BOOST = 10;

export function isInBreakaway(c: Cyclist, pelotonProg = getPelotonProgress()): boolean {
    void pelotonProg;
    if (c.finished) return false;
    const groups = computeRaceGroups();
    const pelotonIndex = groups.findIndex(group => group.label === 'PELOTON');
    const groupIndex = groups.findIndex(group => group.riders.includes(c));
    if (groupIndex < 0) return c.order === 'breakaway';
    if (pelotonIndex < 0) return c.order === 'breakaway';
    return groupIndex < pelotonIndex;
}

export function setBreakawayRole(role: 'relay' | 'sit_on'): void {
    const c = gameState.selectedCyclist;
    if (!c || !c.team.isPlayer) {
        showRadioToast('Kaçış rolü için Anadolu Pro sürücüsü seç!');
        return;
    }
    if (!isInBreakaway(c)) {
        showRadioToast('Rotasyon yalnızca kaçıştayken değişir.');
        return;
    }
    if (c.order !== 'breakaway') c.order = 'breakaway';
    c.breakawayRole = role;
    if (role === 'relay') {
        c.sitOnTimer = 0;
        gameState.sitOnReacted = false;
        showRadioToast(`🔄 ${c.name} kaçışta rotasyona girdi, rüzgarı yarıyor.`);
    } else {
        showRadioToast(`🛞 ${c.name} tekerlekte oturuyor, eforunu saklıyor.`);
    }
}

export function takeGel(c: Cyclist | null = gameState.selectedCyclist): void {
    if (!c || !c.team.isPlayer) {
        showRadioToast('Jel için Anadolu Pro sürücüsü seç!');
        return;
    }
    if (c.gels <= 0) {
        showRadioToast(`${c.name} için jel kalmadı!`);
        return;
    }
    if (c.gelDigestTimer > 0) {
        showRadioToast(`${c.name} jelini sindiriyor, etkiyi bekle.`);
        return;
    }
    c.gels--;
    if (c.team.isPlayer) gameState.gelsUsed++;
    c.gelDigestTimer = GEL_DIGEST;
    playGelStart();
    showRadioToast(`⚡ ${c.name} enerji jelini aldı! Etki 16 saniye içinde başlayacak.`);
}

function applyGelEffect(c: Cyclist): void {
    c.yellowEffort = Math.min(100, c.yellowEffort + 32);
    c.redExplosive = Math.min(100, c.redExplosive + 26);
    c.greenStamina = Math.min(100, c.greenStamina + 8);
    c.gelBoostTimer = GEL_BOOST;
    c.gelDigestTimer = 0;
    if (c.team.isPlayer) {
        playGelHit();
        showRadioToast(`🔥 ${c.name}'in enerji jeli etki etti! (+Efor & +Patlayıcı Güç)`);
    }
}

export function updateGelTimers(c: Cyclist, sdt: number): void {
    if (c.gelDigestTimer > 0) {
        c.gelDigestTimer -= sdt;
        if (c.gelDigestTimer <= 0) applyGelEffect(c);
    }
    if (c.gelBoostTimer > 0) c.gelBoostTimer = Math.max(0, c.gelBoostTimer - sdt);
}

export function gelDrainFactor(c: Cyclist): number {
    return c.gelBoostTimer > 0 ? 0.85 : 1;
}

function maybeRivalGel(c: Cyclist): void {
    if (c.team.isPlayer || c.finished || c.gels <= 0 || c.gelDigestTimer > 0) return;
    if (c.role !== 'Lider' && c.role !== 'Tırmanış' && c.role !== 'Sprinter') return;
    if (c.yellowEffort >= 60) return;

    const distToKom = (KOM_PROGRESS - c.progress) * WORLD_LENGTH;
    const nearKom = distToKom > 0 && distToKom <= 400;
    const beforeSprint = c.progress >= (STAGE_KM - 1.2) / STAGE_KM && c.progress < 0.90;
    if (!nearKom && !beforeSprint) return;

    c.gels--;
    c.gelDigestTimer = GEL_DIGEST;
}

function updateSitOnReaction(sdt: number, pelotonProg: number): void {
    const breaks = gameState.cyclists.filter(c => !c.finished && c.progress > pelotonProg + 0.012);
    const playerSitters = breaks.filter(c => c.team.isPlayer && c.breakawayRole === 'sit_on');
    const rivalBreak = breaks.filter(c => !c.team.isPlayer);

    gameState.cyclists.forEach(c => {
        if (c.team.isPlayer && c.breakawayRole === 'sit_on' && playerSitters.includes(c) && rivalBreak.length > 0) {
            c.sitOnTimer += sdt;
        } else if (c.team.isPlayer) {
            c.sitOnTimer = 0;
        }
    });

    if (playerSitters.length === 0 || rivalBreak.length === 0) {
        gameState.sitOnReacted = false;
        return;
    }

    const longest = Math.max(...playerSitters.map(c => c.sitOnTimer));
    if (gameState.sitOnReacted || longest < 13.5) return;
    gameState.sitOnReacted = true;

    const attacker = rivalBreak
        .filter(c => c.yellowEffort > 45 && c.redExplosive > 25)
        .sort((a, b) => (b.redExplosive + b.yellowEffort) - (a.redExplosive + a.yellowEffort))[0];

    if (attacker) {
        attacker.order = 'attack';
        attacker.breakawayRole = 'relay';
        attacker.aiDecisionCooldown = 3.5;
        showRadioToast(`Kaçıştaki rakipler çalışmadığını fark etti — ${attacker.name} seni düşürmek için atak yaptı!`);
    } else {
        rivalBreak.forEach(c => {
            c.order = 'breakaway';
            c.breakawayRole = 'sit_on';
        });
        showRadioToast('Kaçışta kimse çalışmıyor, tempo düştü ve peloton yaklaşıyor!');
    }
}

function awardIntermediate(c: Cyclist): void {
    if (c.passedIntermediate || c.progress < INTERMEDIATE_SPRINT_PROGRESS) return;
    c.passedIntermediate = true;
    const place = gameState.intermediateOrder.length;
    gameState.intermediateOrder.push(c);
    const pts = INTERMEDIATE_POINTS[place];
    if (!pts) return;
    c.sprintPoints += pts;
    if (place === 0) {
        playVictory();
        showRadioToast(`💚 ARA SPRİNT KAZANANI: ${c.name} (+${pts} Puan)!`);
    }
}

export function awardFinishSprintPoints(c: Cyclist): void {
    if (c.finishSprintAwarded) return;
    const place = gameState.finishList.length - 1;
    const pts = FINISH_POINTS[place];
    c.finishSprintAwarded = true;
    if (pts) c.sprintPoints += pts;
}

export function updateRaceTactics(sdt: number): void {
    const pelotonProg = getPelotonProgress();
    const leaderProg = gameState.cyclists.reduce((m, c) => Math.max(m, c.progress), 0);

    if (!gameState.intermediateWarned && leaderProg >= INTERMEDIATE_SPRINT_PROGRESS - metersToProgress(300)) {
        gameState.intermediateWarned = true;
        showRadioToast('💚 300m sonra Ara Sprint Kapısı! Sprinterini öne çıkarabilirsin.');
    }

    gameState.cyclists.forEach(c => {
        updateGelTimers(c, sdt);
        maybeRivalGel(c);
        awardIntermediate(c);
        if (c.order !== 'breakaway' && c.breakawayRole === 'sit_on' && !isInBreakaway(c, pelotonProg)) {
            c.breakawayRole = 'relay';
        }
    });

    updateSitOnReaction(sdt, pelotonProg);
}

export function sprintPointsLeader(): Cyclist | null {
    if (gameState.cyclists.length === 0) return null;
    return gameState.cyclists.slice().sort((a, b) => b.sprintPoints - a.sprintPoints || a.rank - b.rank)[0];
}

export function playerInBreakaway(): boolean {
    const selected = gameState.selectedCyclist;
    return !!selected && selected.team.isPlayer && isInBreakaway(selected);
}

export function selectedGelCount(): number {
    return gameState.selectedCyclist?.gels ?? 0;
}
