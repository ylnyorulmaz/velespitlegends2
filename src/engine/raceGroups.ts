import { WORLD_LENGTH } from '../data/constants';
import { gameState } from '../state/gameState';
import type { Cyclist } from '../scene/cyclist';

export interface RaceGroup {
    label: string;
    riders: Cyclist[];
    front: Cyclist;
    gapSec: number;
}

export function computeRaceGroups(): RaceGroup[] {
    const riders = gameState.cyclists.filter(c => !c.finished).slice().sort((a, b) => b.progress - a.progress);
    if (riders.length === 0) return [];

    const clusters: Cyclist[][] = [[riders[0]]];
    for (let i = 1; i < riders.length; i++) {
        const gapM = (riders[i - 1].progress - riders[i].progress) * WORLD_LENGTH;
        if (gapM < 18) clusters[clusters.length - 1].push(riders[i]);
        else clusters.push([riders[i]]);
    }

    const avgSpeed = riders.reduce((sum, c) => sum + Math.max(c.speed, 4), 0) / riders.length;
    const largest = clusters.reduce((best, group) => group.length > best.length ? group : best, clusters[0]);
    const pelotonIndex = clusters.indexOf(largest);

    return clusters.map((group, index) => {
        let label = 'TAKİP';
        if (clusters.length === 1) label = 'PELOTON';
        else if (index === 0 && group.length <= 4) label = 'KAÇIŞ';
        else if (index === pelotonIndex) label = 'PELOTON';
        else if (index > pelotonIndex) label = group.length >= 3 ? 'GRUPETTO' : 'GERİDE';
        const gapM = (clusters[0][0].progress - group[0].progress) * WORLD_LENGTH;
        return {
            label,
            riders: group,
            front: group[0],
            gapSec: index === 0 ? 0 : gapM / avgSpeed
        };
    });
}

export function markThreeKmProtection(rider: Cyclist, progress: number): void {
    const groups = computeRaceGroups();
    const group = groups.find(item => item.riders.includes(rider));
    const ref = group?.riders.find(item => item !== rider && item.mechanicalState === 'none') || group?.front;
    rider.is3KmProtected = true;
    rider.protected3KmRefId = ref && ref !== rider ? ref.id : null;
    void progress;
}

export function officialFinishTime(c: Cyclist): number {
    const own = c.exactFinishTime || c.finishTime;
    if (!c.is3KmProtected || !c.protected3KmRefId) return own;
    const ref = gameState.cyclists.find(item => item.id === c.protected3KmRefId);
    if (!ref || !ref.finished) return own;
    const refTime = ref.exactFinishTime || ref.finishTime;
    return Math.min(own, refTime);
}
