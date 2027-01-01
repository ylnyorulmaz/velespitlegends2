import * as THREE from 'three';
import { WORLD_LENGTH } from '../data/constants';
import { DEFAULT_ROAD_WIDTH, getCourse, sectorAt, type CourseDef, type SurfaceType } from '../data/courses';
import { clamp, lerp } from '../engine/math';
import { gameState } from '../state/gameState';

export function getElevationAtProgress(t: number): number {
    const course = getCourse(gameState.courseId);
    const points = course.waypoints;
    const ct = clamp(t, 0, 1);
    for (let i = 0; i < points.length - 1; i++) {
        if (ct >= points[i].t && ct <= points[i + 1].t) {
            const span = points[i + 1].t - points[i].t || 1;
            return lerp(points[i].y, points[i + 1].y, (ct - points[i].t) / span);
        }
    }
    return points[points.length - 1].y;
}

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

export function buildRoadSpline(): void {
    const course = getCourse(gameState.courseId);
    const pts = course.waypoints.map(point => new THREE.Vector3(point.x, point.y, -point.t * WORLD_LENGTH));
    gameState.roadCurve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);

    gameState.roadSamples = [];
    const N = 600;
    for (let i = 0; i <= N; i++) {
        const t = i / N;
        const pos = gameState.roadCurve.getPoint(t);
        const tan = gameState.roadCurve.getTangent(t).normalize();
        const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
        const horizLen = Math.hypot(tan.x, tan.z) || 0.001;
        const grade = tan.y / horizLen;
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
