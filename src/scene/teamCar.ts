import * as THREE from 'three';
import { gameState } from '../state/gameState';
import type { TeamCar } from '../types';
import { makeGlowSprite } from './graphics';

// ===================== 3D TAKIM ARABASI (TAVANINDA YEDEK BİSİKLETLER) =====================
export function createTeamCar(): TeamCar {
    const car = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.35, roughness: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.4, roughness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.15, envMapIntensity: 0.9 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.3 });

    // Alt gövde
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 4.3), redMat);
    body.position.y = 0.66;
    body.castShadow = true;
    body.receiveShadow = true;
    car.add(body);

    // Altın yarış şeridi
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 4.32), goldMat);
    stripe.position.y = 0.64;
    car.add(stripe);

    // Kabin & camlar
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.62, 2.35), redMat);
    cabin.position.set(0, 1.28, -0.25);
    cabin.castShadow = true;
    car.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.50, 2.42), glassMat);
    windshield.position.set(0, 1.28, -0.25);
    car.add(windshield);

    // Farlar (+Z ön) ve stoplar (-Z arka)
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    [-0.65, 0.65].forEach(x => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), headMat);
        hl.position.set(x, 0.74, 2.15);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), tailMat);
        tl.position.set(x, 0.74, -2.15);
        car.add(hl, tl);
    });

    // Tepe çakar lambası
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.24), beaconMat);
    beacon.position.set(0, 1.66, 0.55);
    car.add(beacon);
    const beaconGlow = makeGlowSprite('rgba(251, 191, 36, 0.95)', 2.4);
    beaconGlow.position.set(0, 1.78, 0.55);
    car.add(beaconGlow);

    // Tavan barları + 2 adet yedek bisiklet
    const rackMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 });
    [-0.55, 0.55].forEach(rx => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.7), rackMat);
        rail.position.set(rx, 1.63, -0.45);
        car.add(rail);

        // Basit yedek bisiklet silüeti
        const spare = new THREE.Group();
        const wGeo = new THREE.TorusGeometry(0.28, 0.035, 8, 16);
        const w1 = new THREE.Mesh(wGeo, wheelMat);
        w1.rotation.y = Math.PI / 2;
        w1.position.set(0, 0.30, 0.45);
        const w2 = new THREE.Mesh(wGeo, wheelMat);
        w2.rotation.y = Math.PI / 2;
        w2.position.set(0, 0.30, -0.45);
        const fr = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.85, 6), goldMat);
        fr.rotation.x = Math.PI / 2;
        fr.position.set(0, 0.48, 0);
        spare.add(w1, w2, fr);
        spare.position.set(rx, 1.66, -0.45);
        car.add(spare);
    });

    // 4 Tekerlek
    const wheels: THREE.Group[] = [];
    const wPos = [[-0.96, 0.36, 1.32], [0.96, 0.36, 1.32], [-0.96, 0.36, -1.32], [0.96, 0.36, -1.32]];
    wPos.forEach(p => {
        const wg = new THREE.Group();
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 16), wheelMat);
        tire.rotation.z = Math.PI / 2;
        tire.castShadow = true;
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.26, 10), rimMat);
        rim.rotation.z = Math.PI / 2;
        wg.add(tire, rim);
        wg.position.set(p[0], p[1], p[2]);
        car.add(wg);
        wheels.push(wg);
    });

    gameState.scene!.add(car);
    return {
        mesh: car,
        wheels,
        beaconMat,
        progress: 0.003,
        speed: 10,
        lateral: 2.2
    };
}
