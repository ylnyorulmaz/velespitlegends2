import * as THREE from 'three';
import { WORLD_LENGTH, FINISH_PROGRESS, speedToKmh } from '../data/constants';
import { createRoadSample, sampleRoad } from '../scene/road';

const eventSample = createRoadSample();
import { clamp, lerp } from './math';
import { gameState } from '../state/gameState';
import type { Cyclist } from '../scene/cyclist';
import { getPelotonProgress, getPlayerRiders, showRadioToast } from './orders';
import { playPuncture, playServiceDone, playShutter } from '../audio/soundEngine';
import { markThreeKmProtection } from './raceGroups';
import { STAGE_KM } from '../data/constants';
import { horizonColor } from '../scene/graphics';
import { setWetRoadRain } from '../scene/wetRoad';


export function resetDynamicEvents(): void {
    gameState.weather = 'clear';
    gameState.weatherBlend = 0;
    gameState.weatherRolled = false;
    gameState.playerPunctureUsed = false;
    gameState.rivalPunctureUsed = false;
    gameState.serviceRider = null;
    gameState.domestiqueHelper = null;
    gameState.crisisRider = null;
    gameState.crisisTimer = 0;
    gameState.photoFinishActive = false;
    gameState.photoFinishGap = 0;
    gameState.photoFinishHold = 0;
    gameState.finishFlash = 0;
    hideCrisisCard();
}

export function weatherLabel(): string {
    if (gameState.weather === 'rain') return '🌧️ Yağmur • Kaygan!';
    if (gameState.weather === 'heatwave') return '🔥 36°C • 2x Su!';
    return '☀️ 22°C';
}

export function cycleWeather(): void {
    const next = gameState.weather === 'clear' ? 'rain' : gameState.weather === 'rain' ? 'heatwave' : 'clear';
    setWeather(next);
}

export function setWeather(next: 'clear' | 'rain' | 'heatwave'): void {
    gameState.weather = next;
    if (next === 'rain') showRadioToast('🌧️ Yağmur başladı! Zemin kaygan, iniş statı kritik.');
    else if (next === 'heatwave') showRadioToast('🔥 Sıcak dalgası bastırdı! Su tüketimi 2 katına çıktı — domestiklerini matara için hazır tut!');
    else showRadioToast('☀️ Hava açtı.');
}

function freshestDomestique(teamId: string, except: Cyclist, minYellow = 0): Cyclist | null {
    const list = gameState.cyclists
        .filter(c => c.team.id === teamId && c !== except && !c.finished && c.role === 'Domestik' && c.mechanicalState === 'none' && c.yellowEffort >= minYellow)
        .sort((a, b) => b.yellowEffort - a.yellowEffort || b.greenStamina - a.greenStamina);
    return list[0] || null;
}

function threeKmProgress(): number {
    return Math.max(0.05, (STAGE_KM - 3) / STAGE_KM);
}

function applyThreeKmRule(rider: Cyclist, kind: string): void {
    if (rider.progress < threeKmProgress() || rider.is3KmProtected) return;
    markThreeKmProtection(rider, rider.progress);
    showRadioToast(`🛡️ 3 KM Kuralı! ${rider.name} son 3 km'de ${kind} yaşadı — girdiği grubun süresi yazılacak, zaman cezası yok!`);
}

export function triggerPuncture(rider: Cyclist, force = false): void {
    if (rider.finished || rider.mechanicalState !== 'none') return;
    if (!force && (rider.progress < 0.15 || rider.progress > 0.78)) return;
    rider.mechanicalState = 'puncture_stopping';
    rider.order = 'conserve';
    rider.speed = Math.min(rider.speed, 6);
    if (rider.team.isPlayer) gameState.serviceRider = rider;
    if (rider.team.isPlayer) {
        gameState.playerPunctureUsed = true;
        gameState.crisisRider = rider;
        gameState.crisisTimer = 8;
        gameState.crisisPrevSpeed = gameState.simSpeed;
        if (gameState.simSpeed > 1) {
            gameState.simSpeed = 1;
            const speedText = document.getElementById('speed-text');
            if (speedText) speedText.textContent = '1.0x Hız';
        }
        showCrisisCard(rider);
    } else {
        gameState.rivalPunctureUsed = true;
        const helper = freshestDomestique(rider.team.id, rider);
        if (helper && (rider.role === 'Lider' || rider.role === 'Sprinter' || rider.role === 'Tırmanış')) {
            gameState.domestiqueHelper = helper;
            helper.order = 'protect';
            helper.protectTarget = rider;
        }
    }
    playPuncture();
    showRadioToast(`🚨 ${rider.name} LASTİK PATLATTI!`);
    applyThreeKmRule(rider, 'lastik');
}

