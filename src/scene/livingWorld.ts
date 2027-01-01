import * as THREE from 'three';
import { WORLD_LENGTH, sceneryScale } from '../data/constants';
import { clamp, lerp } from '../engine/math';
import { gameState } from '../state/gameState';
import type { Cow, Spectator } from '../types';
import { createRoadSample, sampleRoad } from './road';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addToCourse, getTerrainY } from './world';
import { applyWindSway } from './windSway';
import { playMooSound } from '../audio/proceduralAudio';

const liveSample = createRoadSample();
const runPos = new THREE.Vector3();

function sRoadHalf(t: number): number {
    return sampleRoad(t).roadWidth * 0.5;
}

const spectatorParts = ['legL', 'legR', 'torso', 'head', 'cap', 'armL', 'armR', 'pole', 'flag'] as const;
const spectatorMeshes = new Map<string, THREE.InstancedMesh>();
const hiddenScale = new THREE.Matrix4().makeScale(0, 0, 0);
const instanceMatrix = new THREE.Matrix4();

function mergeGroupMeshes(group: THREE.Group): void {
    const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const meshes: THREE.Mesh[] = [];
    group.children.forEach(child => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh || Array.isArray(mesh.material)) return;
        mesh.updateMatrix();
        const geo = mesh.geometry.clone();
        geo.applyMatrix4(mesh.matrix);
        const list = buckets.get(mesh.material) || [];
        list.push(geo);
        buckets.set(mesh.material, list);
        meshes.push(mesh);
    });
    meshes.forEach(mesh => group.remove(mesh));
    buckets.forEach((geos, material) => {
        const merged = geos.length === 1 ? geos[0] : BufferGeometryUtils.mergeBufferGeometries(geos, false);
        if (geos.length > 1) geos.forEach(geo => geo.dispose());
        if (!merged) return;
        const mesh = new THREE.Mesh(merged, material);
        mesh.castShadow = false;
        group.add(mesh);
    });
}

