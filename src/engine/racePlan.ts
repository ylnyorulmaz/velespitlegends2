import { STAGE_KM, WORLD_LENGTH } from '../data/constants';
import { getCourse } from '../data/courses';
import { gameState } from '../state/gameState';
import { getPlayerRiders, showRadioToast } from './orders';

const STRATEGY_LABEL = {
    protect: 'Lideri Koru',
    breakaway: 'Erken Kaçış',
    sprint: 'Sprinte Yatır',
    aggressive: 'Agresif Klasik'
};

export function applyRacePlan(): void {
    const plan = gameState.tacticPlan;
    const players = getPlayerRiders();
    if (!plan || players.length === 0) return;
    const leader = players.find(c => c.id === plan.leaderId) || players[0];

    players.forEach(rider => {
        const role = plan.roles[rider.id] || 'free';
        rider.protectTarget = null;
        rider.plannedAttackKm = null;
        if (role === 'leader') {
            rider.order = plan.strategy === 'sprint' ? 'conserve' : 'pace';
        } else if (role === 'protect') {
            rider.order = 'protect';
            rider.protectTarget = leader;
        } else if (role === 'breakaway') {
            rider.order = 'conserve';
        } else if (role === 'sprint') {
            rider.order = 'conserve';
        } else {
            rider.order = 'conserve';
        }
    });

    if (plan.sectorId && plan.sectorMode) {
        const sector = getCourse(gameState.courseId).sectors.find(item => item.id === plan.sectorId);
        if (sector) {
            if (plan.sectorMode === 'attack') {
                leader.plannedAttackKm = sector.startProgress * STAGE_KM;
            } else {
                leader.plannedAttackKm = null;
                gameState.tacticPlan = { ...plan, sectorId: sector.id, sectorMode: 'tempo' };
            }
        }
    }

    showRadioToast(`Plan devrede: ${STRATEGY_LABEL[plan.strategy]}! Lider: ${leader.name}. İyi yarışlar patron!`);
}

export function updateRacePlan(): void {
    const plan = gameState.tacticPlan;
    if (!plan || !gameState.raceLive) return;
    const players = getPlayerRiders();
    const leaderKm = (players.find(c => c.id === plan.leaderId) || players[0])?.progress * STAGE_KM;

    if (plan.strategy === 'breakaway' && leaderKm >= 0.3) {
        players.forEach(rider => {
            if (plan.roles[rider.id] === 'breakaway' && rider.order !== 'breakaway' && !rider.finished) {
                rider.order = 'breakaway';
                rider.breakawayRole = 'relay';
            }
        });
    }

    if (plan.strategy === 'sprint' && leaderKm >= STAGE_KM - 1.4 && !gameState.playerTrainActive) {
        gameState.playerTrainActive = true;
        const sprinter = players.find(c => plan.roles[c.id] === 'sprint') || players.find(c => c.role === 'Sprinter');
        players.forEach((rider, idx) => {
            rider.order = 'train';
            rider.trainSlot = rider === sprinter ? players.length - 1 : idx;
        });
    }

    if (plan.sectorMode === 'tempo' && plan.sectorId) {
        const sector = getCourse(gameState.courseId).sectors.find(item => item.id === plan.sectorId);
        const leader = players.find(c => c.id === plan.leaderId);
        if (sector && leader && leader.progress >= sector.startProgress - 300 / WORLD_LENGTH && leader.progress < sector.startProgress) {
            players.forEach(rider => {
                if (!rider.finished && rider.order !== 'breakaway') rider.order = 'pace';
            });
        }
    }
}
