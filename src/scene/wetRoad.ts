import * as THREE from 'three';

const rainUniform = { value: 0 };
let enabled = true;
let roadMaterial: THREE.MeshStandardMaterial | null = null;

export function applyWetRoad(material: THREE.MeshStandardMaterial): void {
    roadMaterial = material;
    material.onBeforeCompile = shader => {
        if (!enabled) return;
        shader.uniforms.uRain = rainUniform;
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>
varying vec3 vWetWorld;`)
            .replace('#include <project_vertex>', `#include <project_vertex>
vWetWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
uniform float uRain;
varying vec3 vWetWorld;
float wetHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float wetPuddle() {
    return smoothstep(0.58, 0.86, wetHash(floor(vWetWorld.xz * 0.28))) * uRain;
}`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.14, wetPuddle());`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.indirectSpecular *= 1.0 + wetPuddle() * 1.35;`);
    };
    material.customProgramCacheKey = () => enabled ? 'pcm-r128-wet-road-v2:on' : 'pcm-r128-wet-road-v2:off';
    material.needsUpdate = true;
}

export function setWetRoadRain(amount: number): void {
    rainUniform.value = enabled ? amount : 0;
}

export function setWetRoadEnabled(next: boolean): void {
    if (enabled === next) {
        if (!enabled) rainUniform.value = 0;
        return;
    }
    enabled = next;
    if (!enabled) rainUniform.value = 0;
    if (roadMaterial) roadMaterial.needsUpdate = true;
}
