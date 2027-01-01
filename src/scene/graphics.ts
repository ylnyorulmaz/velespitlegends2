import * as THREE from 'three';
import { gameState } from '../state/gameState';
import { applyNatureDensity } from './livingWorld';
import { applyRoadDetail } from './world';
import { getSceneDrawCalls, syncBloom } from './bloom';
import { setWindEnabled } from './windSway';
import { setWetRoadEnabled } from './wetRoad';

export type GraphicsQuality = 'low' | 'medium' | 'high';

const QUALITY_KEY = 'pcm-graphics-quality';
const FPS_KEY = 'pcm-show-fps';

const PRESETS: Record<GraphicsQuality, { pixelRatio: number; shadows: boolean; shadowSize: number; density: number; fogFar: number; cameraFar: number; flowers: number; bushes: number; trees: number }> = {
    low: { pixelRatio: 1, shadows: false, shadowSize: 512, density: 0.25, fogFar: 360, cameraFar: 420, flowers: 0.25, bushes: 0.35, trees: 0.6 },
    medium: { pixelRatio: 1.25, shadows: true, shadowSize: 1024, density: 0.85, fogFar: 560, cameraFar: 650, flowers: 0.85, bushes: 0.85, trees: 0.85 },
    high: { pixelRatio: 1.5, shadows: true, shadowSize: 2048, density: 1, fogFar: 860, cameraFar: 950, flowers: 1, bushes: 1, trees: 1 }
};

let envTexture: THREE.Texture | null = null;
let reliefActive = false;
let slowMs = 0;
let recoverMs = 0;

export function loadGraphicsPreferences(): void {
    const stored = localStorage.getItem(QUALITY_KEY);
    if (stored === 'low' || stored === 'medium' || stored === 'high') gameState.graphicsQuality = stored;
    gameState.showFps = localStorage.getItem(FPS_KEY) === '1';
}

export function applyGraphicsQuality(quality: GraphicsQuality = gameState.graphicsQuality): void {
    gameState.graphicsQuality = quality;
    localStorage.setItem(QUALITY_KEY, quality);
    reliefActive = false;
    slowMs = 0;
    recoverMs = 0;
    const preset = PRESETS[quality];
    const renderer = gameState.renderer;
    const camera = gameState.camera;
    const sun = gameState.sunLight;
    if (!renderer || !camera) return;

    const pixelCap = quality === 'low' && window.innerWidth > 1600 ? 0.85 : preset.pixelRatio;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelCap));
    document.body.classList.remove('gfx-low', 'gfx-medium', 'gfx-high');
    document.body.classList.add('gfx-' + quality);
    if (gameState.scene) gameState.scene.environment = quality === 'low' ? null : envTexture;
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = preset.shadows;
    renderer.shadowMap.type = quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    renderer.shadowMap.needsUpdate = true;
    if (sun) {
        sun.castShadow = preset.shadows;
        sun.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
        const shadowMap = sun.shadow.map as THREE.WebGLRenderTarget | null;
        if (shadowMap && (shadowMap.width !== preset.shadowSize || shadowMap.height !== preset.shadowSize)) {
            shadowMap.dispose();
            (sun.shadow as unknown as { map: null }).map = null;
        }
    }
    camera.near = 1.0;
    camera.far = preset.cameraFar;
    camera.updateProjectionMatrix();
    if (gameState.scene?.fog instanceof THREE.Fog) {
        gameState.scene.fog.near = quality === 'low' ? 90 : 120;
        gameState.scene.fog.far = preset.fogFar;
    }
    applyNatureDensity(preset.density, preset.flowers, preset.bushes, preset.trees);
    if (gameState.windMesh) gameState.windMesh.count = quality === 'low' ? 15 : 36;
    applyRoadDetail(quality);
    setWindEnabled(quality !== 'low');
    setWetRoadEnabled(quality !== 'low');
    syncBloom(quality);
    syncGraphicsUi();
}

export function noteFrameCost(rawDt: number): void {
    if (gameState.graphicsQuality !== 'medium' || !gameState.renderer) return;
    const frameMs = rawDt * 1000;
    if (!reliefActive) {
        slowMs = frameMs > 28 ? slowMs + frameMs : 0;
        if (slowMs < 2000) return;
        reliefActive = true;
        recoverMs = 0;
        gameState.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
        gameState.renderer.setSize(window.innerWidth, window.innerHeight);
        const sun = gameState.sunLight;
        if (sun) {
            sun.shadow.mapSize.set(512, 512);
            const shadowMap = sun.shadow.map as THREE.WebGLRenderTarget | null;
            if (shadowMap) {
                shadowMap.dispose();
                (sun.shadow as unknown as { map: null }).map = null;
            }
        }
        return;
    }
    recoverMs = frameMs < 20 ? recoverMs + frameMs : 0;
    if (recoverMs >= 2000) applyGraphicsQuality('medium');
}

