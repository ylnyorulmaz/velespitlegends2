import * as THREE from 'three';
import { TEAMS } from '../data/teams';
import { clamp, damp, lerp } from '../engine/math';
import { gameState } from '../state/gameState';
import { createJerseyTexture } from './textures';
import { createTaperedLimb, alignBone, solveTwoBoneIK } from './ik';

const _pL = new THREE.Vector3();
const _pR = new THREE.Vector3();
const _hipL = new THREE.Vector3();
const _hipR = new THREE.Vector3();
const _kneeBend = new THREE.Vector3(0, 0.15, 1);
const _kneeL = new THREE.Vector3();
const _kneeR = new THREE.Vector3();
const _footL = new THREE.Vector3();
const _footR = new THREE.Vector3();
const _shL = new THREE.Vector3();
const _shR = new THREE.Vector3();
const _gripL = new THREE.Vector3();
const _gripR = new THREE.Vector3();
const _gripRHelp = new THREE.Vector3();
const _elbowBend = new THREE.Vector3(0, -1, -0.35);
const _elbowL = new THREE.Vector3();
const _elbowR = new THREE.Vector3();
const _handL = new THREE.Vector3();
const _handR = new THREE.Vector3();
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function mergedMesh(geometries: THREE.BufferGeometry[], material: THREE.Material): THREE.Mesh {
    const merged = BufferGeometryUtils.mergeBufferGeometries(geometries, false);
    geometries.forEach(geo => geo.dispose());
    const mesh = new THREE.Mesh(merged || new THREE.BufferGeometry(), material);
    mesh.castShadow = true;
    return mesh;
}

function shouldersMeshSetup(group: THREE.Group, torsoMesh: THREE.Mesh, jerseyMat: THREE.Material): void {
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), jerseyMat);
    shoulders.position.set(0, 0.46, 0);
    shoulders.scale.set(1.28, 0.65, 0.78);
    shoulders.updateMatrix();
    const torsoGeo = torsoMesh.geometry.clone();
    torsoGeo.applyMatrix4(torsoMesh.matrix);
    const shoulderGeo = shoulders.geometry.clone();
    shoulderGeo.applyMatrix4(shoulders.matrix);
    group.add(mergedMesh([torsoGeo, shoulderGeo], jerseyMat));
}

function tubeGeometry(p1: number[], p2: number[], r: number): THREE.BufferGeometry {
    const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
    const v2 = new THREE.Vector3(p2[0], p2[1], p2[2]);
    const dir = new THREE.Vector3().subVectors(v2, v1);
    const geo = new THREE.CylinderGeometry(r, r, dir.length(), 7);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const mid = v1.clone().addScaledVector(dir, 0.5);
    geo.applyMatrix4(new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)));
    return geo;
}

export class Cyclist {
    id: string;
    index: number;
    team: typeof TEAMS[number];
    name: string;
    num: string;
    role: string;
    stats: typeof TEAMS[number]['riders'][number]['stats'];
    progress: number;
    lateral: number;
    targetLateral: number;
    speed: number;
    speedKmh: number;
    rank: number;
    order: string;
    trainSlot: number;
    protectTarget: Cyclist | null;
    bidonPhase: string;
    bidonTarget: Cyclist | null;
    plannedAttackKm: number | null;
    aiDecisionCooldown: number;
    breakawayRole: 'relay' | 'sit_on';
    sitOnTimer: number;
    markTarget: Cyclist | null;
    trainLane: number | null;
    gels: number;
    gelDigestTimer: number;
    gelBoostTimer: number;
    sprintPoints: number;
    passedIntermediate: boolean;
    finishSprintAwarded: boolean;
    greenStamina: number;
    yellowEffort: number;
    redExplosive: number;
    bottles: number;
    bottleDrinkTimer: number;
    windExposed: boolean;
    inDraft: boolean;
    draftLeader: Cyclist | null;
    currentGrade: number;
    currentCurvature: number;
    cadenceSmooth: number;
    finished: boolean;
    finishTime: number;
    exactFinishTime: number;
    officialTime: number;
    is3KmProtected: boolean;
    protected3KmRefId: string | null;
    maxSpeedKmh: number;
    breakawayKm: number;
    manualOverride: boolean;
    mechanicalState: 'none' | 'puncture_stopping' | 'servicing' | 'chasing_back';
    serviceTimer: number;
    slipTimer: number;
    helpArm: number;
    crankAngle: number;
    standBlend: number;
    headTurn: number;
    root: THREE.Group;
    selectRing!: THREE.Mesh;
    tiltGroup!: THREE.Group;
    frontWheel!: THREE.Group;
    rearWheel!: THREE.Group;
    crankGroup!: THREE.Group;
    pelvisGroup!: THREE.Group;
    torsoGroup!: THREE.Group;
    headGroup!: THREE.Group;
    thighLen!: number;
    shinLen!: number;
    upperArmLen!: number;
    foreArmLen!: number;
    thighL!: THREE.Group;
    shinL!: THREE.Group;
    thighR!: THREE.Group;
    shinR!: THREE.Group;
    uArmL!: THREE.Group;
    fArmL!: THREE.Group;
    uArmR!: THREE.Group;
    fArmR!: THREE.Group;

