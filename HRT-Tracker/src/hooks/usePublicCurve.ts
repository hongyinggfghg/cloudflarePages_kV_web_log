import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { HRTMode, SimulationResult } from '../../logic';
import { apiRequest } from '../services/apiClient';
import { buildPublicCurves } from '../services/publicCurve';

interface PublicCurveStatus {
    enabled: boolean;
    occupied: boolean;
    needsConsent: boolean;
}

interface UsePublicCurveOptions {
    token: string | null;
    userId: string | null;
    mode: HRTMode;
    ready: boolean;
    simulation: SimulationResult | null;
    calibrationFn: (timeH: number) => number;
}

type PublicCurveError = 'unavailable' | 'failed';

export const usePublicCurve = ({
    token,
    userId,
    mode,
    ready,
    simulation,
    calibrationFn,
}: UsePublicCurveOptions) => {
    const [status, setStatus] = useState<PublicCurveStatus>({
        enabled: false,
        occupied: false,
        needsConsent: false,
    });
    const [loadedFor, setLoadedFor] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [errorState, setErrorState] = useState<{ ownerKey: string; error: PublicCurveError | null } | null>(null);
    const enabledRef = useRef(false);
    const lastPublishedRef = useRef<string | null>(null);
    const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
    const writeVersionRef = useRef(0);
    const curves = useMemo(() => buildPublicCurves(simulation, mode, calibrationFn), [simulation, mode, calibrationFn]);
    const ownerKey = token && userId ? `${userId}:${token}` : null;
    const isLoaded = ownerKey !== null && loadedFor === ownerKey;
    const error = ownerKey && errorState?.ownerKey === ownerKey ? errorState.error : null;

    useEffect(() => {
        enabledRef.current = isLoaded && status.enabled;
    }, [isLoaded, status.enabled]);

    useEffect(() => {
        if (!token || !userId) {
            return;
        }

        let current = true;
        const key = `${userId}:${token}`;
        apiRequest<PublicCurveStatus>(token, '/api/public-curve/publish')
            .then(next => {
                if (!current) return;
                setStatus(next);
                setLoadedFor(key);
            })
            .catch(() => {
                if (!current) return;
                setErrorState({ ownerKey: key, error: 'unavailable' });
                setLoadedFor(key);
            });
        return () => {
            current = false;
        };
    }, [token, userId]);

    const enable = useCallback(async () => {
        if (!token || !isLoaded || !curves.length || status.occupied) return false;
        setSaving(true);
        if (ownerKey) setErrorState({ ownerKey, error: null });
        try {
            await apiRequest(token, '/api/public-curve/publish', { method: 'PUT', body: { curves } });
            lastPublishedRef.current = JSON.stringify(curves);
            enabledRef.current = true;
            setStatus({ enabled: true, occupied: false, needsConsent: false });
            return true;
        } catch (requestError) {
            if (ownerKey) {
                setErrorState({
                    ownerKey,
                    error:
                        requestError instanceof Error && 'status' in requestError && requestError.status === 409
                            ? 'unavailable'
                            : 'failed',
                });
            }
            return false;
        } finally {
            setSaving(false);
        }
    }, [token, ownerKey, isLoaded, curves, status.occupied]);

    const disable = useCallback(async () => {
        if (!token || !isLoaded || !status.enabled) return false;
        setSaving(true);
        if (ownerKey) setErrorState({ ownerKey, error: null });
        enabledRef.current = false;
        writeVersionRef.current++;
        try {
            await writeQueueRef.current.catch(() => undefined);
            await apiRequest(token, '/api/public-curve/publish', { method: 'DELETE' });
            lastPublishedRef.current = null;
            setStatus({ enabled: false, occupied: false, needsConsent: false });
            return true;
        } catch {
            enabledRef.current = true;
            if (ownerKey) setErrorState({ ownerKey, error: 'failed' });
            return false;
        } finally {
            setSaving(false);
        }
    }, [token, ownerKey, isLoaded, status.enabled]);

    useEffect(() => {
        if (!token || !isLoaded || !ready || !status.enabled || status.needsConsent) return;
        const serialized = JSON.stringify(curves);
        if (serialized === lastPublishedRef.current) return;

        const version = ++writeVersionRef.current;
        const timer = window.setTimeout(() => {
            const write = writeQueueRef.current
                .catch(() => undefined)
                .then(async () => {
                    if (version !== writeVersionRef.current || !enabledRef.current) return;
                    await apiRequest(token, '/api/public-curve/publish', { method: 'PUT', body: { curves } });
                    if (version === writeVersionRef.current) {
                        lastPublishedRef.current = serialized;
                        if (ownerKey) setErrorState({ ownerKey, error: null });
                    }
                });
            writeQueueRef.current = write;
            void write.catch(() => {
                if (version === writeVersionRef.current && ownerKey) {
                    setErrorState({ ownerKey, error: 'failed' });
                }
            });
        }, 800);
        return () => window.clearTimeout(timer);
    }, [token, ownerKey, isLoaded, ready, status.enabled, status.needsConsent, curves]);

    return {
        enabled: isLoaded && status.enabled,
        occupied: isLoaded && status.occupied,
        needsConsent: isLoaded && status.needsConsent,
        loading: Boolean(token && !isLoaded && !error),
        saving,
        hasCurve: curves.some(curve => curve.points.length > 1),
        error,
        enable,
        disable,
    };
};

export type PublicCurveController = ReturnType<typeof usePublicCurve>;
