import * as THREE from 'three';
import { STAGE_KM, WORLD_LENGTH, ROAD_WIDTH, KOM_PROGRESS, FINISH_PROGRESS, speedToKmh, staminaClockScale } from '../data/constants';
import { courseHasClimb, getCourse } from '../data/courses';
import { clamp, damp, lerp } from './math';
import { gameState } from '../state/gameState';
import { createRoadSample, sampleRoad } from '../scene/road';
import { updateLivingWorld } from '../scene/livingWorld';
import { getPlayerRiders, getPelotonProgress, showRadioToast } from './orders';
import { updateCommandButtonsUI, openFinishModal } from '../ui/hud';
import { updateTeamAI } from '../ai/teamAI';
import { awardFinishSprintPoints, gelDrainFactor, updateRaceTactics } from './tactics';
import { startBottleHandoff } from '../scene/effects';
import { playBottle, playVictory } from '../audio/soundEngine';
import { applyMechanicalMotion, applyWeatherPhysics, heatDrinkThreshold, photoFinishSlow, recordFinish, shouldHoldFinishModal, updateDynamicEvents, updateTeamCarService } from './dynamicEvents';
import { updateRacePlan } from './racePlan';
import { playFlammeBell } from '../audio/soundEngine';
import { pushRadioLog, showFlammeBanner } from '../ui/broadcast';

const protectToastAt = new Map<string, number>();
const roadSample = createRoadSample();
const limitSampleA = createRoadSample();
const limitSampleB = createRoadSample();
const poseSample = createRoadSample();
const carSample = createRoadSample();
const worldPos = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const carPos = new THREE.Vector3();
const carLook = new THREE.Vector3();
const windDummy = new THREE.Object3D();
let poseFrame = 0;

function planSprintRole(c: { id: string; team: { isPlayer: boolean }; role: string }): boolean {
    if (c.team.isPlayer && gameState.tacticPlan?.roles[c.id] === 'sprint') return true;
    return c.role === 'Sprinter';
}

function formationBroken(c: { finished: boolean; mechanicalState: string; yellowEffort: number }): boolean {
    return c.finished || c.mechanicalState !== 'none' || c.yellowEffort < 18;
}

function reindexSlots(riders: { trainSlot: number }[]): void {
    riders.slice().sort((a, b) => a.trainSlot - b.trainSlot).forEach((rider, index) => {
        rider.trainSlot = index;
    });
}

function refreshFormations(): void {
    const teams = new Map<string, typeof gameState.cyclists>();
    gameState.cyclists.forEach(c => {
        if (c.order !== 'train' && c.order !== 'echelon') return;
        const list = teams.get(c.team.id + c.order) || [];
        list.push(c);
        teams.set(c.team.id + c.order, list);
    });
    teams.forEach(riders => {
        const order = riders[0]?.order;
        const head = riders.find(c => c.trainSlot === 0);
        if (head && formationBroken(head)) {
            head.order = 'conserve';
            head.trainLane = null;
            const remaining = riders.filter(c => c !== head && (c.order === 'train' || c.order === 'echelon') && !c.finished);
            reindexSlots(remaining);
        }
        if (order === 'train' && riders[0]?.team.isPlayer) {
            const still = gameState.cyclists.filter(c => c.team.isPlayer && c.order === 'train' && !c.finished);
            if (still.length <= 1 && still[0] && formationBroken(still[0])) {
                still[0].order = still[0].mechanicalState === 'none' ? 'conserve' : still[0].order;
                gameState.playerTrainActive = false;
            }
        }
    });
}