export function setFpsVisible(visible: boolean): void {
    gameState.showFps = visible;
    localStorage.setItem(FPS_KEY, visible ? '1' : '0');
    const el = document.getElementById('fps-meter');
    if (el) el.classList.toggle('hidden', !visible);
    syncGraphicsUi();
}

function syncGraphicsUi(): void {
    document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach(btn => {
        btn.classList.toggle('cmd-active', btn.dataset.quality === gameState.graphicsQuality);
    });
    const toggle = document.getElementById('fps-toggle');
    if (toggle) toggle.textContent = gameState.showFps ? 'FPS: Açık' : 'FPS: Kapalı';
}

export function createSkyDome(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#245894');
    grad.addColorStop(0.45, '#78b7e4');
    grad.addColorStop(0.78, '#e4f1f6');
    grad.addColorStop(1, '#f6e2bc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mat);
    dome.frustumCulled = false;
    dome.renderOrder = -1;
    gameState.skyDome = dome;
    gameState.scene!.add(dome);
    if (gameState.scene) gameState.scene.background = null;
}

const CLEAR_HORIZON = new THREE.Color(0xf6e2bc);
const RAIN_HORIZON = new THREE.Color(0xb7c4c8);
const HEAT_HORIZON = new THREE.Color(0xf0c27a);
const horizonScratch = new THREE.Color();

export function horizonColor(rain: number, heat: number): THREE.Color {
    return horizonScratch.copy(CLEAR_HORIZON).lerp(RAIN_HORIZON, rain).lerp(HEAT_HORIZON, heat);
}

export function updateSkyDome(): void {
    const dome = gameState.skyDome;
    const camera = gameState.camera;
    if (!dome || !camera) return;
    dome.position.copy(camera.position);
    const radius = Math.max(180, camera.far * 0.82);
    dome.scale.setScalar(radius);
    const rain = gameState.weather === 'rain' ? gameState.weatherBlend : 0;
    const heat = gameState.weather === 'heatwave' ? gameState.weatherBlend : 0;
    const mat = dome.material as THREE.MeshBasicMaterial;
    const horizon = horizonColor(rain, heat);
    mat.color.setRGB(
        horizon.r / CLEAR_HORIZON.r,
        horizon.g / CLEAR_HORIZON.g,
        horizon.b / CLEAR_HORIZON.b
    );
}

export function buildEnvironmentMap(): void {
    const renderer = gameState.renderer;
    const scene = gameState.scene;
    if (!renderer || !scene) return;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3f6212, 1);
    envScene.add(hemi);
    const sky = new THREE.Mesh(
        new THREE.SphereGeometry(8, 12, 8),
        new THREE.MeshBasicMaterial({ color: 0x9fd0ef, side: THREE.BackSide })
    );
    const ground = new THREE.Mesh(
        new THREE.SphereGeometry(7.2, 12, 8),
        new THREE.MeshBasicMaterial({ color: 0x4d7a38, side: THREE.BackSide })
    );
    ground.scale.y = 0.35;
    envScene.add(sky, ground);
    const target = pmrem.fromScene(envScene, 0.04);
    envTexture = target.texture;
    scene.environment = gameState.graphicsQuality === 'low' ? null : envTexture;
    pmrem.dispose();
    sky.geometry.dispose();
    ground.geometry.dispose();
    (sky.material as THREE.Material).dispose();
    (ground.material as THREE.Material).dispose();
}

export function applyEnvReflections(root: THREE.Object3D, intensity: number): void {
    root.traverse(obj => {
        const mesh = obj as THREE.Mesh;
        const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
        if (mat && mat.isMeshStandardMaterial) mat.envMapIntensity = intensity;
    });
}

export function makeGlowSprite(color: string, scale: number): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, color);
    grad.addColorStop(0.35, color);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(canvas),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    }));
    sprite.scale.set(scale, scale, 1);
    return sprite;
}

export function updateFpsMeter(dt: number): void {
    if (!gameState.showFps || !gameState.renderer) return;
    gameState.fpsFrames += 1;
    gameState.fpsElapsed += dt;
    if (gameState.fpsElapsed < 0.4) return;
    const fps = Math.round(gameState.fpsFrames / gameState.fpsElapsed);
    const frameMs = (gameState.fpsElapsed / gameState.fpsFrames) * 1000;
    const calls = gameState.graphicsQuality === 'high' ? getSceneDrawCalls() : gameState.renderer.info.render.calls;
    const el = document.getElementById('fps-meter');
    if (el) el.textContent = `FPS: ${fps} | ${frameMs.toFixed(1)}ms | DC: ${calls}`;
    gameState.fpsFrames = 0;
    gameState.fpsElapsed = 0;
}
