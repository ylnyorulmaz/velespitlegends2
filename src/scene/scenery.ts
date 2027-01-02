import * as THREE from 'three';
import { clamp } from '../engine/math';
import { gameState } from '../state/gameState';
import { createRoadSample, sampleRoad } from './road';

const roadSample = createRoadSample();
const nextSample = createRoadSample();
import { addToCourse, getTerrainY } from './world';

function addInstances(mesh: THREE.InstancedMesh): void {
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
    addToCourse(mesh);
}

export function buildRoadsideDetails(): void {
    buildPastureFences();
    buildCornerBarriers();
    buildDistantHills();
}

function buildPastureFences(): void {
    const pastures = [
        { t: 0.14, side: -1 },
        { t: 0.33, side: 1 },
        { t: 0.68, side: -1 },
        { t: 0.87, side: 1 }
    ];
    const dummy = new THREE.Object3D();
    const posts: THREE.Matrix4[] = [];
    const rails: THREE.Matrix4[] = [];
    pastures.forEach(p => {
        for (let i = 0; i <= 10; i++) {
            const t = clamp(p.t - 0.018 + i * 0.0036, 0.03, 0.97);
            const s = sampleRoad(t, roadSample);
            const dist = s.roadWidth * 0.5 + 3.4;
            const pos = s.pos.clone().addScaledVector(s.right, p.side * dist);
            pos.y = getTerrainY(s, pos.x, pos.z, dist);
            dummy.position.set(pos.x, pos.y + 0.55, pos.z);
            dummy.rotation.set(0, Math.atan2(s.tan.x, s.tan.z), 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            posts.push(dummy.matrix.clone());

            if (i < 10) {
                const nextT = clamp(p.t - 0.018 + (i + 1) * 0.0036, 0.03, 0.97);
                const next = sampleRoad(nextT, nextSample);
                const nextPos = next.pos.clone().addScaledVector(next.right, p.side * (next.roadWidth * 0.5 + 3.4));
                nextPos.y = getTerrainY(next, nextPos.x, nextPos.z, dist);
                const mid = pos.clone().lerp(nextPos, 0.5);
                const span = pos.distanceTo(nextPos);
                dummy.position.set(mid.x, mid.y + 0.72, mid.z);
                dummy.lookAt(nextPos.x, mid.y + 0.72, nextPos.z);
                dummy.scale.set(1, 1, span);
                dummy.updateMatrix();
                rails.push(dummy.matrix.clone());
                dummy.position.y = mid.y + 0.38;
                dummy.updateMatrix();
                rails.push(dummy.matrix.clone());
            }
        }
    });

    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.86 });
    const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 1.15, 0.2), wood, posts.length);
    posts.forEach((matrix, i) => postMesh.setMatrixAt(i, matrix));
    const railMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.12, 1), wood, rails.length);
    rails.forEach((matrix, i) => railMesh.setMatrixAt(i, matrix));
    addInstances(postMesh);
    addInstances(railMesh);
}

function buildCornerBarriers(): void {
    const dummy = new THREE.Object3D();
    const matrices: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    const red = new THREE.Color(0xdc2626);
    const white = new THREE.Color(0xf8fafc);
    const samples = gameState.roadSamples;

    for (let i = 4; i < samples.length - 4; i += 3) {
        const sample = samples[i];
        if (sample.curvature <= 0.13) continue;
        const prev = samples[i - 2].tan;
        const next = samples[i + 2].tan;
        const turn = prev.x * next.z - prev.z * next.x;
        const outside = turn >= 0 ? -1 : 1;
        const s = sampleRoad(sample.t, roadSample);
        const dist = s.roadWidth * 0.5 + 1.15;
        const pos = s.pos.clone().addScaledVector(s.right, outside * dist);
        pos.y = getTerrainY(s, pos.x, pos.z, dist);
        dummy.position.set(pos.x, pos.y + 0.42, pos.z);
        dummy.rotation.set(0, Math.atan2(s.tan.x, s.tan.z), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
        colors.push(matrices.length % 2 === 0 ? red : white);
    }

    if (matrices.length === 0) return;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.72, 1.35), mat, matrices.length);
    matrices.forEach((matrix, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, colors[i]);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    addInstances(mesh);
}

function buildDistantHills(): void {
    const positions: number[] = [];
    const indices: number[] = [];
    let hill = 0;
    for (let t = 0.04; t <= 0.96; t += 0.08) {
        const s = sampleRoad(t, roadSample);
        for (const side of [-1, 1]) {
            const dist = 168 + (hill % 3) * 18;
            const baseX = s.pos.x + s.right.x * side * dist;
            const baseZ = s.pos.z + s.right.z * side * dist;
            const height = 26 + (hill % 4) * 7;
            const width = 42 + (hill % 3) * 8;
            const baseY = s.pos.y - 6;
            const base = positions.length / 3;
            const segs = 6;
            positions.push(baseX, baseY + height, baseZ);
            for (let i = 0; i <= segs; i++) {
                const a = (i / segs) * Math.PI * 2;
                positions.push(baseX + Math.cos(a) * width, baseY, baseZ + Math.sin(a) * width * 0.72);
            }
            for (let i = 0; i < segs; i++) {
                indices.push(base, base + 1 + i, base + 2 + i);
            }
            hill++;
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x7f9eae, roughness: 1, flatShading: true }));
    addToCourse(mesh);
}
