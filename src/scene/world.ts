import * as THREE from 'three';
import { STAGE_KM, ROAD_WIDTH, KOM_PROGRESS, INTERMEDIATE_SPRINT_PROGRESS } from '../data/constants';
import { clamp } from '../engine/math';
import { gameState } from '../state/gameState';
import { sampleRoad } from './road';
import { createAsphaltTexture, createGrassTexture, createBannerTexture } from './textures';
import { buildFlowersAndBushes, buildCowsAndCalves, buildSpectators } from './livingWorld';

// ===================== DÜNYA İNŞASI (YOL, ARAZİ, AĞAÇLAR, KEMERLER) =====================
export function getTerrainY(roadSample: { pos: THREE.Vector3 }, worldX: number, worldZ: number, distFromRoad: number): number {
    const halfW = ROAD_WIDTH * 0.5;
    if (distFromRoad <= halfW + 2.5) {
        return roadSample.pos.y - 0.28;
    }
    const factor = clamp((distFromRoad - (halfW + 2.5)) / 38, 0, 1);
    const hill = Math.sin(worldX * 0.032) * Math.cos(worldZ * 0.025) * 14 + Math.sin(worldZ * 0.07) * 4;
    return roadSample.pos.y - 0.25 + hill * factor;
}

export function buildWorld(): void {
    // 1. Asfalt Yol Şeridi
    const segs = 500;
    const positions = [];
    const uvs = [];
    const indices = [];
    const halfW = ROAD_WIDTH * 0.5;

    for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const s = sampleRoad(t);
        const leftP = s.pos.clone().addScaledVector(s.right, -halfW);
        const rightP = s.pos.clone().addScaledVector(s.right, halfW);
        positions.push(leftP.x, leftP.y + 0.08, leftP.z);
        positions.push(rightP.x, rightP.y + 0.08, rightP.z);
        uvs.push(0, t);
        uvs.push(1, t);
        if (i < segs) {
            const b = i * 2;
            indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
    }
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();

    const roadMat = new THREE.MeshStandardMaterial({
        map: createAsphaltTexture(),
        roughness: 0.88,
        metalness: 0.05
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    gameState.roadMaterial = roadMat;
    gameState.scene!.add(roadMesh);

    // 2. Arazi (Yemyeşil çimen ve doğal tepecikler — +Y normal ve DoubleSide güvencesi)
    const tSegsZ = 240;
    const tSegsX = 28;
    const tPos = [];
    const tUv = [];
    const tIdx = [];
    const halfTerrainW = 190;

    for (let iz = 0; iz <= tSegsZ; iz++) {
        const tz = iz / tSegsZ;
        const s = sampleRoad(tz);
        for (let ix = 0; ix <= tSegsX; ix++) {
            const u = ix / tSegsX;
            const lat = (u - 0.5) * 2 * halfTerrainW;
            const worldX = s.pos.x + s.right.x * lat;
            const worldZ = s.pos.z + s.right.z * lat;
            const distFromRoad = Math.abs(lat);

            let y = s.pos.y - 0.35;
            if (distFromRoad > halfW + 2.5) {
                const factor = clamp((distFromRoad - (halfW + 2.5)) / 38, 0, 1);
                const hill = Math.sin(worldX * 0.032) * Math.cos(worldZ * 0.025) * 14 + Math.sin(worldZ * 0.07) * 4;
                y = s.pos.y - 0.25 + hill * factor;
            }
            tPos.push(worldX, y, worldZ);
            tUv.push(u, tz);
        }
    }
    const stride = tSegsX + 1;
    for (let iz = 0; iz < tSegsZ; iz++) {
        for (let ix = 0; ix < tSegsX; ix++) {
            const a = iz * stride + ix;
            const b = a + 1;
            const c = a + stride;
            const d = c + 1;
            tIdx.push(a, b, c, b, d, c);
        }
    }
    const terrainGeo = new THREE.BufferGeometry();
    terrainGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
    terrainGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
    terrainGeo.setIndex(tIdx);
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
        map: createGrassTexture(),
        roughness: 0.96,
        metalness: 0.0,
        side: THREE.DoubleSide
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    gameState.scene!.add(terrainMesh);

    // 3. Organik Ağaçlar (Meşe & Akdeniz Servisi)
    buildTrees();

    // 3b. Kır Çiçekleri, Çalılar, İnekler/Buzağılar ve Seyirciler
    buildFlowersAndBushes();
    buildCowsAndCalves();
    buildSpectators();

    // 4. Start, KOM (Zirve), Finiş Kemerleri ve KM Tabelaları
    createArchAtProgress(0.015, 'START • ETAP 1', '#0f172a', '#fbbf24', false);
    createArchAtProgress(INTERMEDIATE_SPRINT_PROGRESS, 'ARA SPRİNT • PUAN', '#15803d', '#ecfdf5', false);
    createArchAtProgress(KOM_PROGRESS, 'ZİRVE • KOM', '#b91c1c', '#ffffff', false);
    createArchAtProgress(0.992, 'FİNİŞ', '#0f172a', '#ffffff', true);

    for (let km = 1; km <= 4; km++) {
        createKmSignAtProgress(km / STAGE_KM, km + ' KM');
    }

    // 5. Hafif Rüzgar Esintisi Çizgileri
    buildWindParticles();
}

// ===================== ORGANİK AĞAÇLAR, KEMERLER & RÜZGAR =====================
export function buildTrees(): void {
    gameState.trees = [];
    const halfW = ROAD_WIDTH * 0.5;
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d2e, roughness: 0.92 });
    const oakMats = [
        new THREE.MeshStandardMaterial({ color: 0x2d6a2e, roughness: 0.85 }),
        new THREE.MeshStandardMaterial({ color: 0x3a7d34, roughness: 0.85 }),
        new THREE.MeshStandardMaterial({ color: 0x4c9138, roughness: 0.84 })
    ];
    const cypressMat = new THREE.MeshStandardMaterial({ color: 0x1f4e2d, roughness: 0.88 });
    const blobGeo = new THREE.DodecahedronGeometry(1.0, 1);

    for (let i = 0; i < 210; i++) {
        const t = 0.01 + (i / 210) * 0.98 + (Math.random() - 0.5) * 0.004;
        const s = sampleRoad(clamp(t, 0.01, 0.99));
        const side = (i % 2 === 0 ? 1 : -1) * (Math.random() < 0.88 ? 1 : -1);
        const dist = halfW + 4.0 + Math.random() * 44;
        const pos = s.pos.clone().addScaledVector(s.right, side * dist);
        pos.y = getTerrainY(s, pos.x, pos.z, dist);

        const tree = new THREE.Group();
        const isCypress = Math.random() < 0.30;
        const scale = 0.85 + Math.random() * 0.75;

        if (isCypress) {
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 2.2, 7), trunkMat);
            trunk.position.y = 1.1;
            trunk.castShadow = true;
            tree.add(trunk);

            const crown = new THREE.Group();
            crown.position.y = 1.8;
            const cone1 = new THREE.Mesh(new THREE.ConeGeometry(1.25, 6.2, 9), cypressMat);
            cone1.position.y = 3.1;
            cone1.castShadow = true;
            cone1.receiveShadow = true;
            crown.add(cone1);
            tree.add(crown);
            tree.userData.crown = crown;
        } else {
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 3.0, 8), trunkMat);
            trunk.position.y = 1.5;
            trunk.castShadow = true;
            tree.add(trunk);

            const crown = new THREE.Group();
            crown.position.y = 2.8;
            const fMat = oakMats[i % oakMats.length];
            const offsets = [
                [0, 1.4, 0, 2.1],
                [-1.1, 0.8, 0.7, 1.45],
                [1.1, 0.9, -0.6, 1.5],
                [0.4, 0.7, 1.0, 1.35],
                [-0.5, 1.9, -0.5, 1.4]
            ];
            offsets.forEach(o => {
                const b = new THREE.Mesh(blobGeo, fMat);
                b.position.set(o[0], o[1], o[2]);
                b.scale.set(o[3], o[3] * 0.82, o[3]);
                b.castShadow = true;
                b.receiveShadow = true;
                crown.add(b);
            });
            tree.add(crown);
            tree.userData.crown = crown;
        }

        tree.userData.swayPhase = Math.random() * Math.PI * 2;
        tree.position.copy(pos);
        tree.scale.setScalar(scale);
        gameState.scene!.add(tree);
        gameState.trees.push(tree);
    }
}