function instanceSpectators(): void {
    spectatorMeshes.clear();
    const count = gameState.spectators.length;
    if (!count) return;
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
    const flagMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const geos: Record<string, THREE.BufferGeometry> = {
        legL: new THREE.CylinderGeometry(0.075, 0.06, 0.78, 8),
        legR: new THREE.CylinderGeometry(0.075, 0.06, 0.78, 8),
        torso: new THREE.CylinderGeometry(0.19, 0.16, 0.62, 10),
        head: new THREE.SphereGeometry(0.135, 10, 8),
        cap: new THREE.SphereGeometry(0.145, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
        armL: new THREE.CylinderGeometry(0.052, 0.044, 0.52, 8),
        armR: new THREE.CylinderGeometry(0.052, 0.044, 0.52, 8),
        pole: new THREE.CylinderGeometry(0.015, 0.015, 0.85, 6),
        flag: new THREE.PlaneGeometry(0.42, 0.26)
    };
    spectatorParts.forEach(part => {
        const mesh = new THREE.InstancedMesh(geos[part], part === 'flag' ? flagMat : white, count);
        mesh.castShadow = false;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        addToCourse(mesh);
        spectatorMeshes.set(part, mesh);
    });
    gameState.spectators.forEach((sp, index) => {
        sp.mesh.traverse(obj => {
            const mesh = obj as THREE.Mesh;
            const part = mesh.userData.part as string | undefined;
            if (!part) return;
            const inst = spectatorMeshes.get(part);
            const material = mesh.material as THREE.MeshStandardMaterial;
            if (inst && material.color) inst.setColorAt(index, material.color);
        });
        spectatorParts.forEach(part => {
            const inst = spectatorMeshes.get(part);
            if (!inst) return;
            let found = false;
            sp.mesh.traverse(obj => { if ((obj as THREE.Mesh).userData?.part === part) found = true; });
            if (!found) inst.setMatrixAt(index, hiddenScale);
        });
    });
    spectatorMeshes.forEach(mesh => {
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
    syncSpectatorInstances();
}

function syncSpectatorInstances(): void {
    gameState.spectators.forEach((sp, index) => {
        sp.mesh.updateMatrixWorld(true);
        const seen = new Set<string>();
        sp.mesh.traverse(obj => {
            const mesh = obj as THREE.Mesh;
            const part = mesh.userData.part as string | undefined;
            if (!part) return;
            const inst = spectatorMeshes.get(part);
            if (!inst) return;
            instanceMatrix.copy(mesh.matrixWorld);
            inst.setMatrixAt(index, instanceMatrix);
            seen.add(part);
        });
        spectatorParts.forEach(part => {
            if (seen.has(part)) return;
            spectatorMeshes.get(part)?.setMatrixAt(index, hiddenScale);
        });
    });
    spectatorMeshes.forEach(mesh => { mesh.instanceMatrix.needsUpdate = true; });
}

// ===================== KIR ÇİÇEKLERİ VE ÇALILAR =====================
export function buildFlowersAndBushes(): void {
    const dummy = new THREE.Object3D();
    const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b7a2c, roughness: 0.9 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    const bushColors = [new THREE.Color(0x4d6840), new THREE.Color(0x5d7848)];
    const flowerPalette = [0xffffff, 0xfef08a, 0xef4444, 0xc084fc, 0xfb923c].map(col => new THREE.Color(col));

    const bushMatrices: THREE.Matrix4[] = [];
    const bushTints: THREE.Color[] = [];
    for (let i = 0; i < Math.round(165 * sceneryScale()); i++) {
        const t = 0.015 + Math.random() * 0.97;
        const s = sampleRoad(t);
        const side = Math.random() < 0.5 ? -1 : 1;
        const dist = sRoadHalf(t) + 1.8 + Math.random() * 22;
        const pos = s.pos.clone().addScaledVector(s.right, side * dist);
        pos.y = getTerrainY(s, pos.x, pos.z, dist);
        const blobs = 2 + Math.floor(Math.random() * 3);
        for (let b = 0; b < blobs; b++) {
            const sc = 0.55 + Math.random() * 0.7;
            dummy.position.set(
                pos.x + (Math.random() - 0.5) * 0.9,
                pos.y + sc * 0.32,
                pos.z + (Math.random() - 0.5) * 0.9
            );
            dummy.rotation.set(0, Math.random() * Math.PI, 0);
            dummy.scale.set(sc * 1.25, sc * 0.75, sc * 1.15);
            dummy.updateMatrix();
            bushMatrices.push(dummy.matrix.clone());
            bushTints.push(bushColors[b % 2]);
        }
    }

    applyWindSway(bushMat);
    const bushMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.65, 0), bushMat, bushMatrices.length);
    bushMatrices.forEach((matrix, i) => {
        bushMesh.setMatrixAt(i, matrix);
        bushMesh.setColorAt(i, bushTints[i]);
    });
    bushMesh.castShadow = true;
    bushMesh.receiveShadow = true;
    bushMesh.frustumCulled = false;
    bushMesh.instanceMatrix.needsUpdate = true;
    if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
    gameState.bushMesh = bushMesh;
    gameState.bushFullCount = bushMatrices.length;
    addToCourse(bushMesh);

    const stemMatrices: THREE.Matrix4[] = [];
    const headMatrices: THREE.Matrix4[] = [];
    const headTints: THREE.Color[] = [];
    for (let i = 0; i < Math.round(240 * sceneryScale()); i++) {
        const t = 0.01 + Math.random() * 0.98;
        const s = sampleRoad(t);
        const side = Math.random() < 0.5 ? -1 : 1;
        const dist = sRoadHalf(t) + 1.0 + Math.random() * 14;
        const pos = s.pos.clone().addScaledVector(s.right, side * dist);
        pos.y = getTerrainY(s, pos.x, pos.z, dist);
        const tint = flowerPalette[Math.floor(Math.random() * flowerPalette.length)];
        const count = 4 + Math.floor(Math.random() * 4);
        for (let f = 0; f < count; f++) {
            const fx = pos.x + (Math.random() - 0.5) * 1.1;
            const fz = pos.z + (Math.random() - 0.5) * 1.1;
            const fh = 0.25 + Math.random() * 0.25;
            dummy.position.set(fx, pos.y + fh * 0.5, fz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, fh / 0.35, 1);
            dummy.updateMatrix();
            stemMatrices.push(dummy.matrix.clone());
            dummy.position.set(fx, pos.y + fh + 0.04, fz);
            dummy.scale.set(1.1, 0.55, 1.1);
            dummy.updateMatrix();
            headMatrices.push(dummy.matrix.clone());
            headTints.push(tint);
        }
    }

    const stemMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.024, 0.35, 4), stemMat, stemMatrices.length);
    const headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 5, 4), headMat, headMatrices.length);
    stemMatrices.forEach((matrix, i) => stemMesh.setMatrixAt(i, matrix));
    headMatrices.forEach((matrix, i) => {
        headMesh.setMatrixAt(i, matrix);
        headMesh.setColorAt(i, headTints[i]);
    });
    stemMesh.frustumCulled = false;
    headMesh.frustumCulled = false;
    stemMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
    gameState.flowerStemMesh = stemMesh;
    gameState.flowerHeadMesh = headMesh;
    gameState.flowerFullCount = stemMatrices.length;
    addToCourse(stemMesh);
    addToCourse(headMesh);
}

