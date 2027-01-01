import { STAGE_KM, metersToProgress } from '../data/constants';
import { getCourse } from '../data/courses';
import { gameState } from '../state/gameState';
import { getPlayerRiders, setupSprintTrain, showRadioToast } from './orders';

const STRATEGY_LABEL = {
    protect: 'Lideri Koru',
    breakaway: 'Erken Kaçış',
    sprint: 'Sprinte Yatır',
    aggressive: 'Agresif Klasik'
};

function resetPlanFlags(): void {
    gameState.planFlags = {
        earlyBreakawayDone: false,
        sectorLeadInDone: false,
        sectorLeadInReleased: false,
        sectorAttackDone: false,
        autoTrainDone: false
    };
}

export function applyRacePlan(): void {
    const plan = gameState.tacticPlan;
    const players = getPlayerRiders();
    if (!plan || players.length === 0) return;
    const leader = players.find(c => c.id === plan.leaderId) || players[0];
    resetPlanFlags();

    players.forEach(rider => {
        rider.manualOverride = false;
        const role = plan.roles[rider.id] || 'free';
        rider.protectTarget = null;
        rider.plannedAttackKm = null;
        if (role === 'leader') {
            rider.order = plan.strategy === 'sprint' ? 'conserve' : 'pace';
        } else if (role === 'protect') {
            rider.order = 'protect';
            rider.protectTarget = leader;
        } else {
            rider.order = 'conserve';
        }
    });

    if (plan.sectorId && plan.sectorMode === 'attack') {
        const sector = getCourse(gameState.courseId).sectors.find(item => item.id === plan.sectorId);
        if (sector) leader.plannedAttackKm = sector.startProgress * STAGE_KM;
    }

    showRadioToast(`Plan devrede: ${STRATEGY_LABEL[plan.strategy]}! Lider: ${leader.name}. İyi yarışlar patron!`);
}

function canPlanTouch(rider: { manualOverride: boolean; finished: boolean }): boolean {
    return !rider.manualOverride && !rider.finished;
}

export function updateRacePlan(): void {
    const plan = gameState.tacticPlan;
    if (!plan || !gameState.raceLive) return;
    const players = getPlayerRiders();
    const leader = players.find(c => c.id === plan.leaderId) || players[0];
    const leaderKm = leader.progress * STAGE_KM;
    const course = getCourse(gameState.courseId);
    const sector = plan.sectorId
        ? course.sectors.find(item => item.id === plan.sectorId)
        : course.sectors.find(item => item.id === course.keySectorIds[0]);

    if (!gameState.planFlags.earlyBreakawayDone && leaderKm >= 0.25) {
        gameState.planFlags.earlyBreakawayDone = true;
        players.forEach(rider => {
            if (plan.roles[rider.id] === 'breakaway' && canPlanTouch(rider)) {
                rider.order = 'breakaway';
                rider.breakawayRole = 'relay';
            }
        });
    }

    if (!gameState.planFlags.autoTrainDone && leaderKm >= STAGE_KM - 1.4) {
        const wantsTrain = plan.strategy === 'sprint' || players.some(rider => plan.roles[rider.id] === 'sprint');
        if (wantsTrain && !gameState.playerTrainActive) {
            const eligible = players.filter(rider => canPlanTouch(rider) && rider.mechanicalState === 'none' && rider.yellowEffort >= 18);
            const sprinter = eligible.find(c => plan.roles[c.id] === 'sprint')
                || eligible.find(c => c.role === 'Sprinter')
                || eligible[eligible.length - 1];
            if (sprinter && eligible.length >= 2 && setupSprintTrain(sprinter, eligible)) {
                gameState.planFlags.autoTrainDone = true;
                gameState.playerTrainActive = true;
            }
        } else if (gameState.playerTrainActive) {
            gameState.planFlags.autoTrainDone = true;
        }
    }

    const wantsLeadIn = plan.strategy === 'aggressive' || plan.sectorMode === 'tempo';
    if (wantsLeadIn && sector && !gameState.planFlags.sectorLeadInDone && leader.progress >= sector.startProgress - metersToProgress(300) && leader.progress < sector.startProgress) {
        gameState.planFlags.sectorLeadInDone = true;
        players.forEach(rider => {
            if (canPlanTouch(rider) && rider.order !== 'breakaway') rider.order = 'pace';
        });
    }

    if (wantsLeadIn && sector && gameState.planFlags.sectorLeadInDone && !gameState.planFlags.sectorLeadInReleased && leader.progress >= sector.endProgress) {
        gameState.planFlags.sectorLeadInReleased = true;
        players.forEach(rider => {
            if (canPlanTouch(rider) && rider.order === 'pace') rider.order = 'conserve';
        });
    }

    if (plan.strategy === 'aggressive' && sector && !gameState.planFlags.sectorAttackDone && leader.progress >= sector.startProgress) {
        gameState.planFlags.sectorAttackDone = true;
        players.forEach(rider => {
            const role = plan.roles[rider.id];
            if (!canPlanTouch(rider)) return;
            if ((role === 'leader' || rider.role === 'Puncheur') && rider.yellowEffort > 35 && rider.redExplosive > 20) {
                rider.order = 'attack';
            }
        });
    }
}
