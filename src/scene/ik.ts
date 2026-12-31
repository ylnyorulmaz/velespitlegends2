import * as THREE from 'three';
import { clamp, lerp } from '../engine/math';

// ===================== 2-KEMİKLİ IK & ORGANİK BİSİKLETÇİ SINIFI =====================
export function createTaperedLimb(rTop: number, rBot: number, len: number, mat: THREE.Material): THREE.Mesh {
    const pts = [];
    const segs = 8;
    for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const bulge = Math.sin(t * Math.PI) * 0.16;
        const r = lerp(rTop, rBot, t) * (1 + bulge);
        pts.push(new THREE.Vector2(Math.max(0.012, r), -t * len));
    }
    const geo = new THREE.LatheGeometry(pts, 10);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return mesh;
}

export function alignBone(group: THREE.Group, start: THREE.Vector3, end: THREE.Vector3): void {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    group.position.copy(start);
    if (len > 0.0001) {
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
        group.quaternion.copy(q);
    }
}

export function solveTwoBoneIK(rootPos: THREE.Vector3, targetPos: THREE.Vector3, len1: number, len2: number, bendDir: THREE.Vector3) {
    const toTarget = new THREE.Vector3().subVectors(targetPos, rootPos);
    const maxDist = (len1 + len2) * 0.992;
    const minDist = Math.abs(len1 - len2) + 0.02;
    const dist = clamp(toTarget.length(), minDist, maxDist);
    const dir = toTarget.clone().normalize();

    const cosA = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    // bendDir'i dir'e dik hale getir
    const bendOrtho = bendDir.clone().addScaledVector(dir, -bendDir.dot(dir));
    if (bendOrtho.lengthSq() < 0.0001) bendOrtho.set(0, 0, 1);
    bendOrtho.normalize();

    const mid = rootPos.clone()
        .addScaledVector(dir, len1 * cosA)
        .addScaledVector(bendOrtho, len1 * sinA);

    const clampedEnd = rootPos.clone().addScaledVector(dir, dist);
    return { mid, end: clampedEnd };
}
