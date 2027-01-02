import { WORLD_LENGTH, KOM_PROGRESS } from '../data/constants';
import { getCourse } from '../data/courses';
import { createRoadSample, sampleRoad } from '../scene/road';

const aiSample = createRoadSample();
import { gameState } from '../state/gameState';
import type { Cyclist } from '../scene/cyclist';
import { getPelotonProgress, showRadioToast } from '../engine/orders';

const AI_TICK = 0.85;
const RADIO_GAP = 9;
const protectLockUntil = new Map<string, number>();
const markAnnounceAt = new Map<string, number>();

const TEAM_TRAIN_LANE: Record<string, number> = {
    alpler: 1.2,
    zumrut: 3.2
};

export function resetTeamAI(): void {
    gameState.aiTickTimer = 0;
    gameState.aiRadioTimer = RADIO_GAP;
    protectLockUntil.clear();
    markAnnounceAt.clear();
}

function teamRiders(teamId: string): Cyclist[] {
    return gameState.cyclists.filter(c => c.team.id === teamId && !c.finished);
}

function teamLeader(teamId: string): Cyclist | undefined {
    const riders = teamRiders(teamId);
    return riders.find(c => c.role === 'Lider') || riders[0];
}

function freshest(riders: Cyclist[]): Cyclist[] {
    return riders.slice().sort((a, b) => b.yellowEffort - a.yellowEffort || b.greenStamina - a.greenStamina);
}

function canRetask(c: Cyclist, urgent: boolean): boolean {
    return urgent || c.aiDecisionCooldown <= 0;
}

function assign(c: Cyclist, order: string, urgent = false): boolean {
    if (!canRetask(c, urgent)) return false;
    if (c.order === order && order !== 'train' && order !== 'mark' && order !== 'protect') {
        c.aiDecisionCooldown = Math.max(c.aiDecisionCooldown, 2.5);
        return false;
    }
    c.order = order;
    if (order !== 'breakaway') c.breakawayRole = 'relay';
    if (order !== 'mark') c.markTarget = null;
    if (order !== 'train') c.trainLane = null;
    if (order !== 'protect') c.protectTarget = null;
    c.aiDecisionCooldown = urgent ? 2.2 : 4.2 + Math.random() * 1.6;
    return true;
}

function announce(msg: string): void {
    if (gameState.aiRadioTimer < RADIO_GAP) return;
    gameState.aiRadioTimer = 0;
    showRadioToast(msg);
}

function breakawayGroup(pelotonProg: number): Cyclist[] {
    return gameState.cyclists.filter(c => !c.finished && c.progress > pelotonProg + 0.012);
}

function gapSeconds(frontProg: number, pelotonProg: number): number {
    return ((frontProg - pelotonProg) * WORLD_LENGTH) / 12.5;
}

function playerThreat(): Cyclist | null {
    const threats = gameState.cyclists.filter(c =>
        c.team.isPlayer &&
        !c.finished &&
        (c.order === 'attack' || c.order === 'breakaway') &&
        (c.role === 'Lider' || c.role === 'Tırmanış' || c.rank <= 4)
    );
    if (threats.length === 0) return null;
    return threats.slice().sort((a, b) => b.progress - a.progress)[0];
}

function markWindow(c: Cyclist): boolean {
    return c.currentGrade > 0.025 || (c.progress >= 0.35 && c.progress <= 0.88);
}

function setupTrain(teamId: string): void {
    const riders = teamRiders(teamId);
    const sprinter = riders.find(c => c.role === 'Sprinter');
    if (!sprinter || sprinter.redExplosive < 18 || sprinter.greenStamina < 22) return;

    const pullers = riders
        .filter(c => c !== sprinter && c.order !== 'bidon')
        .sort((a, b) => (b.stats.flat + b.stats.tt) - (a.stats.flat + a.stats.tt));

    const lane = TEAM_TRAIN_LANE[teamId] ?? 1.2;
    pullers.forEach((c, idx) => {
        c.order = 'train';
        c.trainSlot = idx;
        c.trainLane = lane;
        c.breakawayRole = 'relay';
        c.markTarget = null;
        c.aiDecisionCooldown = 3.5;
    });
    sprinter.order = 'train';
    sprinter.trainSlot = pullers.length;
    sprinter.trainLane = lane;
    sprinter.breakawayRole = 'relay';
    sprinter.markTarget = null;
    sprinter.aiDecisionCooldown = 3.5;

    const side = teamId === 'zumrut' ? 'sağ' : 'orta-sağ';
    announce(`${sprinter.team.name}, ${sprinter.name} için ${side} şeritte sprint treni kurdu!`);
}

function rotateChase(teamId: string): void {
    const tired = teamRiders(teamId).filter(c => c.order === 'chase' && c.yellowEffort < 22);
    tired.forEach(c => {
        c.order = 'conserve';
        c.aiDecisionCooldown = 3.0;
    });
    if (tired.length === 0) return;

    const next = freshest(teamRiders(teamId).filter(c =>
        c.role === 'Domestik' && c.order !== 'chase' && c.order !== 'breakaway' && c.yellowEffort > 28
    ))[0];
    if (next) {
        next.order = 'chase';
        next.aiDecisionCooldown = 3.0;
    }
}

