import * as THREE from 'three';
import { clamp, damp } from '../engine/math';
import { gameState } from '../state/gameState';
import { FINISH_PROGRESS } from '../data/constants';
import { createRoadSample, sampleRoad } from './road';
import { updateSkyDome } from './graphics';

const roadSample = createRoadSample();
const finishSample = createRoadSample();
const desiredPos = new THREE.Vector3();
const desiredLook = new THREE.Vector3();
const headWorld = new THREE.Vector3();
const lastShadowFocus = new THREE.Vector3(9999, 9999, 9999);

export function updateCamera(dt: number): void {
    const targetObj = (gameState.followTeamCar && gameState.teamCar) ? gameState.teamCar.mesh : (gameState.selectedCyclist ? gameState.selectedCyclist.root : null);
    if (!targetObj) {
        const start = sampleRoad(0.03, roadSample);
        gameState.camera!.position.set(start.pos.x + 18, start.pos.y + 28, start.pos.z + 24);
        gameState.camera!.lookAt(start.pos);
        updateSkyDome();
        return;
    }

    const prog = (gameState.followTeamCar && gameState.teamCar) ? gameState.teamCar!.progress : gameState.selectedCyclist!.progress;
    const road = sampleRoad(prog, roadSample);
    const focusPos = targetObj.position;

    if (gameState.sunLight && gameState.sunLight.castShadow && focusPos.distanceToSquared(lastShadowFocus) > 2.25) {
        gameState.sunLight.position.set(focusPos.x + 42, focusPos.y + 75, focusPos.z + 32);
        gameState.sunLight.target.position.copy(focusPos);
        gameState.sunLight.target.updateMatrixWorld();
        lastShadowFocus.copy(focusPos);
    }

    let distBack = 20, heightUp = 36, lookAhead = 12;
    if (gameState.camModeIdx === 1) {
        distBack = 16; heightUp = 14; lookAhead = 10;
    } else if (gameState.camModeIdx === 2) {
        distBack = 7.5; heightUp = 4.2; lookAhead = 6;
    }

    const baseYaw = Math.atan2(road.tan.x, road.tan.z) + gameState.userYawOffset;
    const pitchAdj = clamp(gameState.userPitchOffset, -0.35, 0.45);
    desiredPos.set(
        focusPos.x - Math.sin(baseYaw) * distBack,
        focusPos.y + heightUp * (1 + pitchAdj),
        focusPos.z - Math.cos(baseYaw) * distBack
    );
    desiredLook.copy(focusPos).addScaledVector(road.tan, lookAhead);
    desiredLook.y += 1.0;
    if (gameState.photoFinishActive) {
        desiredPos.addScaledVector(road.right, 7.5);
        desiredPos.y -= 1.2;
        desiredLook.copy(sampleRoad(FINISH_PROGRESS, finishSample).pos);
        desiredLook.y += 1.1;
    }

    const posAlpha = 1 - Math.exp(-5.0 * dt);
    const lookAlpha = 1 - Math.exp(-6.5 * dt);
    gameState.camPosCurrent.lerp(desiredPos, posAlpha);
    gameState.camLookCurrent.lerp(desiredLook, lookAlpha);
    gameState.camera!.position.copy(gameState.camPosCurrent);
    gameState.camera!.lookAt(gameState.camLookCurrent);
    updateSkyDome();

    const targetFov = (!gameState.followTeamCar && gameState.selectedCyclist && gameState.selectedCyclist.order === 'attack') ? 54 : 46;
    gameState.camera!.fov = damp(gameState.camera!.fov, targetFov, 4, dt);
    gameState.camera!.updateProjectionMatrix();

    const tagEl = document.getElementById('floating-rider-tag');
    if (tagEl && gameState.selectedCyclist && !gameState.followTeamCar && !document.body.classList.contains('hud-hidden')) {
        headWorld.copy(gameState.selectedCyclist.root.position);
        headWorld.y += 2.25;
        headWorld.project(gameState.camera!);
        if (headWorld.z < 1) {
            const sx = (headWorld.x * 0.5 + 0.5) * window.innerWidth;
            const sy = (-headWorld.y * 0.5 + 0.5) * window.innerHeight;
            tagEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
            tagEl.classList.remove('hidden');
        } else {
            tagEl.classList.add('hidden');
        }
    } else if (tagEl) {
        tagEl.classList.add('hidden');
    }
}
