import * as THREE from 'three';
import { STAGE_KM, ROAD_WIDTH, KOM_PROGRESS, INTERMEDIATE_SPRINT_PROGRESS, FINISH_PROGRESS, sceneryScale } from '../data/constants';
import { courseHasClimb, getCourse } from '../data/courses';
import { clamp } from '../engine/math';
import { gameState } from '../state/gameState';
import { createRoadSample, sampleRoad } from './road';

const buildSample = createRoadSample();
import { createAsphaltMaps, createGrassTexture, createBannerTexture, createPaveTexture, createGravelTexture } from './textures';
import { applyWindSway, resetWindMaterials } from './windSway';
import { applyWetRoad } from './wetRoad';
import { buildFlowersAndBushes, buildCowsAndCalves, buildSpectators } from './livingWorld';
import { buildRoadsideDetails } from './scenery';

// ===================== DÜNYA İNŞASI (YOL, ARAZİ, AĞAÇLAR, KEMERLER) =====================
export function getTerrainY(roadSample: { pos: THREE.Vector3; roadWidth?: number }, worldX: number, worldZ: number, distFromRoad: number): number {
    const halfW = (roadSample.roadWidth ?? ROAD_WIDTH) * 0.5;
    if (distFromRoad <= halfW + 2.5) {
        return roadSample.pos.y - 0.45;
    }
    const factor = clamp((distFromRoad - (halfW + 2.5)) / 38, 0, 1);
    const hill = Math.sin(worldX * 0.032) * Math.cos(worldZ * 0.025) * 14 + Math.sin(worldZ * 0.07) * 4;
    return roadSample.pos.y - 0.25 + hill * factor;
}

export function addToCourse(obj: THREE.Object3D): void {
    (gameState.courseRoot || gameState.scene)!.add(obj);
}

export function disposeObject(root: THREE.Object3D): void {
    root.traverse(obj => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material;
        const materials = Array.isArray(material) ? material : material ? [material] : [];
        materials.forEach(item => {
            const maps = item as THREE.MeshStandardMaterial;
            [maps.map, maps.roughnessMap, maps.bumpMap, maps.normalMap, maps.emissiveMap, maps.alphaMap].forEach(tex => tex?.dispose());
            item.dispose();
        });
    });
}

export function clearCourseWorld(): void {
    if (!gameState.courseRoot || !gameState.scene) return;
    gameState.scene.remove(gameState.courseRoot);
    disposeObject(gameState.courseRoot);
    gameState.courseRoot = null;
    gameState.bushMesh = null;
    gameState.flowerStemMesh = null;
    gameState.flowerHeadMesh = null;
    gameState.trunkMesh = null;
    gameState.oakMesh = null;
    gameState.cypressMesh = null;
    gameState.cows = [];
    gameState.spectators = [];
    gameState.windLines = [];
    gameState.windMesh = null;
    gameState.roadMaterial = null;
    resetWindMaterials();
}

let asphaltMaps: ReturnType<typeof createAsphaltMaps> | null = null;

export function applyRoadDetail(quality: 'low' | 'medium' | 'high'): void {
    const mat = gameState.roadMaterial;
    if (!mat || !asphaltMaps) return;
    const cheap = quality === 'low';
    mat.roughnessMap = cheap ? null : asphaltMaps.roughnessMap;
    mat.bumpMap = cheap ? null : asphaltMaps.bumpMap;
    mat.bumpScale = cheap ? 0 : 0.03;
    mat.needsUpdate = true;
}

