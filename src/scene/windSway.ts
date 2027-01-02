import * as THREE from 'three';
import { gameState } from '../state/gameState';

const uniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 0 },
    uWindDir: { value: new THREE.Vector2(1, 0) }
};

const materials = new Set<THREE.MeshStandardMaterial>();
let enabled = true;

export function applyWindSway(material: THREE.MeshStandardMaterial): void {
    materials.add(material);
    material.onBeforeCompile = shader => {
        if (!enabled) return;
        shader.uniforms.uTime = uniforms.uTime;
        shader.uniforms.uWindStrength = uniforms.uWindStrength;
        shader.uniforms.uWindDir = uniforms.uWindDir;
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>
uniform float uTime;
uniform float uWindStrength;
uniform vec2 uWindDir;`)
            .replace('#include <project_vertex>', `
vec4 windPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
    windPosition = instanceMatrix * windPosition;
#endif
#ifdef USE_INSTANCING
float swayHeight = windPosition.y - instanceMatrix[3].y;
#else
float swayHeight = windPosition.y;
#endif
float sway = sin(uTime * 1.35 + windPosition.x * 0.07 + windPosition.z * 0.05) * uWindStrength * clamp(swayHeight * 0.28, 0.0, 1.0);
windPosition.x += uWindDir.x * sway;
windPosition.z += uWindDir.y * sway;
vec4 mvPosition = modelViewMatrix * windPosition;
gl_Position = projectionMatrix * mvPosition;
`);
    };
    material.customProgramCacheKey = () => enabled ? 'pcm-r128-wind-sway-v1:on' : 'pcm-r128-wind-sway-v1:off';
    material.needsUpdate = true;
}

export function resetWindMaterials(): void {
    materials.clear();
}

export function setWindEnabled(next: boolean): void {
    if (enabled === next) {
        if (!enabled) uniforms.uWindStrength.value = 0;
        return;
    }
    enabled = next;
    if (!enabled) uniforms.uWindStrength.value = 0;
    materials.forEach(material => {
        material.needsUpdate = true;
    });
}

export function updateWindSway(dt: number): void {
    uniforms.uTime.value += dt;
    const strength = enabled ? Math.min(0.55, gameState.windSpeedKmh / 48) : 0;
    uniforms.uWindStrength.value = strength;
    uniforms.uWindDir.value.set(Math.sin(gameState.windAngle), Math.cos(gameState.windAngle));
}
