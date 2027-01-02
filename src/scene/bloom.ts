import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { gameState } from '../state/gameState';

let composer: EffectComposer | null = null;
let bloomPass: UnrealBloomPass | null = null;

function keepComposerColor(pass: UnrealBloomPass, target: EffectComposer): void {
    // r128 applies ACES while the scene is drawn into the composer target.
    // The blit and bloom materials must not tone-map that buffer a second time,
    // or High goes darker than Medium. The target stays linear so the screen
    // pass still does the single sRGB encode.
    pass.basic.toneMapped = false;
    pass.materialCopy.toneMapped = false;
    pass.materialHighPassFilter.toneMapped = false;
    pass.compositeMaterial.toneMapped = false;
    pass.separableBlurMaterials.forEach(material => {
        material.toneMapped = false;
    });
    target.copyPass.material.toneMapped = false;
    target.renderTarget1.texture.encoding = THREE.LinearEncoding;
    target.renderTarget2.texture.encoding = THREE.LinearEncoding;
}

export function disposeBloom(): void {
    if (bloomPass) {
        bloomPass.dispose();
        bloomPass = null;
    }
    if (composer) {
        composer.renderTarget1.dispose();
        composer.renderTarget2.dispose();
        composer = null;
    }
}

export function resizeBloom(): void {
    const renderer = gameState.renderer;
    if (!composer || !renderer || gameState.graphicsQuality !== 'high') return;
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
}

export function syncBloom(quality: 'low' | 'medium' | 'high'): void {
    const renderer = gameState.renderer;
    const scene = gameState.scene;
    const camera = gameState.camera;
    if (!renderer || !scene || !camera) return;
    if (quality !== 'high') {
        disposeBloom();
        return;
    }
    if (composer && bloomPass) {
        resizeBloom();
        return;
    }
    disposeBloom();
    const pixelRatio = renderer.getPixelRatio();
    const target = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(window.innerWidth * pixelRatio)),
        Math.max(1, Math.floor(window.innerHeight * pixelRatio)),
        {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat,
            encoding: THREE.LinearEncoding
        }
    );
    composer = new EffectComposer(renderer, target);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(window.innerWidth, window.innerHeight);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.28, 0.35, 0.88);
    composer.addPass(bloomPass);
    keepComposerColor(bloomPass, composer);
}

let sceneDrawCalls = 0;

export function getSceneDrawCalls(): number {
    return sceneDrawCalls;
}

export function renderFrame(): void {
    const renderer = gameState.renderer;
    const scene = gameState.scene;
    const camera = gameState.camera;
    if (!renderer || !scene || !camera) return;
    if (composer && gameState.graphicsQuality === 'high') {
        const original = renderer.render.bind(renderer);
        renderer.render = ((nextScene: THREE.Object3D, nextCamera: THREE.Camera) => {
            original(nextScene, nextCamera);
            if (nextScene === scene) sceneDrawCalls = renderer.info.render.calls;
        }) as typeof renderer.render;
        try {
            composer.render();
        } finally {
            renderer.render = original;
        }
    } else {
        renderer.render(scene, camera);
        sceneDrawCalls = renderer.info.render.calls;
    }
}