function updateTeam(teamId: string, pelotonProg: number, leaderProg: number): void {
    const riders = teamRiders(teamId);
    if (riders.length === 0) return;

    const leader = teamLeader(teamId);
    const sprinter = riders.find(c => c.role === 'Sprinter');
    const packProg = riders.reduce((m, c) => Math.max(m, c.progress), 0);
    const breaks = breakawayGroup(pelotonProg);
    const breakFront = breaks.reduce((m, c) => Math.max(m, c.progress), pelotonProg);
    const gapM = (breakFront - pelotonProg) * WORLD_LENGTH;
    const teamInBreak = breaks.filter(c => c.team.id === teamId);
    const threat = playerThreat();
    const crossWind = Math.abs(Math.sin(gameState.windAngle));
    const strongCross = crossWind > 0.55 && gameState.windSpeedKmh >= 16;
    const nearKom = packProg > KOM_PROGRESS - 0.08 && packProg < KOM_PROGRESS + 0.02;
    const course = getCourse(gameState.courseId);
    const keySector = course.sectors.find(sector => sector.stars >= 5);
    const approachingKey = !!keySector && packProg > keySector.startProgress - 0.04 && packProg < keySector.startProgress + 0.01;
    if (approachingKey && leader && canRetask(leader, false)) {
        const helper = freshest(riders.filter(c => c.role === 'Domestik' && c.yellowEffort > 30))[0];
        if (helper) {
            helper.order = 'pace';
            helper.aiDecisionCooldown = 2.5;
        }
        leader.order = 'pace';
        leader.aiDecisionCooldown = 2.2;
    }
    if (sampleRoad(packProg, aiSample).surface === 'pave' && leader && leader.order === 'conserve' && canRetask(leader, false)) {
        leader.order = 'pace';
        leader.aiDecisionCooldown = 2.2;
    }

    // Enerji biten markajı bırak
    riders.forEach(c => {
        if (c.order === 'mark' && (c.yellowEffort < 16 || c.redExplosive < 8)) {
            c.order = c.yellowEffort < 16 ? 'conserve' : 'pace';
            c.markTarget = null;
            c.aiDecisionCooldown = 3.0;
        }
        if (c.order === 'protect' && (c.yellowEffort < 18 || c.greenStamina < 22)) {
            protectLockUntil.set(c.id, gameState.raceTime + 25);
        }
    });

    // Final sprint: kilit kırılır
    if (sprinter && sprinter.order === 'train' && sprinter.progress >= 0.895 && sprinter.redExplosive > 12) {
        sprinter.order = 'attack';
        sprinter.trainLane = null;
        sprinter.aiDecisionCooldown = 2.0;
        announce(`🚀 ${sprinter.team.name}: ${sprinter.name} sprint treninden fırladı!`);
    }

    rotateChase(teamId);

    // Sprint treni
    const gapSec = breaks.length > 0 ? gapSeconds(breakFront, pelotonProg) : 0;
    const bunchOrCatchable = breaks.length === 0 || gapM < 18 || gapSec < 25;
    const alreadyTraining = riders.some(c => c.order === 'train');
    if (!alreadyTraining && packProg >= 0.72 && bunchOrCatchable && sprinter && sprinter.redExplosive > 18) {
        setupTrain(teamId);
        return;
    }
    if (alreadyTraining) {
        const puller = riders.find(c => c.order === 'train' && c.trainSlot === 0);
        if (puller && puller.yellowEffort < 18 && riders.filter(c => c.order === 'train').length > 1) {
            puller.order = 'conserve';
            puller.trainLane = null;
            riders.forEach(x => {
                if (x.order === 'train' && x.trainSlot > 0) x.trainSlot--;
            });
        }
        return;
    }

    // Ara sprint: kapıya 350 m kala sprinter kısa atak yapar
    if (sprinter && !sprinter.passedIntermediate && sprinter.progress >= 0.29 && sprinter.progress < 0.36 && sprinter.redExplosive > 30) {
        const breakFar = breaks.length > 0 && gapM > 80;
        if (!breakFar && canRetask(sprinter, true)) {
            sprinter.order = 'attack';
            sprinter.aiDecisionCooldown = 2.0;
        }
    } else if (sprinter && sprinter.passedIntermediate && sprinter.order === 'attack' && sprinter.progress < 0.42 && sprinter.progress > 0.36) {
        sprinter.order = 'conserve';
        sprinter.aiDecisionCooldown = 2.5;
    }

    // Lider markajı
    if (threat && leader && markWindow(threat) && leader.yellowEffort > 28 && leader.redExplosive > 16) {
        const marker = (leader.role === 'Lider' || leader.role === 'Tırmanış')
            ? leader
            : riders.find(c => c.role === 'Tırmanış') || leader;
        if (canRetask(marker, threat.order === 'attack')) {
            marker.order = 'mark';
            marker.markTarget = threat;
            marker.breakawayRole = 'relay';
            marker.aiDecisionCooldown = 2.4;
            const markKey = teamId + ':' + threat.id;
            if (gameState.raceTime - (markAnnounceAt.get(markKey) || -999) >= 30) {
                markAnnounceAt.set(markKey, gameState.raceTime);
                announce(`${marker.name}, ${threat.name}'in atağına karşılık veriyor!`);
            }
        }
    }

    // Kaçışa adam sok
    const raceProg = packProg;
    if (raceProg >= 0.08 && raceProg <= 0.40 && teamInBreak.length === 0) {
        const alreadySent = riders.filter(c => c.order === 'breakaway').length;
        if (alreadySent < 1) {
            const candidate = freshest(riders.filter(c =>
                (c.role === 'Puncheur' || c.role === 'Domestik') &&
                c.yellowEffort > 55 &&
                canRetask(c, false)
            ))[0];
            if (candidate && Math.random() < 0.55) {
                assign(candidate, 'breakaway');
                candidate.breakawayRole = 'relay';
            }
        }
    }

    // Kaçışta çalışmayı reddet
    teamInBreak.forEach(c => {
        if (c.order !== 'breakaway') return;
        const sprinterWaiting = !!sprinter && sprinter.progress <= pelotonProg + 0.012 && raceProg < 0.78;
        const strongerLeaderBehind = !!leader && leader !== c && leader.progress < c.progress - 0.01 &&
            (leader.stats.mountain + leader.stats.stamina) >= (c.stats.mountain + c.stats.stamina);
        if (sprinterWaiting || strongerLeaderBehind) {
            if (c.breakawayRole !== 'sit_on') {
                c.breakawayRole = 'sit_on';
                announce(`${c.team.name} sürücüsü kaçışta çalışmayı reddedip tekerlekte bekliyor.`);
            }
        } else if (c.breakawayRole !== 'sit_on') {
            c.breakawayRole = 'relay';
        }
    });

    // Kovalama sorumluluğu
    if (gapM >= 16 && teamInBreak.length === 0 && raceProg < 0.78) {
        const chasing = riders.filter(c => c.order === 'chase');
        if (chasing.length < 2) {
            const helpers = freshest(riders.filter(c =>
                c.role === 'Domestik' &&
                c.order !== 'chase' &&
                c.order !== 'protect' &&
                c.yellowEffort > 32 &&
                canRetask(c, false)
            )).slice(0, 2 - chasing.length);
            helpers.forEach(c => assign(c, 'chase'));
            if (helpers.length > 0) {
                announce(`${riders[0].team.name} domestikleri kaçışı kovalamak için pelotonun önüne geçti!`);
            }
        }
    } else if (teamInBreak.length > 0) {
        riders.filter(c => c.order === 'chase').forEach(c => {
            if (canRetask(c, false)) assign(c, 'conserve');
        });
    }

    if (gapM < 8) {
        riders.filter(c => c.order === 'chase').forEach(c => {
            c.order = 'conserve';
            c.aiDecisionCooldown = 2.5;
        });
    }

    // Lider koruması
    if (leader && (strongCross || nearKom)) {
        const already = riders.some(c => c.order === 'protect' && c.protectTarget === leader);
        if (!already) {
            const helper = freshest(riders.filter(c =>
                c !== leader &&
                c.role === 'Domestik' &&
                c.order !== 'breakaway' &&
                c.order !== 'chase' &&
                c.yellowEffort > 30 &&
                canRetask(c, false) &&
                (c.yellowEffort > 55 || gameState.raceTime >= (protectLockUntil.get(c.id) || 0))
            ))[0];
            if (helper) {
                helper.order = 'protect';
                helper.protectTarget = leader;
                helper.aiDecisionCooldown = 4.5;
            }
        }
    }

    // Boştaki rakipler enerjiyi korusun; kırmızı barı erken yakmasın
    riders.forEach(c => {
        if (!canRetask(c, false)) return;
        if (c.order === 'train' || c.order === 'mark' || c.order === 'chase' || c.order === 'breakaway' || c.order === 'protect' || c.order === 'attack') return;
        if (c.yellowEffort < 24 || c.redExplosive < 18) {
            assign(c, 'conserve');
        } else if (c.role === 'Lider' && c.currentGrade > 0.03 && c.yellowEffort > 40) {
            assign(c, 'pace');
        } else if (c.order !== 'conserve' && c.order !== 'pace') {
            assign(c, 'conserve');
        }
    });

    void leaderProg;
}

export function updateTeamAI(sdt: number): void {
    gameState.cyclists.forEach(c => {
        if (c.aiDecisionCooldown > 0) c.aiDecisionCooldown = Math.max(0, c.aiDecisionCooldown - sdt);
    });
    gameState.aiRadioTimer += sdt;
    gameState.aiTickTimer += sdt;
    if (gameState.aiTickTimer < AI_TICK) return;
    gameState.aiTickTimer = 0;

    const pelotonProg = getPelotonProgress();
    const leaderProg = gameState.cyclists.reduce((m, c) => Math.max(m, c.progress), 0);
    updateTeam('alpler', pelotonProg, leaderProg);
    updateTeam('zumrut', pelotonProg, leaderProg);
}
