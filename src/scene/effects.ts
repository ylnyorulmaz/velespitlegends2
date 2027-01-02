import * as THREE from 'three';
import { INTERMEDIATE_SPRINT_PROGRESS, KOM_PROGRESS, ROAD_WIDTH, FINISH_PROGRESS } from '../data/constants';
import { courseHasClimb, getCourse } from '../data/courses';
import { gameState } from '../state/gameState';
import { applyWeatherLook } from '../engine/dynamicEvents';
import type { Cyclist } from './cyclist';
import { createRoadSample, sampleRoad } from './road';

const effectSample = createRoadSample();
import { playShutter } from '../audio/soundEngine';
import { makeGlowSprite } from './graphics';

const SLIP_LINES = 54;
const CONFETTI_COUNT = 160;
const SPLASH_COUNT = 28;

interface ConfettiBit {
    active: boolean;
    life: number;
    vx: number;
    vy: number;
    vz: number;
    spin: number;
}

interface SplashBit {
    active: boolean;
    life: number;
    vx: number;
    vy: number;
    vz: number;
}

const slipLines: THREE.Line[] = [];
const windGlows: THREE.Mesh[] = [];
const pocketBottles: THREE.Group[] = [];
const splash: THREE.Mesh[] = [];
const splashState: SplashBit[] = [];
const confettiState: ConfettiBit[] = [];

let slipGeo: THREE.BufferGeometry | null = null;
let slipMatStrong: THREE.LineBasicMaterial | null = null;
let slipMatFaint: THREE.LineBasicMaterial | null = null;
let glowGeo: THREE.TorusGeometry | null = null;
let glowMat: THREE.MeshBasicMaterial | null = null;
let bottleBodyGeo: THREE.CylinderGeometry | null = null;
let bottleCapGeo: THREE.CylinderGeometry | null = null;
let bottleMat: THREE.MeshStandardMaterial | null = null;
let capMat: THREE.MeshStandardMaterial | null = null;
let flyBottle: THREE.Group | null = null;
let confettiMesh: THREE.InstancedMesh | null = null;
let confettiDummy = new THREE.Object3D();
let chalkBuilt = false;
const chalkMeshes: THREE.Mesh[] = [];
const dustSprites: THREE.Sprite[] = [];
let rainPoints: THREE.Points | null = null;
let rainPositions: Float32Array | null = null;
const flashSprites: THREE.Sprite[] = [];
let flashTimer = 0;

let handoffT = -1;
let handoffFrom: Cyclist | null = null;
let handoffTo: Cyclist | null = null;
let burstKom = false;
let burstSprint = false;
let burstFinish = false;

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();

function makeBottle(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bottleBodyGeo!, bottleMat!);
    const cap = new THREE.Mesh(bottleCapGeo!, capMat!);
    cap.position.y = 0.13;
    g.add(body, cap);
    g.visible = false;
    return g;
}

