import type { HRTMode, SimulationResult } from '../../logic';

export interface PublicCurve {
    unit: 'pg/mL' | 'ng/dL';
    /** Hours before publication time, ordered from oldest to newest. */
    points: [number, number][];
}

const WINDOW_HOURS = 14 * 24;
const MAX_POINTS = 240;

export function buildPublicCurve(
    simulation: SimulationResult | null,
    mode: HRTMode,
    calibrationFn: (timeH: number) => number,
): PublicCurve {
    const unit = mode === 'transmasc' ? 'ng/dL' : 'pg/mL';
    if (!simulation) return { unit, points: [] };

    const nowH = Date.now() / 3_600_000;
    const samples: [number, number][] = [];
    for (let i = 0; i < simulation.timeH.length; i++) {
        const timeH = simulation.timeH[i];
        if (!Number.isFinite(timeH)) continue;
        const hoursAgo = nowH - timeH;
        if (hoursAgo < 0 || hoursAgo > WINDOW_HOURS) continue;

        const raw =
            mode === 'transmasc'
                ? (simulation.concNGdL_T?.[i] ?? 0)
                : (simulation.concPGmL_E2?.[i] ?? 0) * calibrationFn(timeH);
        if (!Number.isFinite(raw) || raw < 0) continue;
        samples.push([Math.round(hoursAgo * 4) / 4, Math.round(raw * 10) / 10]);
    }

    if (samples.length <= MAX_POINTS) return { unit, points: samples };
    const points = Array.from({ length: MAX_POINTS }, (_, index) => {
        const sampleIndex = Math.round((index * (samples.length - 1)) / (MAX_POINTS - 1));
        return samples[sampleIndex];
    });
    return { unit, points };
}