function surfaceMaterial(surface: 'asphalt' | 'pave' | 'gravel'): THREE.MeshStandardMaterial {
    if (surface === 'pave') {
        return new THREE.MeshStandardMaterial({ map: createPaveTexture(), roughness: 0.92, metalness: 0.02, bumpScale: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    }
    if (surface === 'gravel') {
        return new THREE.MeshStandardMaterial({ map: createGravelTexture(), roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    }
    asphaltMaps = createAsphaltMaps();
    const cheap = gameState.graphicsQuality === 'low';
    const asphaltMat = new THREE.MeshStandardMaterial({
        map: asphaltMaps.map,
        roughnessMap: cheap ? null : asphaltMaps.roughnessMap,
        bumpMap: cheap ? null : asphaltMaps.bumpMap,
        bumpScale: cheap ? 0 : 0.03,
        roughness: 0.88,
        metalness: 0.05
    });
    applyWetRoad(asphaltMat);
    return asphaltMat;
}

function buildShoulders(): void {
    const segs = 280;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
        const s = sampleRoad(i / segs, buildSample);
        const halfW = s.roadWidth * 0.5;
        const y = s.pos.y + 0.1;
        for (const side of [-1, 1]) {
            const inner = s.pos.clone().addScaledVector(s.right, side * halfW);
            const outer = s.pos.clone().addScaledVector(s.right, side * (halfW + 0.55));
            positions.push(inner.x, y, inner.z, outer.x, y - 0.02, outer.z);
        }
    }
    for (let i = 0; i < segs; i++) {
        const b = i * 4;
        indices.push(b, b + 1, b + 4, b + 1, b + 5, b + 4);
        indices.push(b + 2, b + 6, b + 3, b + 3, b + 6, b + 7);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x8d8474, roughness: 0.95, metalness: 0 }));
    mesh.receiveShadow = false;
    addToCourse(mesh);
}

function buildRoadMeshes(): void {
    const segs = 500;
    let runStart = 0;
    let runSurface = sampleRoad(0, buildSample).surface;
    const flush = (end: number) => {
        const positions: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];
        for (let i = runStart; i <= end; i++) {
            const t = i / segs;
            const s = sampleRoad(t, buildSample);
            const halfW = s.roadWidth * 0.5;
            const leftP = s.pos.clone().addScaledVector(s.right, -halfW);
            const rightP = s.pos.clone().addScaledVector(s.right, halfW);
            positions.push(leftP.x, leftP.y + 0.12, leftP.z);
            positions.push(rightP.x, rightP.y + 0.12, rightP.z);
            uvs.push(0, t * 8 * sceneryScale());
            uvs.push(1, t * 8 * sceneryScale());
        }
        for (let i = 0; i < end - runStart; i++) {
            const b = i * 2;
            indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mat = surfaceMaterial(runSurface);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        if (runSurface === 'asphalt') gameState.roadMaterial = mat;
        addToCourse(mesh);
    };

    for (let i = 1; i <= segs; i++) {
        const surface = sampleRoad(i / segs, buildSample).surface;
        if (surface !== runSurface || i === segs) {
            flush(i);
            runStart = i;
            runSurface = surface;
        }
    }
}

export function buildWorld(): void {
    clearCourseWorld();
    gameState.courseRoot = new THREE.Group();
    gameState.scene!.add(gameState.courseRoot);
    buildRoadMeshes();
    buildShoulders();

    // 2. Arazi (Yemyeşil çimen ve doğal tepecikler — +Y normal ve DoubleSide güvencesi)
    const tSegsZ = 240;
    const tSegsX = 28;
    const tPos = [];
    const tUv = [];
    const tIdx = [];
    const halfTerrainW = 190;

    for (let iz = 0; iz <= tSegsZ; iz++) {
        const tz = iz / tSegsZ;
        const s = sampleRoad(tz, buildSample);
        for (let ix = 0; ix <= tSegsX; ix++) {
            const u = ix / tSegsX;
            const lat = (u - 0.5) * 2 * halfTerrainW;
            const worldX = s.pos.x + s.right.x * lat;
            const worldZ = s.pos.z + s.right.z * lat;
            const distFromRoad = Math.abs(lat);

            let y = s.pos.y - 0.45;
            const halfW = s.roadWidth * 0.5;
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

    const grass = createGrassTexture();
    grass.repeat.set(34, 125 * sceneryScale());
    const terrainMat = new THREE.MeshStandardMaterial({
        map: grass,
        roughness: 0.96,
        metalness: 0.0,
        side: THREE.DoubleSide
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    addToCourse(terrainMesh);

    // 3. Organik Ağaçlar (Meşe & Akdeniz Servisi)
    buildTrees();

    // 3b. Kır Çiçekleri, Çalılar, İnekler/Buzağılar ve Seyirciler
    buildFlowersAndBushes();
    buildCowsAndCalves();
    buildSpectators();
    buildRoadsideDetails();

    // 4. Start, KOM (Zirve), Finiş Kemerleri ve KM Tabelaları
    createArchAtProgress(0.015, 'START • ETAP 1', '#0f172a', '#fbbf24', false);
    createArchAtProgress(INTERMEDIATE_SPRINT_PROGRESS, 'ARA SPRİNT • PUAN', '#15803d', '#ecfdf5', false);
    if (courseHasClimb(getCourse(gameState.courseId))) {
        createArchAtProgress(KOM_PROGRESS, 'ZİRVE • KOM', '#b91c1c', '#ffffff', false);
    }
    createArchAtProgress(FINISH_PROGRESS, 'FİNİŞ', '#0f172a', '#ffffff', true);
    const flammeT = (STAGE_KM - 1) / STAGE_KM;
    createArchAtProgress(flammeT, 'FLAMME ROUGE • 1 KM', '#b91c1c', '#ffffff', false);
    const flammeRoad = sampleRoad(flammeT, buildSample);
    const flag = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 1.1, 3),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 })
    );
    flag.rotation.x = Math.PI;
    flag.position.copy(flammeRoad.pos);
    flag.position.y += 5.4;
    addToCourse(flag);
    createKmSignAtProgress(Math.max(0.05, (STAGE_KM - 3) / STAGE_KM), '3 KM');

    for (let km = 1; km < STAGE_KM; km++) {
        createKmSignAtProgress(km / STAGE_KM, km + ' KM');
    }

    // 5. Hafif Rüzgar Esintisi Çizgileri
    buildWindParticles();
}

// ===================== ORGANİK AĞAÇLAR, KEMERLER & RÜZGAR =====================
export function buildTrees(): void {
    gameState.trees = [];
    const dummy = new THREE.Object3D();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d2e, roughness: 0.92 });
    const oakMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const cypressMat = new THREE.MeshStandardMaterial({ color: 0x3f5a38, roughness: 0.88 });
    const oakColors = [new THREE.Color(0x4f6840), new THREE.Color(0x5c7546), new THREE.Color(0x6a8050)];
    const blobOffsets = [
        [0, 1.4, 0, 2.1],
        [-1.1, 0.8, 0.7, 1.45],
        [1.1, 0.9, -0.6, 1.5],
        [0.4, 0.7, 1.0, 1.35],
        [-0.5, 1.9, -0.5, 1.4]
    ];

    const trunks: THREE.Matrix4[] = [];
    const oakBlobs: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
    const cypress: THREE.Matrix4[] = [];

    const treeCount = 210;
    for (let i = 0; i < treeCount; i++) {
        const t = 0.01 + (i / treeCount) * 0.98 + (Math.random() - 0.5) * 0.004;
        const s = sampleRoad(clamp(t, 0.01, 0.99), buildSample);
        const side = (i % 2 === 0 ? 1 : -1) * (Math.random() < 0.88 ? 1 : -1);
        const dist = s.roadWidth * 0.5 + 4.0 + Math.random() * 44;
        const pos = s.pos.clone().addScaledVector(s.right, side * dist);
        pos.y = getTerrainY(s, pos.x, pos.z, dist);
        const isCypress = Math.random() < 0.30;
        const scale = 0.85 + Math.random() * 0.75;
        const yaw = Math.random() * Math.PI * 2;

        const trunkScaleY = scale * (isCypress ? 0.74 : 1);
        dummy.position.set(pos.x, pos.y + 1.5 * trunkScaleY, pos.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(scale * (isCypress ? 0.75 : 1), trunkScaleY, scale * (isCypress ? 0.75 : 1));
        dummy.updateMatrix();
        trunks.push(dummy.matrix.clone());

        if (isCypress) {
            dummy.position.set(pos.x, pos.y + 4.9 * scale, pos.z);
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.set(scale, scale, scale);
            dummy.updateMatrix();
            cypress.push(dummy.matrix.clone());
        } else {
            const color = oakColors[i % oakColors.length];
            blobOffsets.forEach(o => {
                const local = new THREE.Vector3(o[0], 2.8 + o[1], o[2]).multiplyScalar(scale);
                local.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
                dummy.position.set(pos.x + local.x, pos.y + local.y, pos.z + local.z);
                dummy.rotation.set(0, yaw, 0);
                dummy.scale.set(o[3] * scale, o[3] * 0.82 * scale, o[3] * scale);
                dummy.updateMatrix();
                oakBlobs.push({ matrix: dummy.matrix.clone(), color });
            });
        }
    }

    const trunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.42, 3.0, 6), trunkMat, trunks.length);
    trunks.forEach((matrix, i) => trunkMesh.setMatrixAt(i, matrix));
    trunkMesh.castShadow = true;
    trunkMesh.frustumCulled = false;
    trunkMesh.instanceMatrix.needsUpdate = true;

    applyWindSway(oakMat);
    const oakMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.0, 0), oakMat, oakBlobs.length);
    oakBlobs.forEach((blob, i) => {
        oakMesh.setMatrixAt(i, blob.matrix);
        oakMesh.setColorAt(i, blob.color);
    });
    oakMesh.castShadow = true;
    oakMesh.receiveShadow = true;
    oakMesh.frustumCulled = false;
    oakMesh.instanceMatrix.needsUpdate = true;
    if (oakMesh.instanceColor) oakMesh.instanceColor.needsUpdate = true;

    const cypressMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(1.25, 6.2, 7), cypressMat, Math.max(1, cypress.length));
    cypress.forEach((matrix, i) => cypressMesh.setMatrixAt(i, matrix));
    cypressMesh.count = cypress.length;
    cypressMesh.castShadow = true;
    cypressMesh.receiveShadow = true;
    cypressMesh.frustumCulled = false;
    cypressMesh.instanceMatrix.needsUpdate = true;

    addToCourse(trunkMesh);
    addToCourse(oakMesh);
    addToCourse(cypressMesh);
    gameState.trunkMesh = trunkMesh;
    gameState.oakMesh = oakMesh;
    gameState.cypressMesh = cypressMesh;
    gameState.trunkFullCount = trunks.length;
    gameState.oakFullCount = oakBlobs.length;
    gameState.cypressFullCount = cypress.length;
}

