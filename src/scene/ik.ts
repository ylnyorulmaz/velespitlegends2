import * as THREE from 'three';
import { clamp, lerp } from '../engine/math';

const _dir = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _down = new THREE.Vector3(0, -1, 0);
const _toTarget = new THREE.Vector3();
const _bendOrtho = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _end = new THREE.Vector3();
const _ik = { mid: _mid, end: _end };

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
    _dir.subVectors(end, start);
    const len = _dir.length();
    group.position.copy(start);
    if (len > 0.0001) {
        _q.setFromUnitVectors(_down, _dir.normalize());
        group.quaternion.copy(_q);
    }
}

export function solveTwoBoneIK(rootPos: THREE.Vector3, targetPos: THREE.Vector3, len1: number, len2: number, bendDir: THREE.Vector3) {
    _toTarget.subVectors(targetPos, rootPos);
    const maxDist = (len1 + len2) * 0.992;
    const minDist = Math.abs(len1 - len2) + 0.02;
    const dist = clamp(_toTarget.length(), minDist, maxDist);
    _toTarget.normalize();

    const cosA = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    _bendOrtho.copy(bendDir).addScaledVector(_toTarget, -bendDir.dot(_toTarget));
    if (_bendOrtho.lengthSq() < 0.0001) _bendOrtho.set(0, 0, 1);
    _bendOrtho.normalize();

    _mid.copy(rootPos)
        .addScaledVector(_toTarget, len1 * cosA)
        .addScaledVector(_bendOrtho, len1 * sinA);

    _end.copy(rootPos).addScaledVector(_toTarget, dist);
    return _ik;
}
