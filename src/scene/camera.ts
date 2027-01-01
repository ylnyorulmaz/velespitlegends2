import * as THREE from 'three';
import { clamp, lerp } from '../engine/math';
import { gameState } from '../state/gameState';
import { FINISH_PROGRESS } from '../data/constants';
import { sampleRoad } from './road';
import { updateSkyDome } from './graphics';

// ===================== KAMERA & GÖLGE TAKİBİ =====================
export function updateCamera(dt: number): void {
    const targetObj = (gameState.followTeamCar && gameState.teamCar) ? gameState.teamCar.mesh : (gameState.selectedCyclist ? gameState.selectedCyclist.root : null);
    if (!targetObj) {
        const start = sampleRoad(0.03);
        gameState.camera!.position.set(start.pos.x + 18, start.pos.y + 28, start.pos.z + 24);
        gameState.camera!.lookAt(start.pos);
        updateSkyDome();
        return;
    }

    const prog = (gameState.followTeamCar && gameState.teamCar) ? gameState.teamCar!.progress : gameState.selectedCyclist!.progress;
    const road = sampleRoad(prog);
    const focusPos = targetObj.position.clone();

    // Güneş gölgesini takip ettir (gölgeler hiç kesilmez)
    if (gameState.sunLight) {
        gameState.sunLight.position.set(focusPos.x + 42, focusPos.y + 75, focusPos.z + 32);
        gameState.sunLight.target.position.copy(focusPos);
        gameState.sunLight.target.updateMatrixWorld();
    }

    // 3 Kamera Modu
    let distBack = 20, heightUp = 36, lookAhead = 12;
    if (gameState.camModeIdx === 1) { // Helikopter
        distBack = 16; heightUp = 14; lookAhead = 10;
    } else if (gameState.camModeIdx === 2) { // Yakın Takip
        distBack = 7.5; heightUp = 4.2; lookAhead = 6;
    }

    const baseYaw = Math.atan2(road.tan.x, road.tan.z) + gameState.userYawOffset;
    const pitchAdj = clamp(gameState.userPitchOffset, -0.35, 0.45);
    const desiredPos = new THREE.Vector3(
        focusPos.x - Math.sin(baseYaw) * distBack,
        focusPos.y + heightUp * (1 + pitchAdj),
        focusPos.z - Math.cos(baseYaw) * distBack
    );
    const desiredLook = focusPos.clone().addScaledVector(road.tan, lookAhead);
    desiredLook.y += 1.0;
    if (gameState.photoFinishActive) {
        desiredPos.addScaledVector(road.right, 7.5);
        desiredPos.y -= 1.2;
        desiredLook.copy(sampleRoad(FINISH_PROGRESS).pos);
        desiredLook.y += 1.1;
    }

    gameState.camPosCurrent.lerp(desiredPos, clamp(dt * 5.0, 0, 1));
    gameState.camLookCurrent.lerp(desiredLook, clamp(dt * 6.5, 0, 1));
    gameState.camera!.position.copy(gameState.camPosCurrent);
    gameState.camera!.lookAt(gameState.camLookCurrent);
    updateSkyDome();

    // Atak sırasında hafif FOV genişlemesi
    const targetFov = (!gameState.followTeamCar && gameState.selectedCyclist && gameState.selectedCyclist.order === 'attack') ? 54 : 46;
    gameState.camera!.fov = lerp(gameState.camera!.fov, targetFov, clamp(dt * 4, 0, 1));
    gameState.camera!.updateProjectionMatrix();

    // 3D Üstü Yüzen Etiket Konumlandırma
    const tagEl = document.getElementById('floating-rider-tag');
    if (tagEl && gameState.selectedCyclist && !gameState.followTeamCar && !document.body.classList.contains('hud-hidden')) {
        const headWorld = gameState.selectedCyclist.root.position.clone();
        headWorld.y += 2.25;
        headWorld.project(gameState.camera!);
        if (headWorld.z < 1) {
            const sx = (headWorld.x * 0.5 + 0.5) * window.innerWidth;
            const sy = (-headWorld.y * 0.5 + 0.5) * window.innerHeight;
            tagEl.style.left = sx + 'px';
            tagEl.style.top = sy + 'px';
            tagEl.classList.remove('hidden');
        } else {
            tagEl.classList.add('hidden');
        }
    } else if (tagEl) {
        tagEl.classList.add('hidden');
    }
}