export function createArchAtProgress(t: number, text: string, bgColor: string, textColor: string, isCheckered: boolean): void {
    const s = sampleRoad(t);
    const arch = new THREE.Group();
    const halfW = ROAD_WIDTH * 0.5 + 0.7;

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.4 });
    const pillarGeo = new THREE.CylinderGeometry(0.24, 0.28, 7.2, 10);

    const pL = new THREE.Mesh(pillarGeo, pillarMat);
    pL.position.set(-halfW, 3.6, 0);
    pL.castShadow = true;
    const pR = new THREE.Mesh(pillarGeo, pillarMat);
    pR.position.set(halfW, 3.6, 0);
    pR.castShadow = true;

    const bannerTex = createBannerTexture(text, bgColor, textColor, isCheckered);
    const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.5 });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.8, 1.6, 0.35), bannerMat);
    banner.position.set(0, 6.6, 0);
    banner.castShadow = true;

    arch.add(pL, pR, banner);
    arch.position.copy(s.pos);
    arch.lookAt(s.pos.clone().add(s.tan));
    gameState.scene!.add(arch);
}

export function createKmSignAtProgress(t: number, label: string): void {
    const s = sampleRoad(t);
    const sign = new THREE.Group();
    const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.5, roughness: 0.4 })
    );
    pole.position.y = 1.2;

    const tex = createBannerTexture(label, '#f8fafc', '#0f172a', false);
    const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.65, 0.1),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 })
    );
    board.position.y = 2.3;
    board.castShadow = true;

    sign.add(pole, board);
    const pos = s.pos.clone().addScaledVector(s.right, ROAD_WIDTH * 0.5 + 1.3);
    sign.position.copy(pos);
    sign.lookAt(pos.clone().add(s.tan));
    gameState.scene!.add(sign);
}

export function buildWindParticles(): void {
    gameState.windLines = [];
    const geo = new THREE.BoxGeometry(0.025, 0.025, 2.2);
    const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.16,
        depthWrite: false
    });
    for (let i = 0; i < 36; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.userData = {
            ox: (Math.random() - 0.5) * 64,
            oy: 1.5 + Math.random() * 10,
            oz: (Math.random() - 0.5) * 64,
            spd: 0.75 + Math.random() * 0.55
        };
        gameState.scene!.add(m);
        gameState.windLines.push(m);
    }
}