function makeChalkTexture(text: string, color: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 128);
    ctx.save();
    ctx.translate(256, 70);
    ctx.rotate(-0.08);
    ctx.font = '900 78px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.95;
    ctx.fillText(text, 0, 0);
    ctx.globalAlpha = 0.35;
    ctx.fillText(text, 2, 1);
    ctx.restore();
    for (let i = 0; i < 180; i++) {
        ctx.fillStyle = 'rgba(15,23,42,0.18)';
        ctx.fillRect(Math.random() * 512, Math.random() * 128, 2, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
}

function placeChalk(progress: number, text: string, color: string, lateral: number): void {
    const road = sampleRoad(progress, effectSample);
    const mat = new THREE.MeshBasicMaterial({
        map: makeChalkTexture(text, color),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.45), mat);
    const pos = road.pos.clone().addScaledVector(road.right, lateral);
    pos.y += 0.16;
    mesh.position.copy(pos);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = Math.atan2(road.tan.x, road.tan.z);
    mesh.rotation.x = -Math.PI / 2;
    gameState.scene!.add(mesh);
    chalkMeshes.push(mesh);
}

export function resetCourseChalk(): void {
    chalkMeshes.forEach(mesh => {
        gameState.scene?.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
    });
    chalkMeshes.length = 0;
    chalkBuilt = false;
}

export function initEffects(): void {
    if (!gameState.scene || slipLines.length > 0) return;

    slipGeo = new THREE.BufferGeometry();
    slipGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 1], 3));
    slipMatStrong = new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.42, depthWrite: false });
    slipMatFaint = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false });
    for (let i = 0; i < SLIP_LINES; i++) {
        const line = new THREE.Line(slipGeo.clone(), i % 2 === 0 ? slipMatStrong : slipMatFaint);
        line.visible = false;
        line.frustumCulled = false;
        gameState.scene.add(line);
        slipLines.push(line);
    }

    glowGeo = new THREE.TorusGeometry(0.28, 0.035, 6, 16, Math.PI);
    glowMat = new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.0, depthWrite: false });
    for (let i = 0; i < 18; i++) {
        const glow = new THREE.Mesh(glowGeo, glowMat.clone());
        glow.visible = false;
        gameState.scene.add(glow);
        windGlows.push(glow);
    }

    bottleBodyGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.22, 8);
    bottleCapGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.04, 8);
    bottleMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.35 });
    capMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    flyBottle = makeBottle();
    gameState.scene.add(flyBottle);

    const splashGeo = new THREE.SphereGeometry(0.035, 6, 5);
    const splashMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.8, depthWrite: false });
    for (let i = 0; i < SPLASH_COUNT; i++) {
        const drop = new THREE.Mesh(splashGeo, splashMat);
        drop.visible = false;
        gameState.scene.add(drop);
        splash.push(drop);
        splashState.push({ active: false, life: 0, vx: 0, vy: 0, vz: 0 });
    }

    const confettiGeo = new THREE.BoxGeometry(0.08, 0.12, 0.02);
    const confettiMat = new THREE.MeshBasicMaterial({ vertexColors: false, color: 0xfbbf24 });
    confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, CONFETTI_COUNT);
    confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    confettiMesh.frustumCulled = false;
    gameState.scene.add(confettiMesh);
    for (let i = 0; i < CONFETTI_COUNT; i++) {
        confettiState.push({ active: false, life: 0, vx: 0, vy: 0, vz: 0, spin: 0 });
        confettiDummy.scale.setScalar(0);
        confettiDummy.updateMatrix();
        confettiMesh.setMatrixAt(i, confettiDummy.matrix);
    }
    confettiMesh.instanceMatrix.needsUpdate = true;

    if (!chalkBuilt) {
        const words: Array<[number, string, string, number]> = [
            [0.445, 'ALLEZ!', '#f8fafc', -0.8],
            [0.462, 'KAAN!', '#fde047', 0.6],
            [0.480, 'ANADOLU!', '#fca5a5', -0.2],
            [0.505, 'KOM ↑', '#f8fafc', 0.7],
            [0.528, 'VAMOS!', '#fde047', -0.6],
            [0.955, 'ALLEZ!', '#f8fafc', 1.3],
            [0.968, 'ANADOLU!', '#fca5a5', -1.2],
            [0.978, 'VAMOS!', '#fde047', 0.3]
        ];
        words.forEach(([p, text, color, lat]) => placeChalk(p, text, color, lat));
        chalkBuilt = true;
    }

    const rainCount = 420;
    rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
        rainPositions[i * 3] = (Math.random() - 0.5) * 36;
        rainPositions[i * 3 + 1] = Math.random() * 16;
        rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 36;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({ color: 0xdbeafe, size: 0.08, transparent: true, opacity: 0.55, depthWrite: false });
    rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = false;
    gameState.scene.add(rainPoints);

    const dustCanvas = document.createElement('canvas');
    dustCanvas.width = 32;
    dustCanvas.height = 32;
    const dctx = dustCanvas.getContext('2d')!;
    const dustGrad = dctx.createRadialGradient(16, 16, 2, 16, 16, 15);
    dustGrad.addColorStop(0, 'rgba(214, 190, 140, 0.7)');
    dustGrad.addColorStop(1, 'rgba(214, 190, 140, 0)');
    dctx.fillStyle = dustGrad;
    dctx.fillRect(0, 0, 32, 32);
    const dustTex = new THREE.CanvasTexture(dustCanvas);
    for (let i = 0; i < 24; i++) {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, opacity: 0, depthWrite: false }));
        sprite.visible = false;
        gameState.scene.add(sprite);
        dustSprites.push(sprite);
    }

    for (let i = 0; i < 8; i++) {
        const sprite = makeGlowSprite('rgba(255, 255, 255, 0.95)', 2.2);
        sprite.visible = false;
        gameState.scene.add(sprite);
        flashSprites.push(sprite);
    }
}

