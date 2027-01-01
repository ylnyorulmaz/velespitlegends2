import { TEAMS } from '../data/teams';
import { gameState } from '../state/gameState';
import { Cyclist } from '../scene/cyclist';
import { createTeamCar } from '../scene/teamCar';
import { buildRosterDOM, selectCyclist } from '../ui/hud';
import { showRadioToast } from './orders';
import { resetTeamAI } from '../ai/teamAI';
import { bindRiderEffects } from '../scene/effects';
import { resetDynamicEvents } from './dynamicEvents';
import { applyEnvReflections } from '../scene/graphics';
import { disposeObject } from '../scene/world';
import { buildRiderBatches, clearRiderBatches } from '../scene/riderBatch';

// ===================== YARIŞ BAŞLATMA / SIFIRLAMA =====================
export function spawnRaceEntities(): void {
    // Eski bisikletçileri temizle
    gameState.cyclists.forEach(c => {
        gameState.scene!.remove(c.root);
        disposeObject(c.root);
    });
    clearRiderBatches();
    gameState.cyclists = [];
    if (gameState.teamCar) {
        gameState.scene!.remove(gameState.teamCar.mesh);
        disposeObject(gameState.teamCar.mesh);
    }

    gameState.raceTime = 0;
    gameState.raceFinished = false;
    gameState.komClaimed = false;
    gameState.komWinner = null;
    gameState.finishList = [];
    gameState.intermediateOrder = [];
    gameState.intermediateWarned = false;
    gameState.sitOnReacted = false;
    gameState.carBottles = 14;
    gameState.playerTrainActive = false;
    gameState.playerEchelonActive = false;
    gameState.followTeamCar = false;
    gameState.activeCarStatus = 'Hazır';
    resetTeamAI();
    resetDynamicEvents();
    gameState.flammePassed = false;
    gameState.threeKmActive = false;
    gameState.bottlesUsed = 0;
    gameState.gelsUsed = 0;
    gameState.echelonUsed = false;
    gameState.trainUsed = false;
    gameState.radioLog = [];
    document.getElementById('finish-modal')!.classList.add('hidden');

    let idx = 0;
    TEAMS.forEach((team, tIdx) => {
        team.riders.forEach((rDef, rIdx) => {
            const c = new Cyclist(team, rDef, idx);
            // Başlangıç grid dizilimi
            const row = Math.floor(idx / 6);
            const col = idx % 6;
            c.progress = 0.022 - row * 0.0016;
            c.lateral = (col - 2.5) * 1.45;
            c.targetLateral = c.lateral;
            gameState.cyclists.push(c);
            idx++;
        });
    });

    gameState.teamCar = createTeamCar();
    gameState.cyclists.forEach(c => applyEnvReflections(c.root, 0.75));
    buildRiderBatches();
    applyEnvReflections(gameState.teamCar.mesh, 0.85);
    bindRiderEffects();
    buildRosterDOM();
    selectCyclist(gameState.cyclists[0]);
    if (gameState.raceLive) showRadioToast('🏁 Etap başladı! Takımını yönetmek için telsiz komutlarını kullan.');
}