// ===================== FİZİK, RÜZGAR & YAPAY ZEKA GÜNCELLEMESİ =====================
export function updateSimulation(dt: number): void {
    if (!gameState.raceLive || gameState.isPaused || gameState.raceFinished) return;
    const sdt = dt * gameState.simSpeed * photoFinishSlow();
    const prevRaceTime = gameState.raceTime;
    gameState.raceTime += sdt;
    updateDynamicEvents(sdt, dt);

    // Rüzgar yönü ve hızı zamanla hafifçe değişsin
    gameState.windChangeTimer += sdt;
    if (gameState.windChangeTimer > 14) {
        gameState.windChangeTimer = 0;
        gameState.windAngle += (Math.random() - 0.5) * 0.55;
        gameState.windSpeedKmh = clamp(gameState.windSpeedKmh + (Math.random() - 0.5) * 6, 8, 28);
    }

    const pelotonProg = getPelotonProgress();
    const leaderProg = gameState.cyclists.reduce((m, c) => Math.max(m, c.progress), 0);
    const threeKm = Math.max(0.05, (STAGE_KM - 3) / STAGE_KM);
    const flamme = (STAGE_KM - 1) / STAGE_KM;
    if (!gameState.threeKmActive && leaderProg >= threeKm) {
        gameState.threeKmActive = true;
        showRadioToast('🛡️ Son 3 KM koruma bölgesi başladı!');
    }
    if (!gameState.flammePassed && leaderProg >= flamme) {
        gameState.flammePassed = true;
        playFlammeBell();
        showFlammeBanner();
        pushRadioLog('🚩 FLAMME ROUGE! Son 1 kilometre!');
        showRadioToast('🚩 FLAMME ROUGE! Son 1 kilometre!');
    }
    const packOrder = gameState.cyclists.slice().sort((a, b) => b.progress - a.progress);
    const frontCut = packOrder[Math.max(0, Math.floor(packOrder.length * 0.30) - 1)]?.progress ?? leaderProg;

    updateTeamAI(sdt);
    updateRaceTactics(sdt);
    updateRacePlan();

    // Planlı atak kontrolü
    for (let i = 0; i < gameState.cyclists.length; i++) {
        const c = gameState.cyclists[i];
        if (c.plannedAttackKm !== null && c.progress * STAGE_KM >= c.plannedAttackKm) {
            if (c.redExplosive > 8 && c.yellowEffort > 10) {
                c.order = 'attack';
                showRadioToast(`⏱️ PLANLI ATAK! ${c.name} ${c.plannedAttackKm.toFixed(1)} km'de atağa kalktı!`);
            } else {
                c.order = 'pace';
                showRadioToast(`⏱️ ${c.name} planlı atak noktasında ama enerjisi yetersiz — yüksek tempoyla devam ediyor.`);
            }
            c.plannedAttackKm = null;
            updateCommandButtonsUI();
        }
    }

    // Kaçış grubu tespiti
    const breakawayRiders = gameState.cyclists.filter(c => c.progress > pelotonProg + 0.012 && !c.finished);

    refreshFormations();

    // Her bisikletçinin fiziğini güncelle
    for (let i = 0; i < gameState.cyclists.length; i++) {
        const c = gameState.cyclists[i];
        const road = sampleRoad(c.progress, roadSample);
        c.currentGrade = road.grade;
        c.currentCurvature = road.curvature;
        const prevProgress = c.progress;

        // KOM (Zirve) kontrolü
        if (!gameState.komClaimed && courseHasClimb(getCourse(gameState.courseId)) && c.progress >= KOM_PROGRESS) {
            gameState.komClaimed = true;
            gameState.komWinner = c;
            playVictory();
            showRadioToast(`⛰️ ZİRVE (KOM) KAZANANI: ${c.name} (${c.team.name})!`);
        }

        // --- 10 STAT KATSAYILARI (0.0 – 1.0 normalize) ---
        const sFlat = (c.stats.flat - 60) / 39;
        const sMtn  = (c.stats.mountain - 60) / 39;
        const sPun  = (c.stats.punch - 60) / 39;
        const sSpr  = (c.stats.sprint - 60) / 39;
        const sAcc  = (c.stats.accel - 60) / 39;
        const sSta  = (c.stats.stamina - 60) / 39;
        const sRes  = (c.stats.resistance - 60) / 39;
        const sRec  = (c.stats.recovery - 60) / 39;
        const sTT   = (c.stats.tt - 60) / 39;
        const sDown = (c.stats.downhill - 60) / 39;

        // --- RÜZGAR & KORUMA (DRAFTING) ---
        const windVec = new THREE.Vector2(Math.sin(gameState.windAngle), Math.cos(gameState.windAngle));
        const roadFwd = new THREE.Vector2(road.tan.x, road.tan.z).normalize();
        const roadRight2D = new THREE.Vector2(road.right.x, road.right.z).normalize();
        const crossWind = windVec.dot(roadRight2D); // + ise rüzgar sağdan sola/soldan sağa
        const headWind = -windVec.dot(roadFwd);

        // Önünde yakın bir sürücü var mı?
        let hasDraft = false;
        let protectedByTeammate = false;
        let draftLeader: typeof c | null = null;
        for (let j = 0; j < gameState.cyclists.length; j++) {
            if (i === j) continue;
            const o = gameState.cyclists[j];
            const dProg = (o.progress - c.progress) * WORLD_LENGTH;
            const dLat = Math.abs(o.lateral - c.lateral);
            if (dProg > 0.8 && dProg < 5.2 && dLat < 1.35) {
                hasDraft = true;
                draftLeader = o;
                if (o.team === c.team && o.order === 'protect' && o.protectTarget === c) {
                    protectedByTeammate = true;
                }
                break;
            }
        }
        const inEchelon = (c.order === 'echelon' && c.trainSlot > 0);
        c.windExposed = !hasDraft && !protectedByTeammate && !inEchelon;
        c.inDraft = hasDraft || protectedByTeammate || inEchelon;
        c.draftLeader = draftLeader;

        // --- HEDEF HIZ & YANAL POZİSYON ---
        let baseSpeed = 12.2 + sFlat * 1.15; // ~44-48 km/s düz yol
        let targetLat = ((c.index % 6) - 2.5) * 1.15;

        // Eğim etkisi (DAĞ & İNİ)
        if (road.grade > 0.008) {
            const climbPenalty = road.grade * (58 - sMtn * 19);
            baseSpeed -= climbPenalty;
        } else if (road.grade < -0.008) {
            const descendBonus = -road.grade * (26 + sDown * 18);
            baseSpeed += descendBonus;
        }

        // Viraj hız kaybı (İNİ statı korur)
        if (road.curvature > 0.12) {
            baseSpeed -= road.curvature * (1.25 - sDown * 0.65);
        }

        if (applyMechanicalMotion(c, sdt)) {
            continue;
        }

        // Emir bazlı davranış
        let yellowDrain = 0.0;
        let redDrain = 0.0;
        let greenDrain = (0.34 - sSta * 0.14) * (1.0 - sFlat * 0.15);

        if (c.finished) {
            baseSpeed = 5.0;
            targetLat = 3.2;
        } else if (c.order === 'bidon') {
            if (c.bidonPhase === 'going') {
                const distToCar = (c.progress - gameState.teamCar!.progress) * WORLD_LENGTH;
                baseSpeed = distToCar > 3 ? 6.2 : gameState.teamCar!.speed;
                targetLat = gameState.teamCar!.lateral - 1.4;
                if (distToCar <= 3.2) {
                    const need = Math.max(0, 2 - c.bottles);
                    const take = Math.min(need, gameState.carBottles);
                    gameState.carBottles = Math.max(0, gameState.carBottles - take);
                    c.bottles += take;
                    c.bidonPhase = 'returning';
                    gameState.activeCarStatus = 'Matara verildi';
                    showRadioToast(`🍾 ${c.name} takım arabasından mataraları aldı, gruba dönüyor!`);
                }
            } else if (c.bidonPhase === 'returning') {
                const tgt = c.bidonTarget || getPlayerRiders()[0];
                baseSpeed += 2.6 + sTT * 0.8;
                targetLat = tgt.lateral - 0.9;
                yellowDrain += 1.6;
                if (c.progress >= tgt.progress - 0.001) {
                    tgt.bottles = Math.min(2, tgt.bottles + 1);
                    tgt.greenStamina = Math.min(100, tgt.greenStamina + 14);
                    tgt.yellowEffort = Math.min(100, tgt.yellowEffort + 18);
                    c.order = 'conserve';
                    c.bidonPhase = 'none';
                    gameState.activeCarStatus = 'Hazır';
                    startBottleHandoff(c, tgt);
                    playBottle();
                    showRadioToast(`💧 ${c.name}, ${tgt.name}'e matara teslim etti! (+Enerji)`);
                }
            }
        } else if (c.order === 'protect') {
            const tgt = c.protectTarget
                || gameState.cyclists.find(x => x.team === c.team && x.role === 'Lider')
                || getPlayerRiders()[0];
            const idealProg = tgt.progress + 2.3 / WORLD_LENGTH;
            const err = (idealProg - c.progress) * WORLD_LENGTH;
            baseSpeed = tgt.speed + clamp(err * 1.4, -3.5, 3.5);
            targetLat = tgt.lateral + (crossWind > 0 ? 0.5 : -0.5);
            const leaderCalm = tgt.order !== 'attack' && !(c.windExposed && Math.abs(crossWind) > 0.55);
            const protectDrain = leaderCalm
                ? 0.18 + Math.abs(crossWind) * 0.35 - sRes * 0.08 - sRec * 0.06
                : 0.85 + Math.abs(crossWind) * 0.7 - sRes * 0.2;
            yellowDrain += Math.max(0.05, protectDrain);
            const rescue = gameState.domestiqueHelper === c;
            const yellowFloor = rescue ? 10 : 18;
            if (c.yellowEffort < yellowFloor || c.greenStamina < 22) {
                c.order = 'conserve';
                c.protectTarget = null;
                if (c.team.isPlayer && gameState.raceTime - (protectToastAt.get(c.id) || -999) >= 20) {
                    protectToastAt.set(c.id, gameState.raceTime);
                    showRadioToast(`🤝 ${c.name} yoruldu, lider korumasından çekilip pelotonda toparlanıyor.`);
                }
            }
        } else if (c.order === 'mark') {
            const tgt = c.markTarget;
            if (!tgt || tgt.finished || c.yellowEffort < 16 || c.redExplosive < 8) {
                c.order = 'pace';
                c.markTarget = null;
            } else {
                const gap = (tgt.progress - c.progress) * WORLD_LENGTH;
                const idealProg = tgt.progress - 1.7 / WORLD_LENGTH;
                const err = (idealProg - c.progress) * WORLD_LENGTH;
                baseSpeed = tgt.speed + clamp(err * 1.7, -2.4, 3.8);
                if (gap > 8) baseSpeed += 1.1;
                targetLat = tgt.lateral + 0.2;
                yellowDrain += gap > 6 ? 2.1 : 1.15;
            }
        } else if (c.order === 'train') {
            const team = gameState.cyclists.filter(x => x.team === c.team && x.order === 'train' && !x.finished);
            const planSprint = c.team.isPlayer && gameState.tacticPlan?.roles[c.id] === 'sprint';
            const sprinter = team.find(x => planSprintRole(x)) || team.find(x => x.role === 'Sprinter');
            const lane = c.team.isPlayer ? -2.2 : (c.trainLane ?? -2.2);
            const launchAt = c.team.isPlayer ? 0.89 : 0.895;
            // Son metrede sprinter fırlasın
            if ((c === sprinter || planSprint) && c.progress > launchAt && c.redExplosive > 12) {
                c.order = 'attack';
                c.trainLane = null;
                showRadioToast(`🚀 SPRİNT TRENİ FİNALİ! ${c.name} sprinte fırladı!`);
            } else {
                const leadTrain = team.find(x => x.trainSlot === 0) || c;
                if (c.trainSlot === 0) {
                    baseSpeed += 2.1 + sTT * 0.85;
                    yellowDrain += 3.2 - sRes * 0.8;
                    targetLat = lane;
                } else {
                    const idealProg = leadTrain.progress - (c.trainSlot * 2.4) / WORLD_LENGTH;
                    const err = (idealProg - c.progress) * WORLD_LENGTH;
                    baseSpeed = Math.max(leadTrain.speed, baseSpeed * 0.85) + clamp(err * 1.6, -3.0, 3.5);
                    targetLat = lane;
                    yellowDrain += 0.55;
                }
            }
        } else if (c.order === 'echelon') {
            const team = getPlayerRiders().filter(x => x.order === 'echelon');
            const head = team.find(x => x.trainSlot === 0) || c;
            const windSide = crossWind >= 0 ? 1 : -1;
            if (c.trainSlot === 0) {
                baseSpeed += 1.9 + sTT * 0.9;
                yellowDrain += 2.6 - sRes * 0.7;
                targetLat = windSide * 2.8;
            } else {
                const idealProg = head.progress - (c.trainSlot * 1.9) / WORLD_LENGTH;
                const err = (idealProg - c.progress) * WORLD_LENGTH;
                baseSpeed = Math.max(head.speed, baseSpeed * 0.85) + clamp(err * 1.5, -2.8, 3.2);
                targetLat = clamp(windSide * (2.8 - c.trainSlot * 0.95), -4.2, 4.2);
                yellowDrain += 0.45;
            }
        } else if (c.order === 'attack') {
            const isClimb = road.grade > 0.03;
            const burst = isClimb ? (2.3 + sPun * 1.45) : (2.6 + sSpr * 1.65);
            if (c.redExplosive > 4 && c.yellowEffort > 6) {
                baseSpeed += burst;
                targetLat = -3.4; // Sola açılıp atak yap
                redDrain += isClimb ? (7.5 - sPun * 2.2) : (8.5 - sSpr * 2.5);
                yellowDrain += 2.8 - sRes * 0.8;
            } else {
                c.order = 'pace';
                if (c.team.isPlayer) showRadioToast(`😮‍💨 ${c.name}'in atağı sona erdi, tempoya geçiyor.`);
            }
        } else if (c.order === 'breakaway') {
            const sitting = c.breakawayRole === 'sit_on';
            if (sitting) {
                const wheel = breakawayRiders
                    .filter(o => o !== c && o.progress >= c.progress - 0.001)
                    .sort((a, b) => a.progress - b.progress)[0];
                if (wheel) {
                    const idealProg = wheel.progress - 1.8 / WORLD_LENGTH;
                    const err = (idealProg - c.progress) * WORLD_LENGTH;
                    baseSpeed = wheel.speed + clamp(err * 1.2, -1.6, 1.4);
                    targetLat = wheel.lateral;
                } else {
                    baseSpeed += 0.35;
                    targetLat = -1.2;
                }
                const inSitGroup = breakawayRiders.length >= 2 && breakawayRiders.includes(c);
                const relayDrain = (inSitGroup ? 1.55 : 2.35) - sRes * 0.6;
                yellowDrain += relayDrain * 0.50;
                yellowDrain -= 0.22;
            } else {
                baseSpeed += 1.55 + sTT * 0.95;
                targetLat = -1.6 + Math.sin(gameState.raceTime * 0.4 + c.index) * 0.6;
                // Kaçış grubunda rotasyon tasarrufu
                const inGroup = breakawayRiders.length >= 2 && breakawayRiders.includes(c);
                yellowDrain += (inGroup ? 1.55 : 2.35) - sRes * 0.6;
            }
            if (c.yellowEffort < 14) {
                c.order = 'conserve';
                c.breakawayRole = 'relay';
                c.sitOnTimer = 0;
            }
        } else if (c.order === 'chase') {
            const gap = (leaderProg - c.progress) * WORLD_LENGTH;
            if (gap > 6) {
                baseSpeed += 1.7 + sTT * 0.85;
                yellowDrain += 2.4 - sRes * 0.65;
                targetLat = 0.8;
            } else {
                c.order = 'conserve';
            }
        } else if (c.order === 'pace') {
            baseSpeed += 0.95 + sFlat * 0.55;
            yellowDrain += 1.35 - sRes * 0.45;
        } else {
            // Pelotonda koruma (conserve)
            const distFromPeloton = (pelotonProg - c.progress) * WORLD_LENGTH;
            baseSpeed += clamp(distFromPeloton * 0.12, -1.6, 1.8);
            // Pelotonda toparlanma (TOP statı)
            const recRate = (1.6 + sRec * 1.4) * (road.grade < 0 ? 1.5 : 1.0);
            yellowDrain -= recRate;
        }

        // Rüzgar direnci (DİR & ZK etkiler)
        const windDrag = (gameState.windSpeedKmh / 25) * (0.55 + Math.max(0, headWind) * 0.65 + Math.abs(crossWind) * 0.55);
        if (c.windExposed && !c.finished) {
            baseSpeed -= windDrag * (0.95 - sTT * 0.32);
            yellowDrain += windDrag * (1.25 - sRes * 0.45);
            // Eşelon aktifse korumasız rakipler ekstra yıpranır
            if (gameState.playerEchelonActive && !c.team.isPlayer && Math.abs(crossWind) > 0.35) {
                yellowDrain += 1.3;
                baseSpeed -= 0.7;
            }
        } else if (protectedByTeammate) {
            yellowDrain -= 0.9;
        }

        const weathered = applyWeatherPhysics(c, baseSpeed, yellowDrain, greenDrain, sdt);
        baseSpeed = weathered.baseSpeed;
        yellowDrain = weathered.yellowDrain;
        greenDrain = weathered.greenDrain;

        // Otomatik su içme (Yeşil bar %65 altına inince)
        if (c.bottles > 0 && c.greenStamina < heatDrinkThreshold() && c.bottleDrinkTimer <= 0) {
            c.bottles--;
            if (c.team.isPlayer) gameState.bottlesUsed++;
            c.greenStamina = Math.min(100, c.greenStamina + 16);
            c.yellowEffort = Math.min(100, c.yellowEffort + 10);
            c.bottleDrinkTimer = 14;
        }
        if (c.bottleDrinkTimer > 0) c.bottleDrinkTimer -= sdt;

        if (road.surface === 'pave') {
            const cobbleSkill = (sRes * 0.45 + sFlat * 0.3 + sDown * 0.25);
            baseSpeed -= 1.7 - cobbleSkill * 1.15;
            yellowDrain += 1.15 - cobbleSkill * 0.45;
        } else if (road.surface === 'gravel') {
            baseSpeed -= 1.15 - sDown * 0.45;
            if (road.curvature > 0.08) baseSpeed -= road.curvature * (1.1 - sDown * 0.7);
            yellowDrain += 0.55;
        }
        if (road.roadWidth < 8.2 && c.progress < frontCut - 0.002) {
            yellowDrain += 0.7;
            targetLat *= 0.55;
        }

        yellowDrain *= gelDrainFactor(c);

        // Enerji barlarını güncelle
        const pace = staminaClockScale();
        c.greenStamina = clamp(c.greenStamina - greenDrain * sdt * pace, 0, 100);
        c.yellowEffort = clamp(c.yellowEffort - yellowDrain * sdt * pace, 0, 100);
        if (redDrain > 0) {
            c.redExplosive = clamp(c.redExplosive - redDrain * sdt * pace, 0, 100);
        } else {
            // Kırmızı bar çok yavaş toparlanır
            c.redExplosive = clamp(c.redExplosive + (0.45 + sRec * 0.35) * sdt * pace, 0, 100);
        }

        const accordion = !c.finished && (road.curvature > 0.14 || road.grade > 0.035) && (c.order === 'conserve' || c.order === 'pace');
        if (accordion) {
            targetLat *= 0.38;
            if (c.progress < frontCut - 0.001) {
                const gapAhead = (frontCut - c.progress) * WORLD_LENGTH;
                if (gapAhead > 2.5) {
                    baseSpeed += 1.15;
                    yellowDrain += 1.35;
                }
            }
        }

        // Yorgunluk hız cezası
        if (c.greenStamina < 25) baseSpeed *= (0.76 + (c.greenStamina / 25) * 0.24);
        if (c.yellowEffort < 12) baseSpeed *= 0.80;
        baseSpeed = clamp(baseSpeed, 3.8, 22.5);

        // İvmelenme (HIZ statı belirler)
        const accelRate = 1.6 + sAcc * 2.2;
        c.speed = damp(c.speed, baseSpeed, accelRate, sdt);
        c.speedKmh = Math.round(speedToKmh(c.speed));
        c.maxSpeedKmh = Math.max(c.maxSpeedKmh, c.speedKmh);
        if (!c.finished && c.progress > pelotonProg + 0.012) {
            c.breakawayKm += (c.speed * sdt) / WORLD_LENGTH * STAGE_KM;
        }

        // İlerleme & Yanal hareket
        c.progress = clamp(c.progress + (c.speed * sdt) / WORLD_LENGTH, 0, 0.999);
        c.targetLateral = clamp(targetLat, -road.roadWidth * 0.42, road.roadWidth * 0.42);
        c.lateral = damp(c.lateral, c.targetLateral, 2.6, sdt);

        if (!c.finished && c.progress >= FINISH_PROGRESS) {
            c.finished = true;
            recordFinish(c, prevProgress, prevRaceTime, sdt);
            gameState.finishList.push(c);
            if (gameState.photoFinishActive && gameState.finishList.length >= 2) gameState.photoFinishHold = 1.5;
            awardFinishSprintPoints(c);
            if (gameState.finishList.length === 1) {
                playVictory();
                showRadioToast(`🏁 ETAP ŞAMPİYONU: ${c.name} (${c.team.name})!`);
            }
        }
    }

    if (!gameState.raceFinished && gameState.finishList.length >= 8 && !shouldHoldFinishModal()) {
        openFinishModal();
    }

    // Yumuşak çarpışma ayrıştırması (bisikletçiler iç içe geçmesin)
    for (let i = 0; i < gameState.cyclists.length; i++) {
        for (let j = i + 1; j < gameState.cyclists.length; j++) {
            const a = gameState.cyclists[i], b = gameState.cyclists[j];
            const dz = (a.progress - b.progress) * WORLD_LENGTH;
            const dx = a.lateral - b.lateral;
            if (Math.abs(dz) < 1.9 && Math.abs(dx) < 0.82) {
                const push = (0.82 - Math.abs(dx)) * 0.5 * (dx >= 0 ? 1 : -1);
                const limitA = sampleRoad(a.progress, limitSampleA).roadWidth * 0.43;
                const limitB = sampleRoad(b.progress, limitSampleB).roadWidth * 0.43;
                a.lateral = clamp(a.lateral + push * 0.45, -limitA, limitA);
                b.lateral = clamp(b.lateral - push * 0.45, -limitB, limitB);
            }
        }
    }

    // 3D pozisyon, yönelim ve animasyonları uygula
    const sorted = gameState.cyclists.slice().sort((a, b) => {
        if (a.finished && b.finished) {
            const at = a.officialTime || a.exactFinishTime || a.finishTime;
            const bt = b.officialTime || b.exactFinishTime || b.finishTime;
            return at - bt;
        }
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.progress - a.progress;
    });
    sorted.forEach((c, idx) => { c.rank = idx + 1; });

    poseFrame += 1;
    for (let i = 0; i < gameState.cyclists.length; i++) {
        const c = gameState.cyclists[i];
        const road = sampleRoad(c.progress, poseSample);
        worldPos.copy(road.pos).addScaledVector(road.right, c.lateral);
        worldPos.y += 0.08;
        if (road.surface === 'pave') worldPos.y += Math.sin(performance.now() * 0.04 + c.index) * 0.028;
        c.root.position.copy(worldPos);

        lookTarget.copy(worldPos).add(road.tan);
        c.root.lookAt(lookTarget);

        c.headTurn = damp(c.headTurn, (c.order === 'conserve' && leaderProg > c.progress + 0.004) ? 0.25 : 0, 3, sdt);
        const selected = gameState.selectedCyclist === c;
        const cam = gameState.camera;
        const farIk = !selected && !!cam && c.root.position.distanceToSquared(cam.position) > 45 * 45;
        const fullIk = !farIk || ((c.index + poseFrame) % 2 === 0);
        c.updatePose(sdt, fullIk);
    }

    // 3D Takım Arabasını güncelle (Pelotonun 26 birim arkasında)
    if (gameState.teamCar) {
        const servicing = updateTeamCarService(sdt, pelotonProg);
        if (!servicing) {
        const targetCarProg = clamp(pelotonProg - 28 / WORLD_LENGTH, 0.002, 0.96);
        const prevProg = gameState.teamCar!.progress;
        gameState.teamCar!.progress = damp(gameState.teamCar!.progress, targetCarProg, 1.4, sdt);
        gameState.teamCar!.speed = ((gameState.teamCar!.progress - prevProg) * WORLD_LENGTH) / Math.max(sdt, 0.001);
        gameState.teamCar!.lateral = 2.2;
        }

        const carRoad = sampleRoad(gameState.teamCar!.progress, carSample);
        carPos.copy(carRoad.pos).addScaledVector(carRoad.right, gameState.teamCar!.lateral);
        carPos.y += 0.08;
        gameState.teamCar.mesh.position.copy(carPos);
        carLook.copy(carPos).add(carRoad.tan);
        gameState.teamCar.mesh.lookAt(carLook);

        gameState.teamCar.wheels.forEach(w => { w.rotation.x += (gameState.teamCar!.speed / 0.36) * sdt; });
        const blink = Math.sin(performance.now() * 0.015) > 0;
        gameState.teamCar.beaconMat.color.setHex(blink ? 0xfbbf24 : 0xd97706);
    }

    // İnekler, buzağılar ve seyircilerin canlı animasyonları
    updateLivingWorld(sdt);

    // Rüzgar esintisi çizgileri (Odak çevresinde akar)
    const focusObj = (gameState.followTeamCar && gameState.teamCar) ? gameState.teamCar.mesh : (gameState.selectedCyclist ? gameState.selectedCyclist.root : null);
    if (focusObj) {
        const wdx = Math.sin(gameState.windAngle) * (gameState.windSpeedKmh * 0.85);
        const wdz = Math.cos(gameState.windAngle) * (gameState.windSpeedKmh * 0.85);
        const windMesh = gameState.windMesh;
        if (windMesh) {
            for (let i = 0; i < windMesh.count; i++) {
                const data = windMesh.userData['w' + i] as { ox: number; oy: number; oz: number; spd: number };
                data.ox += wdx * data.spd * sdt;
                data.oz += wdz * data.spd * sdt;
                if (data.ox > 32) data.ox -= 64;
                if (data.ox < -32) data.ox += 64;
                if (data.oz > 32) data.oz -= 64;
                if (data.oz < -32) data.oz += 64;
                windDummy.position.set(
                    focusObj.position.x + data.ox,
                    focusObj.position.y + data.oy,
                    focusObj.position.z + data.oz
                );
                windDummy.rotation.y = gameState.windAngle;
                windDummy.updateMatrix();
                windMesh.setMatrixAt(i, windDummy.matrix);
            }
            windMesh.instanceMatrix.needsUpdate = true;
        }
    }
}
