export let STAGE_KM = 5.5;
export let WORLD_LENGTH = 1700;
export let ROAD_WIDTH = 11.5;
export let KOM_PROGRESS = 3.5 / 5.5;
export let INTERMEDIATE_SPRINT_PROGRESS = 1.8 / 5.5;

export const CAM_MODES = ['Kuş Bakışı', 'Helikopter', 'Yakın Takip'] as const;

export function setStageMetrics(distanceKm: number, worldLength: number, komProgress: number, sprintProgress: number): void {
    STAGE_KM = distanceKm;
    WORLD_LENGTH = worldLength;
    KOM_PROGRESS = komProgress;
    INTERMEDIATE_SPRINT_PROGRESS = sprintProgress;
}