export function resolveCrisis(sendHelper: boolean): void {
    const rider = gameState.crisisRider;
    hideCrisisCard();
    gameState.crisisRider = null;
    gameState.crisisTimer = 0;
    if (!rider) return;
    if (gameState.crisisPrevSpeed > 1) {
        gameState.simSpeed = gameState.crisisPrevSpeed;
        const speedText = document.getElementById('speed-text');
        if (speedText) speedText.textContent = gameState.simSpeed.toFixed(1) + 'x Hız';
        gameState.crisisPrevSpeed = 1;
    }
    if (sendHelper) {
        const helper = freshestDomestique(rider.team.id, rider, 30);
        if (helper) {
            gameState.domestiqueHelper = helper;
            helper.order = 'protect';
            helper.protectTarget = rider;
            showRadioToast(`🤝 ${helper.name}, ${rider.name} için geri düşüyor!`);
            return;
        }
    }
    showRadioToast(`🏃 ${rider.name} tek başına pelotona dönecek.`);
}

function showCrisisCard(rider: Cyclist): void {
    const card = document.getElementById('crisis-card');
    const msg = document.getElementById('crisis-msg');
    const helperBtn = document.getElementById('crisis-helper');
    if (!card || !msg || !helperBtn) return;
    const helper = freshestDomestique(rider.team.id, rider, 30);
    msg.textContent = `🚨 ${rider.name} LASTİK PATLATTI! Takım arabası yolda (3 sn). Destek gönderilsin mi?`;
    helperBtn.textContent = helper ? `🤝 Domestik Gönder (${helper.name})` : '🤝 Dinç domestik yok (sarı bar < 30)';
    card.classList.remove('hidden');
}

function hideCrisisCard(): void {
    document.getElementById('crisis-card')?.classList.add('hidden');
}

export function applyMechanicalMotion(c: Cyclist, sdt: number): boolean {
    if (c.mechanicalState === 'none' && c.slipTimer <= 0) return false;

    if (c.slipTimer > 0) {
        c.slipTimer = Math.max(0, c.slipTimer - sdt);
        c.speed = Math.max(3.2, c.speed * 0.92);
    }

    if (c.mechanicalState === 'puncture_stopping') {
        c.speed = lerp(c.speed, 0.4, clamp(sdt * 2.4, 0, 1));
        c.speedKmh = Math.round(speedToKmh(c.speed));
        c.targetLateral = sampleRoad(c.progress, eventSample).roadWidth * 0.40;
        c.lateral = lerp(c.lateral, c.targetLateral, clamp(sdt * 2.2, 0, 1));
        c.progress = clamp(c.progress + (c.speed * sdt) / WORLD_LENGTH, 0, 0.999);
        if (c.speed < 1.1) c.mechanicalState = 'servicing';
        return true;
    }

    if (c.mechanicalState === 'servicing') {
        c.speed = 0;
        c.targetLateral = sampleRoad(c.progress, eventSample).roadWidth * 0.40;
        c.lateral = lerp(c.lateral, c.targetLateral, clamp(sdt * 3, 0, 1));
        const car = gameState.teamCar;
        const carNear = !!car && Math.abs(car.progress - c.progress) * WORLD_LENGTH < 6;
        if (carNear || !c.team.isPlayer) {
            c.serviceTimer += sdt;
            if (c.serviceTimer >= 3) {
                c.mechanicalState = 'chasing_back';
                c.serviceTimer = 0;
                c.speed = 8;
                if (gameState.serviceRider === c) gameState.serviceRider = null;
                gameState.activeCarStatus = 'Hazır';
                playServiceDone();
                showRadioToast(`🔧 ${c.name} tekerleği değişti, pelotona dönüyor!`);
            }
        }
        return true;
    }

    if (c.mechanicalState === 'chasing_back') {
        const peloton = getPelotonProgress();
        const sTT = (c.stats.tt - 60) / 39;
        c.speed = lerp(c.speed, 14.5 + sTT * 1.4, clamp(sdt * 2, 0, 1));
        c.targetLateral = 2.4;
        c.lateral = lerp(c.lateral, c.targetLateral, clamp(sdt * 2.4, 0, 1));
        c.progress = clamp(c.progress + (c.speed * sdt) / WORLD_LENGTH, 0, 0.999);
        c.yellowEffort = clamp(c.yellowEffort - 1.8 * sdt, 0, 100);
        if (c.progress >= peloton - 0.004) {
            c.mechanicalState = 'none';
            c.order = 'conserve';
            if (gameState.domestiqueHelper?.protectTarget === c) {
                gameState.domestiqueHelper.order = 'conserve';
                gameState.domestiqueHelper = null;
            }
        }
        return true;
    }

    return false;
}