export function applyNatureDensity(factor: number, flowerFactor = factor, bushFactor = factor, treeFactor = factor): void {
    const bushCount = Math.max(1, Math.floor(gameState.bushFullCount * bushFactor));
    const flowerCount = Math.max(1, Math.floor(gameState.flowerFullCount * flowerFactor));
    if (gameState.bushMesh) gameState.bushMesh.count = bushCount;
    if (gameState.flowerStemMesh) gameState.flowerStemMesh.count = flowerCount;
    if (gameState.flowerHeadMesh) gameState.flowerHeadMesh.count = flowerCount;
    if (gameState.trunkMesh) gameState.trunkMesh.count = Math.max(1, Math.floor(gameState.trunkFullCount * treeFactor));
    if (gameState.oakMesh) gameState.oakMesh.count = Math.max(1, Math.floor(gameState.oakFullCount * treeFactor));
    if (gameState.cypressMesh) gameState.cypressMesh.count = Math.max(1, Math.floor(gameState.cypressFullCount * treeFactor));
    gameState.rainDensity = factor;
}

// ===================== 3D İNEKLER, BUZAĞILAR VE "MÖÖ!" TEPKİSİ =====================
export function createMooBubbleSprite(text: string): THREE.Sprite {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 110;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(14, 12, 228, 74, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 38px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 50);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(2.3, 1.0, 1);
    sp.visible = false;
    return sp;
}

