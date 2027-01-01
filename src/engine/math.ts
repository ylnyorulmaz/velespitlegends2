export const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const damp = (current: number, target: number, k: number, dt: number): number => {
    const alpha = 1 - Math.exp(-k * dt);
    return current + (target - current) * alpha;
};