export function bindRiderEffects(): void {
    pocketBottles.forEach(g => {
        if (g.parent) g.parent.remove(g);
    });
    pocketBottles.length = 0;
    gameState.cyclists.forEach(c => {
        const pack = new THREE.Group();
        for (let i = 0; i < 3; i++) {
            const b = makeBottle();
            b.visible = true;
            b.position.set((i - 1) * 0.09, 0.02, 0);
            pack.add(b);
        }
        pack.position.set(0, 1.18, -0.28);
        pack.visible = false;
        c.root.add(pack);
        pocketBottles.push(pack);
    });
    resetEffects();
}

export function resetEffects(): void {
    handoffT = -1;
    handoffFrom = null;
    handoffTo = null;
    burstKom = false;
    burstSprint = false;
    burstFinish = false;
    if (flyBottle) flyBottle.visible = false;
    pocketBottles.forEach(g => { g.visible = false; });
    slipLines.forEach(l => { l.visible = false; });
    windGlows.forEach(g => { g.visible = false; });
}

export function startBottleHandoff(from: Cyclist, to: Cyclist): void {
    handoffFrom = from;
    handoffTo = to;
    handoffT = 0;
    if (flyBottle) flyBottle.visible = true;
    burstSplash(to);
}

function burstSplash(target: Cyclist): void {
    let spawned = 0;
    for (let i = 0; i < splash.length && spawned < 10; i++) {
        if (splashState[i].active) continue;
        splashState[i].active = true;
        splashState[i].life = 0.55;
        splashState[i].vx = (Math.random() - 0.5) * 1.4;
        splashState[i].vy = 0.8 + Math.random() * 0.8;
        splashState[i].vz = (Math.random() - 0.5) * 1.4;
        splash[i].position.copy(target.root.position);
        splash[i].position.y += 1.3;
        splash[i].visible = true;
        spawned++;
    }
}

function burstConfetti(progress: number, count: number): void {
    if (!confettiMesh) return;
    const road = sampleRoad(progress, effectSample);
    let spawned = 0;
    for (let i = 0; i < CONFETTI_COUNT && spawned < count; i++) {
        if (confettiState[i].active) continue;
        confettiState[i].active = true;
        confettiState[i].life = 2.4 + Math.random() * 0.8;
        confettiState[i].vx = (Math.random() - 0.5) * 2.4;
        confettiState[i].vy = 2.2 + Math.random() * 2.2;
        confettiState[i].vz = (Math.random() - 0.5) * 2.4;
        confettiState[i].spin = (Math.random() - 0.5) * 8;
        tmpA.copy(road.pos).addScaledVector(road.right, (Math.random() - 0.5) * ROAD_WIDTH);
        tmpA.y += 4.2 + Math.random();
        confettiDummy.position.copy(tmpA);
        confettiDummy.rotation.set(Math.random(), Math.random(), Math.random());
        confettiDummy.scale.setScalar(1);
        confettiDummy.updateMatrix();
        confettiMesh.setMatrixAt(i, confettiDummy.matrix);
        spawned++;
    }
    confettiMesh.instanceMatrix.needsUpdate = true;
}

function riderFocus(c: Cyclist): boolean {
    const selected = gameState.selectedCyclist;
    if (!selected) return false;
    if (c === selected) return true;
    if (selected.draftLeader === c) return true;
    if (c.draftLeader === selected) return true;
    if (c.order === 'protect' && c.protectTarget === selected) return true;
    if ((c.order === 'train' || c.order === 'echelon') && (selected.order === 'train' || selected.order === 'echelon' || c.team.isPlayer)) return true;
    return false;
}