export function createOrganicCow(isCalf: boolean, isBrown: boolean): Cow {
    const g = new THREE.Group();
    const baseCol = isBrown ? 0x8b5a2b : 0xf8fafc;
    const spotCol = isBrown ? 0xfef3c7 : 0x1e293b;
    const bodyMat = new THREE.MeshStandardMaterial({ color: baseCol, roughness: 0.85 });
    const spotMat = new THREE.MeshStandardMaterial({ color: spotCol, roughness: 0.85 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xf4b6c2, roughness: 0.78 });
    const hoofMat  = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 });
    const hornMat  = new THREE.MeshStandardMaterial({ color: 0xe5d3b3, roughness: 0.6 });
    const bellMat  = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7, roughness: 0.3 });

    // Yuvarlak gövde
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), bodyMat);
    torso.scale.set(0.82, 0.88, 1.55);
    torso.position.set(0, 1.02, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    g.add(torso);

    // Benekler
    const spots = [
        [-0.34, 1.15, 0.25, 0.26],
        [ 0.34, 1.05, -0.28, 0.30],
        [ 0.05, 1.38, -0.15, 0.24],
        [-0.28, 0.92, -0.45, 0.22]
    ];
    spots.forEach(sp => {
        const sm = new THREE.Mesh(new THREE.SphereGeometry(sp[3], 10, 8), spotMat);
        sm.scale.set(0.75, 0.85, 1.2);
        sm.position.set(sp[0], sp[1], sp[2]);
        g.add(sm);
    });

    // 4 Bacak ve toynak
    const legPositions = [[-0.26, 0.42, 0.56], [0.26, 0.42, 0.56], [-0.26, 0.42, -0.56], [0.26, 0.42, -0.56]];
    legPositions.forEach(lp => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.84, 8), bodyMat);
        leg.position.set(lp[0], lp[1], lp[2]);
        leg.castShadow = true;
        const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.08, 0.12, 8), hoofMat);
        hoof.position.set(lp[0], 0.06, lp[2]);
        g.add(leg, hoof);
    });

    // Kuyruk
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 1.12, -0.92);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.62, 6), bodyMat);
    tail.position.set(0, -0.3, -0.05);
    tail.rotation.x = 0.18;
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), spotMat);
    tuft.position.set(0, -0.62, -0.1);
    tailPivot.add(tail, tuft);
    g.add(tailPivot);

    // Boyun & Kafa grubu (otlamak veya möö demek için hareket eder)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.15, 0.82);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.46, 10), bodyMat);
    neck.position.set(0, 0.08, 0.18);
    neck.rotation.x = Math.PI * 0.34;
    headPivot.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), bodyMat);
    head.scale.set(0.92, 0.95, 1.25);
    head.position.set(0, 0.18, 0.46);
    head.castShadow = true;
    headPivot.add(head);

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), snoutMat);
    snout.scale.set(1.05, 0.78, 0.85);
    snout.position.set(0, 0.12, 0.68);
    headPivot.add(snout);

    // Kulaklar & boynuzlar
    [-1, 1].forEach(side => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), spotMat);
        ear.scale.set(1.4, 0.45, 0.7);
        ear.position.set(side * 0.26, 0.26, 0.40);
        ear.rotation.z = side * -0.25;
        headPivot.add(ear);

        if (!isCalf) {
            const horn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.20, 6), hornMat);
            horn.position.set(side * 0.16, 0.40, 0.38);
            horn.rotation.z = side * -0.45;
            headPivot.add(horn);
        }
    });

    // Boyun çıngırağı (büyük ineklerde)
    if (!isCalf) {
        const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.13, 8), bellMat);
        bell.position.set(0, -0.12, 0.22);
        headPivot.add(bell);
    }

    g.add(headPivot);
    mergeGroupMeshes(g);
    mergeGroupMeshes(headPivot);
    mergeGroupMeshes(tailPivot);

    // "Möö!" konuşma balonu
    const bubble = createMooBubbleSprite(isCalf ? 'Möö! 🐮' : 'MÖÖÖ! 🐄');
    bubble.position.set(0, 2.35, 0.7);
    g.add(bubble);

    const scale = isCalf ? 0.56 : (0.95 + Math.random() * 0.15);
    g.scale.setScalar(scale);

    return {
        mesh: g,
        headPivot,
        tailPivot,
        bubble,
        isCalf,
        progress: 0,
        mooTimer: 0,
        cooldown: 0,
        grazePhase: Math.random() * Math.PI * 2
    };
}

export function buildCowsAndCalves(): void {
    gameState.cows = [];
    // Belirli mera bölgeleri (her yere değil, doğal sürüler halinde)
    const pastures = [
        { t: 0.14, side: -1, count: 4 },
        { t: 0.33, side:  1, count: 5 },
        { t: 0.68, side: -1, count: 4 },
        { t: 0.87, side:  1, count: 3 }
    ];

    pastures.forEach(p => {
        for (let i = 0; i < p.count; i++) {
            const isCalf = (i === p.count - 1); // Her sürüde en az 1 sevimli buzağı
            const isBrown = Math.random() < 0.35;
            const cow = createOrganicCow(isCalf, isBrown);

            const t = clamp(p.t + (Math.random() - 0.5) * 0.025, 0.04, 0.94);
            const s = sampleRoad(t);
            const dist = sRoadHalf(t) + 4.8 + Math.random() * 9.5;
            const pos = s.pos.clone().addScaledVector(s.right, p.side * dist);
            pos.y = getTerrainY(s, pos.x, pos.z, dist);

            cow.mesh.position.copy(pos);
            // İnekler genelde yola doğru veya çapraz baksın
            const toRoad = Math.atan2(-s.right.x * p.side, -s.right.z * p.side);
            cow.mesh.rotation.y = toRoad + (Math.random() - 0.5) * 1.1;
            cow.progress = t;

            addToCourse(cow.mesh);
            gameState.cows.push(cow);
        }
    });
}

