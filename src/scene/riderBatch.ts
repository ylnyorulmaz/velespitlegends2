import * as THREE from 'three';
import { gameState } from '../state/gameState';

interface RiderBatch {
    mesh: THREE.InstancedMesh;
    sources: THREE.Mesh[];
}

let batches: RiderBatch[] = [];
const matrix = new THREE.Matrix4();
const color = new THREE.Color();

export function clearRiderBatches(): void {
    batches.forEach(batch => {
        batch.mesh.parent?.remove(batch.mesh);
        batch.mesh.geometry.dispose();
        const material = batch.mesh.material;
        if (!Array.isArray(material)) material.dispose();
    });
    batches = [];
}

export function buildRiderBatches(): void {
    clearRiderBatches();
    const groups = new Map<string, THREE.Mesh[]>();
    gameState.cyclists.forEach(cyclist => {
        cyclist.root.traverse(obj => {
            const mesh = obj as THREE.Mesh;
            const key = mesh.userData.batch as string | undefined;
            if (!mesh.isMesh || !key) return;
            const list = groups.get(key) || [];
            list.push(mesh);
            groups.set(key, list);
            mesh.visible = false;
        });
    });
    groups.forEach(sources => {
        const source = sources[0];
        const material = (source.material as THREE.MeshStandardMaterial).clone();
        material.color.set(0xffffff);
        const mesh = new THREE.InstancedMesh(source.geometry, material, sources.length);
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        sources.forEach((item, index) => {
            const srcMat = item.material as THREE.MeshStandardMaterial;
            mesh.setColorAt(index, srcMat.color || color.set(0xffffff));
        });
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        gameState.scene?.add(mesh);
        batches.push({ mesh, sources });
    });
    syncRiderBatches();
}

export function syncRiderBatches(): void {
    batches.forEach(batch => {
        batch.sources.forEach((source, index) => {
            source.updateMatrixWorld(true);
            matrix.copy(source.matrixWorld);
            batch.mesh.setMatrixAt(index, matrix);
        });
        batch.mesh.instanceMatrix.needsUpdate = true;
    });
}