export function createArchAtProgress(t: number, text: string, bgColor: string, textColor: string, isCheckered: boolean): void {
    const s = sampleRoad(t, buildSample);
    const arch = new THREE.Group();
    const halfW = s.roadWidth * 0.5 + 0.7;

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
    addToCourse(arch);
}

export function createKmSignAtProgress(t: number, label: string): void {
    const s = sampleRoad(t, buildSample);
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
    const pos = s.pos.clone().addScaledVector(s.right, s.roadWidth * 0.5 + 1.3);
    sign.position.copy(pos);
    sign.lookAt(pos.clone().add(s.tan));
    addToCourse(sign);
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
    const windMesh = new THREE.InstancedMesh(geo, mat, 36);
    windMesh.frustumCulled = false;
    windMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 36; i++) {
        dummy.position.set((Math.random() - 0.5) * 64, 1.5 + Math.random() * 10, (Math.random() - 0.5) * 64);
        dummy.updateMatrix();
        windMesh.setMatrixAt(i, dummy.matrix);
        windMesh.userData['w' + i] = {
            ox: dummy.position.x,
            oy: dummy.position.y,
            oz: dummy.position.z,
            spd: 0.75 + Math.random() * 0.55
        };
    }
    addToCourse(windMesh);
    gameState.windMesh = windMesh;
}
