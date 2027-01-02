import * as THREE from 'three';
import './styles.css';
import { gameState } from './state/gameState';
import { buildRoadSpline } from './scene/road';
import { buildWorld } from './scene/world';
import { updateCamera } from './scene/camera';
import { updateSimulation } from './engine/simulation';
import { bindEvents } from './ui/events';
import { updateHUD } from './ui/hud';
import { bindRiderEffects, initEffects, updateEffects } from './scene/effects';
import { bindSoundLifecycle, updateSoundscape } from './audio/soundEngine';
import { applyGraphicsQuality, buildEnvironmentMap, createSkyDome, loadGraphicsPreferences, noteFrameCost, updateFpsMeter } from './scene/graphics';
import { bindBriefing, openBriefing } from './ui/briefing';
import { setStageMetrics } from './data/constants';
import { getCourse } from './data/courses';
import { bindBroadcast, updateBroadcast } from './ui/broadcast';
import { syncRiderBatches } from './scene/riderBatch';
import { updateWindSway } from './scene/windSway';
import { renderFrame } from './scene/bloom';

function initScene(): void {
    loadGraphicsPreferences();
    gameState.scene = new THREE.Scene();
    gameState.scene.fog = new THREE.Fog(0xf6e2bc, 120, 420);

    gameState.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 1.0, 650);

    gameState.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    gameState.renderer.setSize(window.innerWidth, window.innerHeight);
    gameState.renderer.outputEncoding = THREE.sRGBEncoding;
    gameState.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    gameState.renderer.toneMappingExposure = 1.05;
    gameState.renderer.shadowMap.enabled = true;
    gameState.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('canvas-container')!.appendChild(gameState.renderer.domElement);

    // Işıklandırma
    const hemi = new THREE.HemisphereLight(0xd7e7f5, 0x8a6238, 0.66);
    gameState.hemiLight = hemi;
    gameState.scene.add(hemi);

    gameState.sunLight = new THREE.DirectionalLight(0xfff1d2, 1.08);
    gameState.sunLight.position.set(45, 80, 35);
    gameState.sunLight.castShadow = true;
    gameState.sunLight.shadow.mapSize.width = 1024;
    gameState.sunLight.shadow.mapSize.height = 1024;
    gameState.sunLight.shadow.camera.near = 10;
    gameState.sunLight.shadow.camera.far = 220;
    const d = 45;
    gameState.sunLight.shadow.camera.left = -d;
    gameState.sunLight.shadow.camera.right = d;
    gameState.sunLight.shadow.camera.top = d;
    gameState.sunLight.shadow.camera.bottom = -d;
    gameState.sunLight.shadow.bias = -0.0005;
    gameState.scene.add(gameState.sunLight);
    gameState.scene.add(gameState.sunLight.target);

    const course = getCourse(gameState.courseId);
    setStageMetrics(course.distanceKm, course.worldLength, course.komProgress, course.sprintProgress);
    buildRoadSpline();
    createSkyDome();
    buildEnvironmentMap();
    buildWorld();
    initEffects();
    bindRiderEffects();
    bindEvents();
    bindBriefing();
    bindBroadcast();
    bindSoundLifecycle();
    applyGraphicsQuality();
    openBriefing();
}

function animate(): void {
    requestAnimationFrame(animate);
    const now = performance.now();
    const rawDt = (now - gameState.lastFrameTime) / 1000;
    const dt = Math.min(rawDt, 0.033);
    gameState.lastFrameTime = now;

    updateSimulation(dt);
    updateEffects(dt);
    updateSoundscape();
    updateCamera(dt);
    syncRiderBatches();

    gameState.uiAccumulator += dt;
    if (gameState.uiAccumulator >= 0.1) {
        gameState.uiAccumulator = 0;
        updateHUD();
        updateBroadcast();
    }

    updateWindSway(rawDt);
    renderFrame();
    noteFrameCost(rawDt);
    updateFpsMeter(rawDt);
}

function bootGame(): void {
    initScene();
    gameState.lastFrameTime = performance.now();
    animate();
}

function startGame(): void {
    try {
        bootGame();
    } catch (err) {
        console.error(err);
        const box = document.getElementById('error-box');
        const msg = document.getElementById('error-msg');
        if (box && msg) {
            msg.textContent = err instanceof Error ? err.message : String(err);
            box.classList.remove('hidden');
        }
    }
}

if (document.readyState === 'complete') {
    startGame();
} else {
    window.addEventListener('load', startGame);
}
