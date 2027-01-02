import * as THREE from 'three';
import { CAM_MODES } from '../data/constants';
import { clamp } from '../engine/math';
import { gameState } from '../state/gameState';
import { issueOrder, getPlayerRiders, showRadioToast } from '../engine/orders';
import { spawnRaceEntities } from '../engine/race';
import { setMasterVolume, syncMute, unlockAudio } from '../audio/soundEngine';
import { selectCyclist, updateHUD, updateCommandButtonsUI } from './hud';
import { setBreakawayRole, takeGel } from '../engine/tactics';
import { cycleWeather, resolveCrisis, triggerPuncture } from '../engine/dynamicEvents';
import { openBriefing, repeatCurrentCourse } from './briefing';
import type { Cyclist } from '../scene/cyclist';
import { applyGraphicsQuality, setFpsVisible, type GraphicsQuality } from '../scene/graphics';
import { resizeBloom } from '../scene/bloom';

// ===================== ETKİLEŞİM & OLAY DİNLEYİCİLERİ =====================
export function bindEvents(): void {
    // Telsiz komutları
    ['conserve', 'pace', 'attack', 'breakaway', 'chase', 'bidon', 'protect', 'train', 'echelon'].forEach(cmd => {
        const btn = document.getElementById('cmd-' + cmd);
        if (btn) btn.addEventListener('click', () => issueOrder(cmd));
    });

    document.getElementById('cmd-relay')?.addEventListener('click', () => {
        setBreakawayRole('relay');
        updateCommandButtonsUI();
        updateHUD();
    });
    document.getElementById('cmd-sit-on')?.addEventListener('click', () => {
        setBreakawayRole('sit_on');
        updateCommandButtonsUI();
        updateHUD();
    });
    document.getElementById('cmd-gel')?.addEventListener('click', () => {
        takeGel();
        updateCommandButtonsUI();
        updateHUD();
    });
    document.getElementById('crisis-helper')?.addEventListener('click', () => resolveCrisis(true));
    document.getElementById('crisis-solo')?.addEventListener('click', () => resolveCrisis(false));

    // Planlı atak
    document.getElementById('btn-set-plan')!.addEventListener('click', () => {
        if (!gameState.selectedCyclist || !gameState.selectedCyclist.team.isPlayer) return;
        const km = clamp(parseFloat((document.getElementById('plan-km-input') as HTMLInputElement).value) || 2.2, 0.5, 4.8);
        gameState.selectedCyclist.plannedAttackKm = km;
        showRadioToast(`⏱️ ${gameState.selectedCyclist.name} için ${km.toFixed(1)} km'de atak planlandı!`);
        updateHUD();
    });

    // Sağ panel sekmeleri
    document.querySelectorAll('[data-rtab]').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.getAttribute('data-rtab');
            document.querySelectorAll('[data-rtab]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            ['telemetry', 'stats', 'teams'].forEach(t => {
                const pane = document.getElementById('rtab-' + t);
                if (pane) pane.classList.toggle('hidden', t !== target);
            });
        });
    });

    // Alt kontroller
    document.getElementById('btn-restart')!.addEventListener('click', () => openBriefing());
    document.getElementById('btn-finish-restart')!.addEventListener('click', () => openBriefing());
    document.getElementById('btn-finish-repeat')?.addEventListener('click', () => repeatCurrentCourse());
    document.querySelectorAll<HTMLButtonElement>('[data-finish-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('[data-finish-tab]').forEach(item => item.classList.toggle('selected', item === btn));
            document.getElementById('finish-table')?.classList.toggle('hidden', btn.dataset.finishTab !== 'results');
            document.getElementById('finish-teams')?.classList.toggle('hidden', btn.dataset.finishTab !== 'teams');
            document.getElementById('finish-stats')?.classList.toggle('hidden', btn.dataset.finishTab !== 'stats');
        });
    });

    document.getElementById('btn-pause')!.addEventListener('click', togglePause);
    document.getElementById('btn-cam')!.addEventListener('click', cycleCamera);
    document.getElementById('btn-car-cam')!.addEventListener('click', () => {
        gameState.followTeamCar = !gameState.followTeamCar;
        updateCommandButtonsUI();
        showRadioToast(gameState.followTeamCar ? '🚗 Kamera 3D Takım Arabasına odaklandı.' : '🎥 Kamera bisikletçiye döndü.');
    });

    const speeds = [1.0, 2.0, 4.0, 0.5];
    let spdIdx = 0;
    document.getElementById('btn-speed')!.addEventListener('click', () => {
        spdIdx = (spdIdx + 1) % speeds.length;
        gameState.simSpeed = speeds[spdIdx];
        document.getElementById('speed-text')!.textContent = gameState.simSpeed.toFixed(1) + 'x Hız';
    });

    document.getElementById('btn-sound')!.addEventListener('click', () => {
        gameState.soundEnabled = !gameState.soundEnabled;
        document.getElementById('sound-icon')!.textContent = gameState.soundEnabled ? '🔊' : '🔇';
        if (gameState.soundEnabled) unlockAudio();
        syncMute();
    });

    document.getElementById('sound-volume')?.addEventListener('input', (e) => {
        const value = Number((e.target as HTMLInputElement).value) / 100;
        unlockAudio();
        setMasterVolume(value);
    });

    // Tarayıcı ses politikası gereği ilk kullanıcı etkileşiminde AudioContext'i hazırla
    const unlockOnGesture = () => { unlockAudio(); };
    window.addEventListener('pointerdown', unlockOnGesture, { once: true });
    window.addEventListener('keydown', unlockOnGesture, { once: true });

    document.getElementById('btn-hud-toggle')!.addEventListener('click', toggleHUD);
    document.getElementById('btn-graphics')?.addEventListener('click', () => {
        document.getElementById('graphics-popover')?.classList.toggle('hidden');
    });
    document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach(btn => {
        btn.addEventListener('click', () => applyGraphicsQuality(btn.dataset.quality as GraphicsQuality));
    });
    document.getElementById('fps-toggle')?.addEventListener('click', () => setFpsVisible(!gameState.showFps));
    setFpsVisible(gameState.showFps);

    document.getElementById('btn-help')!.addEventListener('click', () => document.getElementById('help-modal')!.classList.remove('hidden'));
    document.getElementById('btn-close-help')!.addEventListener('click', () => document.getElementById('help-modal')!.classList.add('hidden'));

    // Klavye kısayolları
    window.addEventListener('keydown', (e) => {
        if (e.target && (e.target as HTMLElement).tagName === 'INPUT') return;
        if (e.code === 'Space') { e.preventDefault(); togglePause(); }
        else if (e.key.toLowerCase() === 'c') cycleCamera();
        else if (e.key.toLowerCase() === 'h') toggleHUD();
        else if (e.shiftKey && e.key.toLowerCase() === 'p') {
            const rider = gameState.selectedCyclist;
            if (rider) {
                triggerPuncture(rider, true);
            }
        }
        else if (e.shiftKey && e.key.toLowerCase() === 'w') cycleWeather();
        else if (e.key >= '1' && e.key <= '6') {
            const idx = parseInt(e.key, 10) - 1;
            const team = getPlayerRiders();
            if (team[idx]) selectCyclist(team[idx]);
        }
    });

    // Fare & Dokunmatik Kamera Döndürme + 3D Tıklayarak Seçim
    const dom = gameState.renderer!.domElement;
    const onDown = (x: number, y: number) => {
        gameState.isDragging = true;
        gameState.lastPointerX = x; gameState.lastPointerY = y;
        gameState.pointerDownX = x; gameState.pointerDownY = y;
    };
    const onMove = (x: number, y: number) => {
        if (!gameState.isDragging) return;
        gameState.userYawOffset -= (x - gameState.lastPointerX) * 0.006;
        gameState.userPitchOffset = clamp(gameState.userPitchOffset + (y - gameState.lastPointerY) * 0.004, -0.35, 0.45);
        gameState.lastPointerX = x; gameState.lastPointerY = y;
    };
    const onUp = (x: number, y: number) => {
        if (!gameState.isDragging) return;
        gameState.isDragging = false;
        if (Math.hypot(x - gameState.pointerDownX, y - gameState.pointerDownY) < 6) {
            pickCyclistAt(x, y);
        }
    };

    dom.addEventListener('mousedown', e => onDown(e.clientX, e.clientY));
    window.addEventListener('mousemove', e => onMove(e.clientX, e.clientY));
    window.addEventListener('mouseup', e => onUp(e.clientX, e.clientY));

    dom.addEventListener('touchstart', e => {
        if (e.touches.length === 1) onDown(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    dom.addEventListener('touchmove', e => {
        if (e.touches.length === 1) onMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    dom.addEventListener('touchend', e => {
        if (e.changedTouches.length === 1) onUp(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
    });

    window.addEventListener('resize', () => {
        gameState.camera!.aspect = window.innerWidth / window.innerHeight;
        gameState.camera!.updateProjectionMatrix();
        gameState.renderer!.setSize(window.innerWidth, window.innerHeight);
        applyGraphicsQuality();
        resizeBloom();
    });
}

export function pickCyclistAt(clientX: number, clientY: number): void {
    gameState.mouseNDC.x = (clientX / window.innerWidth) * 2 - 1;
    gameState.mouseNDC.y = -(clientY / window.innerHeight) * 2 + 1;
    gameState.raycaster.setFromCamera(gameState.mouseNDC, gameState.camera!);
    const roots = gameState.cyclists.map(c => c.root);
    const hits = gameState.raycaster.intersectObjects(roots, true);
    if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData.cyclist) obj = obj.parent;
        if (obj && obj.userData.cyclist) {
            selectCyclist(obj.userData.cyclist as Cyclist);
        }
    }
}

export function togglePause(): void {
    gameState.isPaused = !gameState.isPaused;
    document.getElementById('pause-icon')!.textContent = gameState.isPaused ? '▶' : '⏸';
    document.getElementById('pause-text')!.textContent = gameState.isPaused ? 'Devam' : 'Duraklat';
}

export function cycleCamera(): void {
    gameState.camModeIdx = (gameState.camModeIdx + 1) % CAM_MODES.length;
    gameState.userYawOffset = 0;
    gameState.userPitchOffset = 0;
    document.getElementById('cam-text')!.textContent = CAM_MODES[gameState.camModeIdx];
}

export function toggleHUD(): void {
    document.body.classList.toggle('hud-hidden');
    const hidden = document.body.classList.contains('hud-hidden');
    document.getElementById('hud-toggle-icon')!.textContent = hidden ? '🙈' : '👁️';
}