// ===================== 3D SEYİRCİLER (ALKIŞLAYAN, ZIPLADAN & KOŞAN) =====================
export function createSpectator(isRunner: boolean): Spectator {
    const g = new THREE.Group();
    const shirtColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xec4899, 0x8b5cf6, 0xf8fafc, 0x06b6d4];
    const pantsColors = [0x1e293b, 0x334155, 0x1e3a8a, 0x475569];
    const skinTones   = [0xf1c27d, 0xe0ac69, 0xc68642, 0xffdbac];

    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColors[Math.floor(Math.random() * shirtColors.length)], roughness: 0.75 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColors[Math.floor(Math.random() * pantsColors.length)], roughness: 0.85 });
    const skinMat  = new THREE.MeshStandardMaterial({ color: skinTones[Math.floor(Math.random() * skinTones.length)], roughness: 0.72 });

    const bodyGroup = new THREE.Group();
    g.add(bodyGroup);

    // Bacaklar
    const legGeo = new THREE.CylinderGeometry(0.075, 0.06, 0.78, 8);
    const legL = new THREE.Group();
    legL.position.set(-0.11, 0.78, 0);
    const legLMesh = new THREE.Mesh(legGeo, pantsMat);
    legLMesh.position.y = -0.39;
    legLMesh.castShadow = true;
    legLMesh.userData.part = 'legL';
    legL.add(legLMesh);

    const legR = new THREE.Group();
    legR.position.set(0.11, 0.78, 0);
    const legRMesh = new THREE.Mesh(legGeo, pantsMat);
    legRMesh.position.y = -0.39;
    legRMesh.castShadow = true;
    legRMesh.userData.part = 'legR';
    legR.add(legRMesh);
    bodyGroup.add(legL, legR);

    // Organik gövde
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.62, 10), shirtMat);
    torso.position.y = 1.08;
    torso.scale.set(1.05, 1.0, 0.72);
    torso.castShadow = true;
    torso.userData.part = 'torso';
    bodyGroup.add(torso);

    // Kafa & şapka
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), skinMat);
    head.position.y = 1.54;
    head.castShadow = true;
    head.userData.part = 'head';
    bodyGroup.add(head);

    if (Math.random() < 0.45) {
        const cap = new THREE.Mesh(
            new THREE.SphereGeometry(0.145, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
            new THREE.MeshStandardMaterial({ color: shirtColors[Math.floor(Math.random() * shirtColors.length)], roughness: 0.6 })
        );
        cap.position.y = 1.57;
        cap.userData.part = 'cap';
        bodyGroup.add(cap);
    }

    // Kollar (alkışlama veya koşma animasyonu için pivotlu)
    const armGeo = new THREE.CylinderGeometry(0.052, 0.044, 0.52, 8);
    const armL = new THREE.Group();
    armL.position.set(-0.24, 1.32, 0);
    const armLMesh = new THREE.Mesh(armGeo, shirtMat);
    armLMesh.position.y = -0.24;
    armLMesh.userData.part = 'armL';
    armL.add(armLMesh);

    const armR = new THREE.Group();
    armR.position.set(0.24, 1.32, 0);
    const armRMesh = new THREE.Mesh(armGeo, shirtMat);
    armRMesh.position.y = -0.24;
    armRMesh.userData.part = 'armR';
    armR.add(armRMesh);
    bodyGroup.add(armL, armR);

    // Bazı seyircilerde küçük takım bayrağı
    if (!isRunner && Math.random() < 0.25) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.85, 6), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
        pole.position.set(0, -0.5, 0.08);
        pole.rotation.x = Math.PI * 0.5;
        pole.userData.part = 'pole';
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26), new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0xef4444 : 0xfbbf24, side: THREE.DoubleSide }));
        flag.position.set(0.21, -0.5, 0.36);
        flag.userData.part = 'flag';
        armR.add(pole, flag);
    }

    return {
        mesh: g,
        bodyGroup,
        armL, armR, legL, legR,
        isRunner,
        type: isRunner ? 'runner' : (Math.random() < 0.5 ? 'jump' : 'clap'),
        phase: Math.random() * Math.PI * 2,
        progress: 0,
        side: 1,
        latOffset: 0,
        runState: 'idle', // idle, running, done
        runTimer: 0
    };
}

