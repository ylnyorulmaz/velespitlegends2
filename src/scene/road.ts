import * as THREE from 'three';
import { WORLD_LENGTH } from '../data/constants';
import { clamp, lerp } from '../engine/math';
import { gameState } from '../state/gameState';
// ===================== PARKUR & YÜKSEKLİK MODELİ =====================
export function getElevationAtProgress(t: number): number {
    const climb1 = Math.exp(-Math.pow((t - 0.54) / 0.16, 2)) * 34;
    const climb2 = Math.exp(-Math.pow((t - 0.82) / 0.075, 2)) * 13;
    const edgeFade = Math.sin(clamp(t, 0, 1) * Math.PI);
    return (climb1 + climb2) * (0.2 + 0.8 * edgeFade);
}

export function buildRoadSpline(): void {
    const pts = [];
    const numCtrl = 46;
    for (let i = 0; i <= numCtrl; i++) {
        const t = i / numCtrl;
        const z = -t * WORLD_LENGTH;
        const x = Math.sin(t * Math.PI * 3.2) * 85 + Math.sin(t * Math.PI * 7.5) * 26;
        const y = getElevationAtProgress(t);
        pts.push(new THREE.Vector3(x, y, z));
    }
    gameState.roadCurve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);

    gameState.roadSamples = [];
    const N = 600;
    for (let i = 0; i <= N; i++) {
        const t = i / N;
        const pos = gameState.roadCurve!.getPoint(t);
        const tan = gameState.roadCurve!.getTangent(t).normalize();
        const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
        const horizLen = Math.hypot(tan.x, tan.z) || 0.001;
        const grade = tan.y / horizLen;
        gameState.roadSamples.push({ t, pos, tan, right, grade, curvature: 0 });
    }
    for (let i = 1; i < N; i++) {
        const prev = gameState.roadSamples[i - 1].tan;
        const next = gameState.roadSamples[i + 1].tan;
        const dYaw = Math.hypot(next.x - prev.x, next.z - prev.z);
        gameState.roadSamples[i].curvature = dYaw * 18;
    }
}

export function sampleRoad(t: number) {
    const ct = clamp(t, 0, 1);
    const idxF = ct * (gameState.roadSamples.length - 1);
    const i0 = Math.floor(idxF);
    const i1 = Math.min(i0 + 1, gameState.roadSamples.length - 1);
    const frac = idxF - i0;
    const a = gameState.roadSamples[i0];
    const b = gameState.roadSamples[i1];
    const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, frac);
    const tan = new THREE.Vector3().lerpVectors(a.tan, b.tan, frac).normalize();
    const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
    const grade = lerp(a.grade, b.grade, frac);
    const curvature = lerp(a.curvature, b.curvature, frac);
    return { pos, tan, right, grade, curvature };
}
