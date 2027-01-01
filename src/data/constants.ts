export let STAGE_KM = 5.5;
export let WORLD_LENGTH = 1700;
export let UNITS_PER_KM = WORLD_LENGTH / STAGE_KM;
export let ROAD_WIDTH = 11.5;
export let KOM_PROGRESS = 3.5 / 5.5;
export let INTERMEDIATE_SPRINT_PROGRESS = 1.8 / 5.5;
export const FINISH_PROGRESS = 0.996;

export const CAM_MODES = ['Kuş Bakışı', 'Helikopter', 'Yakın Takip'] as const;

export function kmToProgress(km: number): number {
    return km / STAGE_KM;
}

export function metersToProgress(meters: number): number {
    return kmToProgress(meters / 1000);
}

export function staminaClockScale(): number {
    return 3.55 * (1700 / STAGE_KM) / 3600;
}

export function sceneryScale(): number {
    return WORLD_LENGTH / 1700;
}

export function speedToKmh(speedUnitsPerSec: number): number {
    return speedUnitsPerSec * 3.6;
}

export function setStageMetrics(distanceKm: number, worldLength: number, komProgress: number, sprintProgress: number): void {
    STAGE_KM = distanceKm;
    WORLD_LENGTH = worldLength;
    UNITS_PER_KM = WORLD_LENGTH / STAGE_KM;
    KOM_PROGRESS = komProgress;
    INTERMEDIATE_SPRINT_PROGRESS = sprintProgress;
}

export function setWorldLength(worldLength: number): void {
    WORLD_LENGTH = worldLength;
    UNITS_PER_KM = WORLD_LENGTH / STAGE_KM;
}