    constructor(team: typeof TEAMS[number], rDef: typeof TEAMS[number]['riders'][number], index: number) {

        this.id = team.id + '_' + rDef.num;
        this.index = index;
        this.team = team;
        this.name = rDef.name;
        this.num = rDef.num;
        this.role = rDef.role;
        this.stats = rDef.stats;

        // Yarış & Enerji durumu
        this.progress = 0.02;
        this.lateral = 0;
        this.targetLateral = 0;
        this.speed = 11.5;
        this.speedKmh = 41;
        this.rank = index + 1;

        this.order = 'conserve';
        this.trainSlot = 0;
        this.protectTarget = null;
        this.bidonPhase = 'none';
        this.bidonTarget = null;
        this.plannedAttackKm = null;
        this.aiDecisionCooldown = 0;
        this.breakawayRole = 'relay';
        this.sitOnTimer = 0;
        this.markTarget = null;
        this.trainLane = null;
        this.gels = 2;
        this.gelDigestTimer = 0;
        this.gelBoostTimer = 0;
        this.sprintPoints = 0;
        this.passedIntermediate = false;
        this.finishSprintAwarded = false;

        this.greenStamina = 100;
        this.yellowEffort = 100;
        this.redExplosive = 100;
        this.bottles = 2;
        this.bottleDrinkTimer = 0;
        this.windExposed = false;
        this.inDraft = false;
        this.draftLeader = null;
        this.currentGrade = 0;
        this.currentCurvature = 0;
        this.cadenceSmooth = 6;
        this.finished = false;
        this.finishTime = 0;
        this.exactFinishTime = 0;
        this.officialTime = 0;
        this.is3KmProtected = false;
        this.protected3KmRefId = null;
        this.maxSpeedKmh = 0;
        this.breakawayKm = 0;
        this.manualOverride = false;
        this.mechanicalState = 'none';
        this.serviceTimer = 0;
        this.slipTimer = 0;
        this.helpArm = 0;

        // Animasyon değişkenleri
        this.crankAngle = Math.random() * Math.PI * 2;
        this.standBlend = 0;
        this.headTurn = 0;

        this.root = new THREE.Group();
        this.root.userData.cyclist = this;
        this.buildModel();
        gameState.scene!.add(this.root);
    }