export function buildSpectators(): void {
    gameState.spectators = [];
    // Seyirci kümeleri (her yerde değil: Start, virajlar, KOM zirvesi, son tırmanış ve Finiş)
    const zones = [
        { t: 0.035, span: 0.025, count: Math.round(14 * sceneryScale()), runners: 1 },
        { t: 0.25,  span: 0.020, count: Math.round(10 * sceneryScale()), runners: 1 },
        { t: 0.49,  span: 0.055, count: Math.round(24 * sceneryScale()), runners: 4 },
        { t: 0.545, span: 0.020, count: Math.round(16 * sceneryScale()), runners: 2 },
        { t: 0.81,  span: 0.025, count: Math.round(12 * sceneryScale()), runners: 2 },
        { t: 0.975, span: 0.030, count: Math.round(26 * sceneryScale()), runners: 1 }
    ];

    zones.forEach(z => {
        for (let i = 0; i < z.count; i++) {
            const isRunner = i < z.runners;
            const sp = createSpectator(isRunner);
            const t = clamp(z.t + (Math.random() - 0.5) * z.span, 0.015, 0.99);
            const side = (i % 2 === 0) ? -1 : 1;
            const dist = sRoadHalf(t) + (isRunner ? 0.65 : (1.1 + Math.random() * 2.2));
            const s = sampleRoad(t);
            const pos = s.pos.clone().addScaledVector(s.right, side * dist);
            pos.y = getTerrainY(s, pos.x, pos.z, dist);

            sp.mesh.position.copy(pos);
            const lookYaw = Math.atan2(-s.right.x * side, -s.right.z * side);
            sp.mesh.rotation.y = lookYaw + (Math.random() - 0.5) * 0.4;
            sp.progress = t;
            sp.side = side;
            sp.latOffset = side * dist;

            gameState.spectators.push(sp);
        }
    });
    instanceSpectators();
}