export function updateEffects(dt: number): void {
    if (!gameState.scene || gameState.cyclists.length === 0) return;
    const sdt = dt * (gameState.isPaused ? 0 : gameState.simSpeed);
    applyWeatherLook();

    if (rainPoints && rainPositions) {
        const raining = gameState.weather === 'rain' && gameState.weatherBlend > 0.05;
        rainPoints.visible = raining;
        if (raining) {
            const focus = gameState.selectedCyclist?.root.position;
            if (focus) rainPoints.position.set(focus.x, focus.y, focus.z);
            const rainCap = gameState.graphicsQuality === 'low' ? 15 : rainPositions.length / 3;
            const rainLimit = Math.min(rainCap, Math.max(gameState.graphicsQuality === 'low' ? 8 : 24, Math.floor((rainPositions.length / 3) * gameState.rainDensity)));
            rainPoints.geometry.setDrawRange(0, rainLimit);
            for (let i = 0; i < rainLimit; i++) {
                rainPositions[i * 3 + 1] -= (8 + (i % 5)) * dt;
                rainPositions[i * 3] += 1.6 * dt;
                if (rainPositions[i * 3 + 1] < 0) rainPositions[i * 3 + 1] = 14;
            }
            const attr = rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
            attr.needsUpdate = true;
        }
    }

    let dustUsed = 0;
    const dustCap = gameState.graphicsQuality === 'low' ? 4 : dustSprites.length;
    for (let i = 0; i < gameState.cyclists.length && dustUsed < dustCap; i++) {
        const rider = gameState.cyclists[i];
        if (rider.speed < 6 || sampleRoad(rider.progress, effectSample).surface !== 'gravel') continue;
        const sprite = dustSprites[dustUsed++];
        const road = sampleRoad(rider.progress, effectSample);
        sprite.position.copy(rider.root.position).addScaledVector(road.tan, -0.8);
        sprite.position.y += 0.25;
        sprite.scale.setScalar(0.7 + (i % 3) * 0.15);
        sprite.visible = true;
        (sprite.material as THREE.SpriteMaterial).opacity = 0.28;
    }
    for (let i = dustUsed; i < dustSprites.length; i++) dustSprites[i].visible = false;

    flashTimer -= dt;
    if (gameState.photoFinishActive && flashTimer <= 0) {
        flashTimer = 0.12 + Math.random() * 0.18;
        const sprite = flashSprites.find(s => !s.visible) || flashSprites[0];
        const finish = sampleRoad(FINISH_PROGRESS, effectSample);
        sprite.position.copy(finish.pos).addScaledVector(finish.right, (Math.random() - 0.5) * 8);
        sprite.position.y += 1.2 + Math.random();
        sprite.visible = true;
        (sprite.material as THREE.SpriteMaterial).opacity = 0.9;
        playShutter();
    }
    flashSprites.forEach(sprite => {
        if (!sprite.visible) return;
        const mat = sprite.material as THREE.SpriteMaterial;
        mat.opacity -= dt * 4;
        if (mat.opacity <= 0) sprite.visible = false;
    });

    let slipUsed = 0;
    for (let i = 0; i < gameState.cyclists.length; i++) {
        const c = gameState.cyclists[i];
        const glow = windGlows[i];
        if (glow) {
            const showWind = c.windExposed && !c.finished && (riderFocus(c) || c.rank <= 3);
            const mat = glow.material as THREE.MeshBasicMaterial;
            const target = showWind ? 0.22 + Math.min(0.28, gameState.windSpeedKmh / 80) : 0;
            mat.opacity += (target - mat.opacity) * Math.min(1, dt * 6);
            glow.visible = mat.opacity > 0.03;
            if (glow.visible) {
                glow.position.copy(c.root.position);
                glow.position.y += 1.15;
                glow.lookAt(tmpA.copy(c.root.position).add(c.root.getWorldDirection(tmpB)));
            }
        }

        const pack = pocketBottles[i];
        if (pack) pack.visible = c.bidonPhase === 'returning' && handoffFrom !== c;

        if (c.inDraft && c.draftLeader && !c.finished && slipUsed + 3 <= slipLines.length) {
            const strong = riderFocus(c);
            const near = c.root.position.distanceTo(c.draftLeader.root.position) < 6;
            if (strong || near) {
                for (let k = 0; k < 3; k++) {
                    const line = slipLines[slipUsed++];
                    const lateral = (k - 1) * 0.12;
                    tmpA.copy(c.draftLeader.root.position);
                    tmpA.y += 0.95 + k * 0.08;
                    tmpA.addScaledVector(c.draftLeader.root.getWorldDirection(tmpC), -0.4);
                    tmpB.copy(c.root.position);
                    tmpB.y += 0.9 + k * 0.08;
                    const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
                    attr.setXYZ(0, tmpA.x + lateral, tmpA.y, tmpA.z);
                    attr.setXYZ(1, tmpB.x + lateral, tmpB.y, tmpB.z);
                    attr.needsUpdate = true;
                    line.visible = true;
                    const mat = line.material as THREE.LineBasicMaterial;
                    mat.opacity = strong ? 0.40 : 0.14;
                }
            }
        }
    }
    for (let i = slipUsed; i < slipLines.length; i++) slipLines[i].visible = false;

    if (handoffT >= 0 && flyBottle && handoffFrom && handoffTo) {
        handoffT += sdt / 0.7;
        const t = Math.min(1, handoffT);
        tmpA.copy(handoffFrom.root.position);
        tmpA.y += 1.15;
        tmpB.copy(handoffTo.root.position);
        tmpB.y += 1.2;
        flyBottle.position.lerpVectors(tmpA, tmpB, t);
        flyBottle.position.y += Math.sin(t * Math.PI) * 0.55;
        flyBottle.visible = true;
        if (t >= 1) {
            flyBottle.visible = false;
            handoffT = -1;
            handoffFrom = null;
            handoffTo = null;
        }
    }

    for (let i = 0; i < splash.length; i++) {
        const bit = splashState[i];
        if (!bit.active) continue;
        bit.life -= dt;
        splash[i].position.x += bit.vx * dt;
        splash[i].position.y += bit.vy * dt;
        splash[i].position.z += bit.vz * dt;
        bit.vy -= 2.4 * dt;
        if (bit.life <= 0) {
            bit.active = false;
            splash[i].visible = false;
        }
    }

    if (!burstKom && gameState.komClaimed && courseHasClimb(getCourse(gameState.courseId))) {
        burstKom = true;
        burstConfetti(KOM_PROGRESS, 70);
    }
    if (!burstSprint && gameState.intermediateOrder.length > 0) {
        burstSprint = true;
        burstConfetti(INTERMEDIATE_SPRINT_PROGRESS, 56);
    }
    if (!burstFinish && gameState.finishList.length > 0) {
        burstFinish = true;
        burstConfetti(FINISH_PROGRESS, 120);
    }

    if (confettiMesh) {
        let dirty = false;
        for (let i = 0; i < CONFETTI_COUNT; i++) {
            const bit = confettiState[i];
            if (!bit.active) continue;
            bit.life -= dt;
            confettiMesh.getMatrixAt(i, confettiDummy.matrix);
            confettiDummy.matrix.decompose(confettiDummy.position, confettiDummy.quaternion, confettiDummy.scale);
            confettiDummy.position.x += bit.vx * dt;
            confettiDummy.position.y += bit.vy * dt;
            confettiDummy.position.z += bit.vz * dt;
            bit.vy -= 3.2 * dt;
            bit.vx += Math.sin(gameState.windAngle) * dt * 0.4;
            confettiDummy.rotation.z += bit.spin * dt;
            if (bit.life <= 0 || confettiDummy.position.y < 0) {
                bit.active = false;
                confettiDummy.scale.setScalar(0);
            }
            confettiDummy.updateMatrix();
            confettiMesh.setMatrixAt(i, confettiDummy.matrix);
            dirty = true;
        }
        if (dirty) confettiMesh.instanceMatrix.needsUpdate = true;
    }
}
