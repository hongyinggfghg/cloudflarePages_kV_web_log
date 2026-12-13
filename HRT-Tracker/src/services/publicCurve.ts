import type { HRTMode, SimulationResult } from '../../logic';

export type PublicCurveId =
    | 'e2_total'
    | 'e2_free'
    | 'e2_bioavailable'
    | 't_total'
    | 't_free'
    | 't_bioavailable'
    | 'cpa'
    | 'bicalutamide';

export type PublicCurveUnit = 'pg/mL' | 'ng/dL' | 'ng/mL';

export interface PublicCurve {
    id: PublicCurveId;
    unit: PublicCurveUnit;
    /** Hours before publication time, ordered from oldest to newest. */
    points: [number, number][];
}

const WINDOW_HOURS = 14 * 24;
const MAX_POINTS = 240;

const CURVE_SOURCES: {
    id: PublicCurveId;
    unit: PublicCurveUnit;
    values: (simulation: SimulationResult) => number[] | undefined;
    calibrateE2?: boolean;
}[] = [
    { id: 'e2_total', unit: 'pg/mL', values: simulation => simulation.concPGmL_E2, calibrateE2: true },
    { id: 'e2_free', unit: 'pg/mL', values: simulation => simulation.concPGmL_E2_free, calibrateE2: true },
    {
        id: 'e2_bioavailable',
        unit: 'pg/mL',
        values: simulation => simulation.concPGmL_E2_bioavailable,
        calibrateE2: true,
    },
    { id: 't_total', unit: 'ng/dL', values: simulation => simulation.concNGdL_T },
    { id: 't_free', unit: 'ng/dL', values: simulation => simulation.concNGdL_T_free },
    { id: 't_bioavailable', unit: 'ng/dL', values: simulation => simulation.concNGdL_T_bioavailable },
    { id: 'cpa', unit: 'ng/mL', values: simulation => simulation.concPGmL_CPA },
    { id: 'bicalutamide', unit: 'ng/mL', values: simulation => simulation.concPGmL_BICA },
];

export function buildPublicCurves(
    simulation: SimulationResult | null,
    _mode: HRTMode,
    calibrationFn: (timeH: number) => number,
): PublicCurve[] {
    if (!simulation) return [];

    const nowH = Date.now() / 3_600_000;
    return CURVE_SOURCES.flatMap(source => {
        const values = source.values(simulation);
        if (!values) return [];

        const samples: [number, number][] = [];
        for (let i = 0; i < simulation.timeH.length; i++) {
            const timeH = simulation.timeH[i];
            if (!Number.isFinite(timeH)) continue;
            const hoursAgo = nowH - timeH;
            if (hoursAgo < 0 || hoursAgo > WINDOW_HOURS) continue;

            const raw = values[i] * (source.calibrateE2 ? calibrationFn(timeH) : 1);
            if (!Number.isFinite(raw) || raw < 0) continue;
            samples.push([Math.round(hoursAgo * 4) / 4, Math.round(raw * 10) / 10]);
        }

        if (samples.length < 2 || !samples.some(([, value]) => value > 0)) return [];
        const points =
            samples.length <= MAX_POINTS
                ? samples
                : Array.from({ length: MAX_POINTS }, (_, index) => {
                      const sampleIndex = Math.round((index * (samples.length - 1)) / (MAX_POINTS - 1));
                      return samples[sampleIndex];
                  });
        return [{ id: source.id, unit: source.unit, points }];
    });
}