export function updateLivingWorld(sdt: number): void {
    const tNow = performance.now() * 0.001;
    const refRider = gameState.selectedCyclist || gameState.cyclists[0];
    const leaderProg = gameState.cyclists.reduce((m, c) => Math.max(m, c.progress), 0);

    // 1. İnekler & Buzağılar (Otlama, kuyruk sallama, bisiklet geçince "Möö!")
    for (let i = 0; i < gameState.cows.length; i++) {
        const cow = gameState.cows[i];
        const refProg = refRider ? refRider.progress : leaderProg;
        if (Math.abs(cow.progress - refProg) * WORLD_LENGTH > 140) continue;
        if (cow.cooldown > 0) cow.cooldown -= sdt;
        if (cow.mooTimer > 0) cow.mooTimer -= sdt;

        // Yakından geçen bir bisikletçi var mı?
        let nearSelected = refRider && Math.abs((refRider.progress - cow.progress) * WORLD_LENGTH) < 26;
        let nearAny = nearSelected || Math.abs((leaderProg - cow.progress) * WORLD_LENGTH) < 18;

        if (nearAny && cow.cooldown <= 0 && Math.random() < 0.08) {
            cow.mooTimer = 1.8;
            cow.cooldown = 16 + Math.random() * 10;
            // Sadece seçili bisikletçi yakınsa sesi çal ki ses karmaşası olmasın
            if (nearSelected) {
                const road = sampleRoad(cow.progress, liveSample);
                const side = (cow.mesh.position.x - road.pos.x) * road.right.x + (cow.mesh.position.z - road.pos.z) * road.right.z;
                playMooSound(cow.isCalf, side >= 0 ? 0.6 : -0.6);
            }
        }

        // Kafa hareketi: Möö derken kafasını yukarı kaldırır, yoksa çimen otlar
        if (cow.mooTimer > 0) {
            cow.headPivot.rotation.x = lerp(cow.headPivot.rotation.x, -0.35, clamp(sdt * 6, 0, 1));
            cow.bubble.visible = true;
        } else {
            const graze = 0.52 + Math.sin(tNow * 1.6 + cow.grazePhase) * 0.14;
            cow.headPivot.rotation.x = lerp(cow.headPivot.rotation.x, graze, clamp(sdt * 3, 0, 1));
            cow.bubble.visible = false;
        }
        // Kuyruk sallama
        cow.tailPivot.rotation.z = Math.sin(tNow * 3.8 + cow.grazePhase) * 0.35;
    }

    // 2. Seyirciler (Alkış, zıplama ve bisikletçinin yanında koşma)
    for (let i = 0; i < gameState.spectators.length; i++) {
        const sp = gameState.spectators[i];
        const refProg = refRider ? refRider.progress : leaderProg;
        if (Math.abs(sp.progress - refProg) * WORLD_LENGTH > 140 && sp.runState !== 'running') continue;
        const distToFocus = refRider ? (refRider.progress - sp.progress) * WORLD_LENGTH : 999;
        const distToLeader = (leaderProg - sp.progress) * WORLD_LENGTH;
        const excited = Math.abs(distToFocus) < 34 || Math.abs(distToLeader) < 28;

        if (sp.isRunner) {
            // Bisikletçi hizasına gelince yol kenarından koşmaya başla!
            if (sp.runState === 'idle' && (Math.abs(distToFocus) < 6.5 || Math.abs(distToLeader) < 5.5)) {
                sp.runState = 'running';
                sp.runTimer = 3.2 + Math.random() * 1.8;
            }

            if (sp.runState === 'running') {
                sp.runTimer -= sdt;
                const runSpeed = 7.4; // Bisikletçiye eşlik etme koşu hızı
                sp.progress = clamp(sp.progress + (runSpeed * sdt) / WORLD_LENGTH, 0.01, 0.99);
                const s = sampleRoad(sp.progress, liveSample);
                runPos.copy(s.pos).addScaledVector(s.right, sp.latOffset);
                runPos.y = getTerrainY(s, runPos.x, runPos.z, Math.abs(sp.latOffset));
                sp.mesh.position.copy(runPos);
                sp.mesh.rotation.y = Math.atan2(s.tan.x, s.tan.z);

                // Koşma animasyonu (bacaklar & kollar)
                const runCycle = tNow * 14 + sp.phase;
                sp.legL.rotation.x = Math.sin(runCycle) * 0.78;
                sp.legR.rotation.x = -Math.sin(runCycle) * 0.78;
                sp.armL.rotation.x = -Math.sin(runCycle) * 0.75 - 0.35;
                sp.armR.rotation.x = Math.sin(runCycle) * 0.75 - 0.35;
                sp.bodyGroup.position.y = Math.abs(Math.sin(runCycle)) * 0.16;

                if (sp.runTimer <= 0) {
                    sp.runState = 'done';
                    sp.legL.rotation.x = 0;
                    sp.legR.rotation.x = 0;
                    sp.bodyGroup.position.y = 0;
                }
                continue;
            }
        }

        // Sabit seyirciler: Alkışlama ve zıplama
        const energy = excited ? 1.0 : 0.25;
        if (sp.type === 'jump' || (sp.isRunner && sp.runState === 'done')) {
            const jumpFreq = excited ? 8.5 : 3.0;
            sp.bodyGroup.position.y = Math.max(0, Math.sin(tNow * jumpFreq + sp.phase)) * 0.34 * energy;
            sp.armL.rotation.x = -2.4 + Math.sin(tNow * 10 + sp.phase) * 0.35 * energy;
            sp.armR.rotation.x = -2.4 - Math.sin(tNow * 10 + sp.phase) * 0.35 * energy;
            sp.armL.rotation.z = -0.35;
            sp.armR.rotation.z = 0.35;
        } else {
            // Alkışlama (eller önde birbirine vurur)
            const clap = Math.abs(Math.sin(tNow * (excited ? 12 : 4) + sp.phase));
            sp.bodyGroup.position.y = clap * 0.06 * energy;
            sp.armL.rotation.x = -1.25;
            sp.armR.rotation.x = -1.25;
            sp.armL.rotation.z = 0.15 + clap * 0.38 * energy;
            sp.armR.rotation.z = -(0.15 + clap * 0.38 * energy);
        }
    }
    syncSpectatorInstances();
}