export function updateTeamCarService(sdt: number, pelotonProg: number): boolean {
    const rider = gameState.serviceRider;
    const car = gameState.teamCar;
    if (!rider || !car || rider.mechanicalState === 'none' || rider.mechanicalState === 'chasing_back') return false;
    const target = clamp(rider.progress - 2.2 / WORLD_LENGTH, 0.002, 0.98);
    const prev = car.progress;
    car.progress = lerp(car.progress, target, clamp(sdt * 2.6, 0, 1));
    car.speed = ((car.progress - prev) * WORLD_LENGTH) / Math.max(sdt, 0.001);
    car.lateral = rider.lateral - 1.3;
    gameState.activeCarStatus = rider.mechanicalState === 'servicing'
        ? `🔧 ${Math.max(0, 3 - rider.serviceTimer).toFixed(1)}s`
        : `${rider.name} servise gidiyor`;
    void pelotonProg;
    return true;
}

export function applyWeatherPhysics(c: Cyclist, baseSpeed: number, yellowDrain: number, greenDrain: number, sdt: number): { baseSpeed: number; yellowDrain: number; greenDrain: number } {
    const rain = gameState.weather === 'rain' ? Math.max(gameState.weatherBlend, 0.35) : 0;
    const heat = gameState.weather === 'heatwave' ? Math.max(gameState.weatherBlend, 0.35) : 0;
    let speed = baseSpeed;
    let yellow = yellowDrain;
    let green = greenDrain;

    if (rain > 0) {
        const sDown = (c.stats.downhill - 60) / 39;
        if (c.currentCurvature > 0.12 || c.currentGrade < -0.015) {
            const loss = (c.currentCurvature > 0.12 ? c.currentCurvature * 1.8 : 0) + (c.currentGrade < -0.015 ? -c.currentGrade * 18 : 0);
            speed -= loss * rain * (1.15 - sDown * 0.7);
        }
        const risky = (c.order === 'attack' || c.order === 'chase') && c.stats.downhill < 78 && (c.currentCurvature > 0.12 || c.currentGrade < -0.02);
        const slipRate = 0.72 * rain;
        if (risky && c.slipTimer <= 0 && Math.random() < 1 - Math.exp(-slipRate * sdt)) {
            c.slipTimer = 2;
            speed *= 0.72;
            showRadioToast(`🌧️ ${c.name} ıslak virajda kaydı! İniş (İNİ) statı kritik!`);
            applyThreeKmRule(c, 'kayma');
        }
    }

    if (heat > 0) {
        green *= 1 + heat;
        if (c.bottles <= 0) yellow += 0.9 * heat;
    }

    return { baseSpeed: speed, yellowDrain: yellow, greenDrain: green };
}

export function heatDrinkThreshold(): number {
    return gameState.weather === 'heatwave' ? 78 : 65;
}

