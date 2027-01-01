import type * as THREE from 'three';

export interface RoadSample {
    t: number;
    pos: THREE.Vector3;
    tan: THREE.Vector3;
    right: THREE.Vector3;
    grade: number;
    curvature: number;
    roadWidth: number;
    surface: 'asphalt' | 'pave' | 'gravel';
}

export interface RoadPoint {
    pos: THREE.Vector3;
    tan: THREE.Vector3;
    right: THREE.Vector3;
    grade: number;
    curvature: number;
    roadWidth: number;
    surface: 'asphalt' | 'pave' | 'gravel';
}

export interface TeamCar {
    mesh: THREE.Group;
    wheels: THREE.Group[];
    beaconMat: THREE.MeshBasicMaterial;
    progress: number;
    speed: number;
    lateral: number;
}

export interface Cow {
    mesh: THREE.Group;
    headPivot: THREE.Group;
    tailPivot: THREE.Group;
    bubble: THREE.Sprite;
    isCalf: boolean;
    progress: number;
    mooTimer: number;
    cooldown: number;
    grazePhase: number;
}

export interface Spectator {
    mesh: THREE.Group;
    bodyGroup: THREE.Group;
    armL: THREE.Group;
    armR: THREE.Group;
    legL: THREE.Group;
    legR: THREE.Group;
    isRunner: boolean;
    type: string;
    phase: number;
    progress: number;
    side: number;
    latOffset: number;
    runState: string;
    runTimer: number;
}