    buildModel(): void {
        // Seçim halkası
        const ringGeo = new THREE.RingGeometry(0.62, 0.80, 28);
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0xfbbf24,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.88
        });
        this.selectRing = new THREE.Mesh(ringGeo, ringMat);
        this.selectRing.rotation.x = -Math.PI / 2;
        this.selectRing.position.y = 0.05;
        this.selectRing.visible = false;
        this.root.add(this.selectRing);

        // Bisiklet + Sürücü yatırma grubu (atak/viraj salınımı için)
        this.tiltGroup = new THREE.Group();
        this.root.add(this.tiltGroup);

        // --- BİSİKLET MODELİ (+Z ileri) ---
        const frameMat = new THREE.MeshStandardMaterial({ color: this.team.primary, metalness: 0.55, roughness: 0.3, envMapIntensity: 0.8 });
        const darkMat  = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
        const tireMat  = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
        const rimMat   = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });

        const makeWheel = (zPos: number) => {
            const wg = new THREE.Group();
            wg.position.set(0, 0.34, zPos);
            const tire = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.032, 8, 22), tireMat);
            tire.rotation.y = Math.PI / 2;
            tire.castShadow = true;
            const rim = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.015, 6, 20), rimMat);
            rim.rotation.y = Math.PI / 2;
            const spokeGeos: THREE.BufferGeometry[] = [];
            for (let k = 0; k < 4; k++) {
                const spoke = new THREE.CylinderGeometry(0.006, 0.006, 0.58, 4);
                spoke.rotateX((k * Math.PI) / 4);
                spokeGeos.push(spoke);
            }
            wg.add(mergedMesh(spokeGeos, rimMat), tire, rim);
            return wg;
        };

        this.frontWheel = makeWheel(0.52);
        this.rearWheel = makeWheel(-0.52);
        this.tiltGroup.add(this.frontWheel, this.rearWheel);

        this.tiltGroup.add(mergedMesh([
            tubeGeometry([0, 0.34, -0.02], [0, 0.78, -0.20], 0.022),
            tubeGeometry([0, 0.34, -0.02], [0, 0.76,  0.34], 0.024),
            tubeGeometry([0, 0.78, -0.20], [0, 0.80,  0.34], 0.020),
            tubeGeometry([0, 0.34, -0.52], [0, 0.34, -0.02], 0.015),
            tubeGeometry([0, 0.34, -0.52], [0, 0.76, -0.19], 0.014)
        ], frameMat));
        const bar = new THREE.CylinderGeometry(0.016, 0.016, 0.42, 8);
        bar.rotateZ(Math.PI / 2);
        bar.translate(0, 0.88, 0.42);
        const leverL = new THREE.BoxGeometry(0.03, 0.07, 0.05);
        leverL.translate(0.16, 0.84, 0.46);
        const leverR = new THREE.BoxGeometry(0.03, 0.07, 0.05);
        leverR.translate(-0.16, 0.84, 0.46);
        this.tiltGroup.add(mergedMesh([
            tubeGeometry([0, 0.34,  0.52], [0, 0.82,  0.34], 0.018),
            tubeGeometry([0, 0.78, -0.20], [0, 0.92, -0.24], 0.016),
            bar, leverL, leverR
        ], darkMat));

        // Sele
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.24), darkMat);
        saddle.position.set(0, 0.94, -0.23);
        this.tiltGroup.add(saddle);

        // Aynakol & Krank
        this.crankGroup = new THREE.Group();
        this.crankGroup.position.set(0, 0.34, -0.02);
        const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.02, 12), rimMat);
        chainring.rotation.z = Math.PI / 2;
        this.crankGroup.add(chainring);
        this.tiltGroup.add(this.crankGroup);

        // --- ORGANİK İNSAN SÜRÜCÜ ---
        const jerseyMat = new THREE.MeshStandardMaterial({
            map: createJerseyTexture(this.team.primary, this.team.secondary, this.num),
            roughness: 0.65
        });
        const shortMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 });
        const skinMat  = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.72 });
        const shoeMat  = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
        const helmetMat = new THREE.MeshStandardMaterial({ color: this.team.secondary, roughness: 0.35, metalness: 0.2, envMapIntensity: 0.85 });

        // Pelvis & Gövde
        this.pelvisGroup = new THREE.Group();
        this.tiltGroup.add(this.pelvisGroup);

        const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), shortMat);
        pelvis.scale.set(1.1, 0.78, 0.95);
        this.pelvisGroup.add(pelvis);

        this.torsoGroup = new THREE.Group();
        this.torsoGroup.position.set(0, 0.05, 0.02);
        this.pelvisGroup.add(this.torsoGroup);

        // Atletik sırt / göğüs (Lathe benzeri organik küre + silindir)
        const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.13, 0.48, 12), jerseyMat);
        torsoMesh.position.set(0, 0.25, 0);
        torsoMesh.scale.set(1.18, 1.0, 0.75);
        torsoMesh.castShadow = true;
        torsoMesh.updateMatrix();
        shouldersMeshSetup(this.torsoGroup, torsoMesh, jerseyMat);

        // Boyun, kafa & aero kask
        this.headGroup = new THREE.Group();
        this.headGroup.position.set(0, 0.54, 0.05);
        this.torsoGroup.add(this.headGroup);

        const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), skinMat);
        head.position.set(0, 0.08, 0.03);
        head.castShadow = true;
        this.headGroup.add(head);

        const helmet = new THREE.Mesh(
            new THREE.SphereGeometry(0.128, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
            helmetMat
        );
        helmet.position.set(0, 0.10, 0.02);
        helmet.scale.set(1.0, 0.95, 1.28);
        helmet.castShadow = true;
        this.headGroup.add(helmet);

        const helmetStripe = new THREE.BoxGeometry(0.035, 0.02, 0.22);
        helmetStripe.translate(0, 0.16, 0.04);
        this.headGroup.add(mergedMesh([helmetStripe], helmetMat));

        // Gözlük
        const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.06), darkMat);
        glasses.position.set(0, 0.08, 0.12);
        this.headGroup.add(glasses);

        // Bacaklar (2-kemikli IK: uyluk + baldır + ayakkabı)
        this.thighLen = 0.42;
        this.shinLen = 0.42;
        this.upperArmLen = 0.28;
        this.foreArmLen = 0.27;

        this.thighL = new THREE.Group(); this.thighL.add(createTaperedLimb(0.085, 0.058, this.thighLen, shortMat));
        this.shinL  = new THREE.Group(); this.shinL.add(createTaperedLimb(0.054, 0.036, this.shinLen, skinMat));
        const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, 0.16), shoeMat);
        shoeL.position.set(0, -this.shinLen, 0.04);
        this.shinL.add(shoeL);

        this.thighR = new THREE.Group(); this.thighR.add(createTaperedLimb(0.085, 0.058, this.thighLen, shortMat));
        this.shinR  = new THREE.Group(); this.shinR.add(createTaperedLimb(0.054, 0.036, this.shinLen, skinMat));
        const shoeR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, 0.16), shoeMat);
        shoeR.position.set(0, -this.shinLen, 0.04);
        this.shinR.add(shoeR);

        this.tiltGroup.add(this.thighL, this.shinL, this.thighR, this.shinR);

        // Kollar (2-kemikli IK: üst kol + ön kol)
        this.uArmL = new THREE.Group(); this.uArmL.add(createTaperedLimb(0.052, 0.040, this.upperArmLen, jerseyMat));
        this.fArmL = new THREE.Group(); this.fArmL.add(createTaperedLimb(0.038, 0.028, this.foreArmLen, skinMat));
        this.uArmR = new THREE.Group(); this.uArmR.add(createTaperedLimb(0.052, 0.040, this.upperArmLen, jerseyMat));
        this.fArmR = new THREE.Group(); this.fArmR.add(createTaperedLimb(0.038, 0.028, this.foreArmLen, skinMat));
        this.tiltGroup.add(this.uArmL, this.fArmL, this.uArmR, this.fArmR);

        this.root.traverse(obj => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh || mesh === this.selectRing) return;
            const material = mesh.material as THREE.MeshStandardMaterial;
            if (material.map) return;
            const count = mesh.geometry.getAttribute('position')?.count || 0;
            mesh.userData.batch = `${mesh.geometry.type}:${count}:${material.metalness}:${material.roughness}`;
        });
    }

    updatePose(sdt: number, fullIk = true): void {
        this.selectRing.visible = (gameState.selectedCyclist === this && !gameState.followTeamCar);

        // Tekerlek ve pedal dönüşü
        const wheelSpin = (this.speed / 0.34) * sdt;
        this.frontWheel.rotation.x += wheelSpin;
        this.rearWheel.rotation.x += wheelSpin;

        const cadenceTarget = clamp(5.2 + this.speed * 0.42, 4.5, 13.5);
        this.cadenceSmooth = damp(this.cadenceSmooth, cadenceTarget, 6, sdt);
        this.crankAngle += this.cadenceSmooth * sdt;
        this.crankGroup.rotation.x = this.crankAngle;

        // Ayağa kalkma (Atak yaparken veya dik yokuşta)
        const wantsStand = (this.order === 'attack') || (this.currentGrade > 0.055 && this.speed > 5.0);
        this.standBlend = lerp(this.standBlend, wantsStand ? 1.0 : 0.0, clamp(sdt * 5.0, 0, 1));

        // Ayakta iken bisikleti sağa-sola ritmik yatır
        const rockAngle = Math.sin(this.crankAngle) * 0.14 * this.standBlend;
        const latLean = clamp((this.lateral - this.targetLateral) * 0.08, -0.18, 0.18);
        const curveLean = -Math.sign(this.lateral || 0.001) * clamp(this.currentCurvature * 0.16, 0, 0.08);
        this.tiltGroup.rotation.z = damp(this.tiltGroup.rotation.z, rockAngle + latLean + curveLean, 8, sdt);

        // Pelvis & Gövde pozisyonu
        const pelvisY = lerp(0.99, 1.13, this.standBlend) + Math.abs(Math.sin(this.crankAngle)) * 0.025 * this.standBlend;
        const pelvisZ = lerp(-0.22, -0.04, this.standBlend);
        this.pelvisGroup.position.set(0, pelvisY, pelvisZ);

        // +X rotasyonu gövdeyi öne (+Z) yatırır
        const torsoPitch = lerp(0.72, 0.56, this.standBlend);
        this.torsoGroup.rotation.x = torsoPitch;
        this.headGroup.rotation.x = -torsoPitch * 0.72;
        this.headGroup.rotation.y = this.headTurn;

        if (!fullIk) {
            if (this.slipTimer > 0) this.tiltGroup.rotation.z += 0.42;
            return;
        }

        const crankR = 0.165;
        const cY = 0.34, cZ = -0.02;
        _pL.set(0.11, cY - Math.cos(this.crankAngle) * crankR, cZ + Math.sin(this.crankAngle) * crankR);
        _pR.set(-0.11, cY + Math.cos(this.crankAngle) * crankR, cZ - Math.sin(this.crankAngle) * crankR);
        _hipL.set(0.10, pelvisY - 0.04, pelvisZ + 0.02);
        _hipR.set(-0.10, pelvisY - 0.04, pelvisZ + 0.02);

        const ikL = solveTwoBoneIK(_hipL, _pL, this.thighLen, this.shinLen, _kneeBend);
        _kneeL.copy(ikL.mid);
        _footL.copy(ikL.end);
        alignBone(this.thighL, _hipL, _kneeL);
        alignBone(this.shinL, _kneeL, _footL);

        const ikR = solveTwoBoneIK(_hipR, _pR, this.thighLen, this.shinLen, _kneeBend);
        _kneeR.copy(ikR.mid);
        _footR.copy(ikR.end);
        alignBone(this.thighR, _hipR, _kneeR);
        alignBone(this.shinR, _kneeR, _footR);

        const shY = pelvisY + 0.05 + Math.cos(torsoPitch) * 0.45;
        const shZ = pelvisZ + 0.02 + Math.sin(torsoPitch) * 0.45;
        _shL.set(0.19, shY, shZ);
        _shR.set(-0.19, shY, shZ);
        _gripL.set(0.19, 0.89, 0.42);
        _gripR.set(-0.19, 0.89, 0.42);

        const armL = solveTwoBoneIK(_shL, _gripL, this.upperArmLen, this.foreArmLen, _elbowBend);
        _elbowL.copy(armL.mid);
        _handL.copy(armL.end);
        alignBone(this.uArmL, _shL, _elbowL);
        alignBone(this.fArmL, _elbowL, _handL);

        const help = this.mechanicalState === 'puncture_stopping' || this.mechanicalState === 'servicing';
        this.helpArm = lerp(this.helpArm, help ? 1 : 0, clamp(sdt * 6, 0, 1));
        _gripRHelp.copy(_gripR);
        if (this.helpArm > 0.01) _gripRHelp.set(-0.28, 1.55, 0.05);
        const armR = solveTwoBoneIK(_shR, _gripRHelp, this.upperArmLen, this.foreArmLen, _elbowBend);
        _elbowR.copy(armR.mid);
        _handR.copy(armR.end);
        alignBone(this.uArmR, _shR, _elbowR);
        alignBone(this.fArmR, _elbowR, _handR);

        if (this.slipTimer > 0) {
            this.tiltGroup.rotation.z += 0.42;
        }
    }
}