export function updateDynamicEvents(sdt: number, realDt: number): void {
    if (gameState.crisisRider) {
        const state = gameState.crisisRider.mechanicalState;
        if (state !== 'puncture_stopping' && state !== 'servicing') {
            hideCrisisCard();
            gameState.crisisRider = null;
            gameState.crisisTimer = 0;
            if (gameState.crisisPrevSpeed > 1) {
                gameState.simSpeed = gameState.crisisPrevSpeed;
                const speedText = document.getElementById('speed-text');
                if (speedText) speedText.textContent = gameState.simSpeed.toFixed(1) + 'x Hız';
                gameState.crisisPrevSpeed = 1;
            }
        }
    }
    if (gameState.crisisTimer > 0) {
        gameState.crisisTimer -= sdt;
        if (gameState.crisisTimer <= 0 && gameState.crisisRider) resolveCrisis(false);
    }

    const leader = gameState.cyclists.reduce((best, c) => (c.progress > best.progress ? c : best), gameState.cyclists[0]);
    if (!gameState.weatherRolled && leader && leader.progress >= 0.28) {
        gameState.weatherRolled = true;
        const roll = Math.random();
        if (roll < 0.34) setWeather('rain');
        else if (roll < 0.62) setWeather('heatwave');
    }
    const targetBlend = gameState.weather === 'clear' ? 0 : 1;
    gameState.weatherBlend = lerp(gameState.weatherBlend, targetBlend, clamp(sdt / 3.4, 0, 1));

    const paveBoost = leader && sampleRoad(leader.progress, eventSample).surface === 'pave' ? 1.85 : 1;
    const playerRate = 0.00115 * paveBoost;
    const rivalRate = 0.0022 * paveBoost;
    if (!gameState.playerPunctureUsed && leader && leader.progress > 0.16 && leader.progress < 0.82 && Math.random() < 1 - Math.exp(-playerRate * sdt)) {
        const players = getPlayerRiders().filter(c => !c.finished && c.mechanicalState === 'none');
        const pick = players[Math.floor(Math.random() * players.length)];
        if (pick) triggerPuncture(pick, true);
    } else if (!gameState.rivalPunctureUsed && leader && leader.progress > 0.30 && leader.progress < 0.68 && Math.random() < 1 - Math.exp(-rivalRate * sdt)) {
        const rivals = gameState.cyclists.filter(c => !c.team.isPlayer && !c.finished && c.mechanicalState === 'none' && c.role === 'Lider');
        if (rivals[0]) triggerPuncture(rivals[0]);
    }

    if (gameState.domestiqueHelper && gameState.serviceRider) {
        const helper = gameState.domestiqueHelper;
        const rider = gameState.serviceRider;
        helper.order = 'protect';
        helper.protectTarget = rider;
    }

    maybeStartPhotoFinish();
    if (gameState.photoFinishHold > 0) {
        gameState.photoFinishHold -= realDt;
    }
    if (gameState.finishFlash > 0) gameState.finishFlash = Math.max(0, gameState.finishFlash - realDt);
}

function maybeStartPhotoFinish(): void {
    if (gameState.photoFinishActive || gameState.cyclists.length < 2) return;
    const ranked = gameState.cyclists.slice().sort((a, b) => b.progress - a.progress);
    const first = ranked[0];
    const second = ranked[1];
    if (first.progress < 0.972) return;
    const gapM = (first.progress - second.progress) * WORLD_LENGTH;
    const gapT = gapM / Math.max(second.speed, 1);
    if (gapM < 6.5 || gapT < 0.45) {
        gameState.photoFinishActive = true;
        gameState.photoFinishGap = gapM;
        playShutter();
        showRadioToast('📸 FOTO-FİNİŞ! Son metreler ağır çekimde.');
    }
}

export function recordFinish(c: Cyclist, prevProgress: number, prevRaceTime: number, sdt: number): void {
    const span = Math.max(0.000001, c.progress - prevProgress);
    const frac = clamp((FINISH_PROGRESS - prevProgress) / span, 0, 1);
    c.exactFinishTime = prevRaceTime + frac * sdt;
    c.finishTime = c.exactFinishTime;
    c.officialTime = c.exactFinishTime;
    if (gameState.photoFinishActive) {
        gameState.finishFlash = 0.18;
    }
}

export function shouldHoldFinishModal(): boolean {
    return gameState.photoFinishActive && (gameState.finishList.length < 2 || gameState.photoFinishHold > 0);
}

export function photoFinishSlow(): number {
    return gameState.photoFinishActive && gameState.finishList.length < 2 ? 0.30 : 1;
}

export function applyWeatherLook(): void {
    const scene = gameState.scene;
    if (!scene) return;
    const rain = gameState.weather === 'rain' ? gameState.weatherBlend : 0;
    const heat = gameState.weather === 'heatwave' ? gameState.weatherBlend : 0;
    const horizon = horizonColor(rain, heat);
    if (!gameState.skyDome) scene.background = horizon.clone();
    if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(horizon);
    }
    if (gameState.sunLight) {
        gameState.sunLight.intensity = lerp(1.08, 0.58, rain) + heat * 0.1;
        gameState.sunLight.color.set(heat > 0.2 ? 0xffd7a1 : 0xfff1d2);
    }
    if (gameState.hemiLight) {
        gameState.hemiLight.intensity = lerp(0.66, 0.42, rain);
        gameState.hemiLight.color.set(0xd7e7f5);
        gameState.hemiLight.groundColor.set(0x8a6238);
    }
    if (gameState.roadMaterial) {
        gameState.roadMaterial.roughness = lerp(0.88, 0.35, rain);
        gameState.roadMaterial.metalness = lerp(0.05, 0.22, rain);
    }
    setWetRoadRain(gameState.graphicsQuality === 'low' ? 0 : rain);
}
