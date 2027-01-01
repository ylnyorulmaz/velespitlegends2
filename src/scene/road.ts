import * as THREE from 'three';
import { WORLD_LENGTH, setWorldLength } from '../data/constants';
import { DEFAULT_ROAD_WIDTH, getCourse, sectorAt, type CourseDef, type SurfaceType } from '../data/courses';
import { clamp, lerp } from '../engine/math';
import { gameState } from '../state/gameState';

function smoothstep(x: number): number {
    const t = clamp(x, 0, 1);
    return t * t * (3 - 2 * t);
}

function widthAt(course: CourseDef, t: number): number {
    const ramp = 0.03;
    const widthOf = (progress: number) => sectorAt(course, progress)?.roadWidth ?? DEFAULT_ROAD_WIDTH;
    for (const sector of course.sectors) {
        if (t >= sector.startProgress - ramp && t <= sector.startProgress + ramp) {
            const before = widthOf(sector.startProgress - ramp - 0.0001);
            const f = smoothstep((t - (sector.startProgress - ramp)) / (ramp * 2));
            return lerp(before, sector.roadWidth, f);
        }
        if (t >= sector.endProgress - ramp && t <= sector.endProgress + ramp) {
            const after = widthOf(sector.endProgress + ramp + 0.0001);
            const f = smoothstep((t - (sector.endProgress - ramp)) / (ramp * 2));
            return lerp(sector.roadWidth, after, f);
        }
    }
    return widthOf(t);
}

function clampRoadHeights(samples: { pos: THREE.Vector3 }[]): void {
    const limit = 0.11;
    for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < samples.length; i++) {
            const prev = samples[i - 1].pos;
            const pos = samples[i].pos;
            const horiz = Math.hypot(pos.x - prev.x, pos.z - prev.z) || 0.001;
            const maxDy = limit * horiz;
            const dy = pos.y - prev.y;
            if (dy > maxDy) pos.y = prev.y + maxDy;
            else if (dy < -maxDy) pos.y = prev.y - maxDy;
        }
        for (let i = samples.length - 2; i >= 0; i--) {
            const next = samples[i + 1].pos;
            const pos = samples[i].pos;
            const horiz = Math.hypot(next.x - pos.x, next.z - pos.z) || 0.001;
            const maxDy = limit * horiz;
            const dy = pos.y - next.y;
            if (dy > maxDy) pos.y = next.y + maxDy;
            else if (dy < -maxDy) pos.y = next.y - maxDy;
        }
    }
}

function writeSectorGrades(course: CourseDef): void {
    const samples = gameState.roadSamples;
    for (const sector of course.sectors) {
        let sum = 0;
        let count = 0;
        let maxGrade = 0;
        let minGrade = 0;
        for (const sample of samples) {
            if (sample.t < sector.startProgress || sample.t > sector.endProgress) continue;
            sum += sample.grade;
            count += 1;
            maxGrade = Math.max(maxGrade, sample.grade);
            minGrade = Math.min(minGrade, sample.grade);
        }
        const avg = count ? (sum / count) * 100 : 0;
        sector.avgGrade = Math.round(avg * 10) / 10;
        const extreme = Math.abs(minGrade) > Math.abs(maxGrade) ? minGrade : maxGrade;
        sector.maxGrade = Math.round(extreme * 1000) / 10;
    }
}

export function buildRoadSpline(): void {
    const course = getCourse(gameState.courseId);
    const shapeScale = course.worldLength / 1700;
    const pts = course.waypoints.map(point => new THREE.Vector3(point.x * shapeScale, point.y * shapeScale, -point.t * course.worldLength));
    gameState.roadCurve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    setWorldLength(gameState.roadCurve.getLength());

    gameState.roadSamples = [];
    const N = 600;
    const raw: { t: number; pos: THREE.Vector3 }[] = [];
    for (let i = 0; i <= N; i++) {
        const t = i / N;
        raw.push({ t, pos: gameState.roadCurve.getPoint(t) });
    }
    clampRoadHeights(raw);

    for (let i = 0; i <= N; i++) {
        const t = i / N;
        const pos = raw[i].pos;
        const prev = raw[Math.max(0, i - 1)].pos;
        const next = raw[Math.min(N, i + 1)].pos;
        const tan = new THREE.Vector3().subVectors(next, prev).normalize();
        const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
        const horizLen = Math.hypot(tan.x, tan.z) || 0.001;
        const grade = clamp(tan.y / horizLen, -0.11, 0.11);
        const sector = sectorAt(course, t);
        gameState.roadSamples.push({
            t, pos, tan, right, grade, curvature: 0,
            roadWidth: widthAt(course, t),
            surface: sector?.surface ?? 'asphalt'
        });
    }
    for (let i = 1; i < N; i++) {
        const prev = gameState.roadSamples[i - 1].tan;
        const next = gameState.roadSamples[i + 1].tan;
        const dYaw = Math.hypot(next.x - prev.x, next.z - prev.z);
        gameState.roadSamples[i].curvature = dYaw * 18;
    }
    writeSectorGrades(course);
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
    const roadWidth = lerp(a.roadWidth, b.roadWidth, frac);
    const surface: SurfaceType = frac < 0.5 ? a.surface : b.surface;
    return { pos, tan, right, grade, curvature, roadWidth, surface };
}
