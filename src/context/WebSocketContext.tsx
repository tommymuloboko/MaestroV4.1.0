/**
 * WebSocket Context — manages WS lifecycle tied to auth state,
 * and injects real-time data into the React Query cache.
 */

import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
    useCallback,
    type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from './AuthContext';
import { WebSocketClient } from '@/lib/ws/websocketClient';
import type { WsConnectionStatus } from '@/lib/ws/types';
import type { Pump } from '@/types/pumps';
import type { Tank, TankAlert } from '@/types/tanks';
import { queryKeys } from '@/lib/query/keys';
import { env } from '@/config/env';
import { normalizePtsTank } from '@/lib/api/realApiService';
import { normalizePump, normalizePumpsResponse, normalizePumpStatus } from '@/features/pumps/api/pumps.normalizers';

// ─── Context value ───────────────────────────────────────────

interface WebSocketContextValue {
    /** Current WS connection status */
    wsStatus: WsConnectionStatus;
    /** Force reconnect (e.g. after network recovery) */
    reconnect: () => void;
    /** The underlying client — use for advanced subscriptions */
    client: WebSocketClient | null;
}

const WebSocketContext = createContext<WebSocketContextValue | null>(null);

// ─── Provider ────────────────────────────────────────────────

export function WebSocketProvider({ children }: { children: ReactNode }) {
    const { isAuthenticated } = useAuthContext();
    const queryClient = useQueryClient();
    const clientRef = useRef<WebSocketClient | null>(null);
    // Track the URL the current client was created with so we can detect changes
    const clientUrlRef = useRef<string>('');
    const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('disconnected');

    // Create or get the singleton client — re-creates if the server URL changed
    // (e.g. after the user sets the server address and logs in for the first time)
    const getClient = useCallback(() => {
        const currentUrl = env.wsUrl;

        // No URL yet (fresh install, server not configured) — don't create a client
        if (!currentUrl) {
            return null;
        }

        // URL changed since last client creation (e.g. user updated server address) —
        // destroy the stale client so a new one is created with the correct URL
        if (clientRef.current && clientUrlRef.current !== currentUrl) {
            clientRef.current.disconnect();
            clientRef.current = null;
        }

        if (!clientRef.current) {
            clientUrlRef.current = currentUrl;
            const client = new WebSocketClient(currentUrl);

            client.onStatusChange = (status) => {
                setWsStatus(status);
            };

            // ─── Pump events → React Query cache ─────────────────

            client.on('pump:status', (pumps) => {
                queryClient.setQueryData(queryKeys.pumps.status(), normalizePumpsResponse(pumps));
            });

            client.on<Pump>('pump:update', (pump) => {
                if (!pump || !pump.id) return;
                queryClient.setQueryData<Pump[]>(queryKeys.pumps.status(), (prev) => {
                    if (!prev) return prev;
                    return prev.map((p) => (p.id === pump.id ? { ...p, ...pump } : p));
                });
            });

            client.on('connected', () => {
                void queryClient.invalidateQueries({ queryKey: queryKeys.pumps.all });
            });

            // PTS broadcasts can carry a full packet or only a status string.
            client.on('pumpStatus', (data) => {
                if (data && typeof data === 'object') {
                    const envelope = data as Record<string, unknown>;
                    const d = envelope.data && typeof envelope.data === 'object'
                        ? envelope.data as Record<string, unknown>
                        : envelope;
                    if ((d.status && typeof d.status === 'object') || d.Data) {
                        const updated = normalizePump(d.Data ? d : d.status);
                        queryClient.setQueryData<Pump[]>(queryKeys.pumps.status(), (prev) => {
                            const pumps = prev ?? [];
                            return pumps.some((pump) => pump.number === updated.number)
                                ? pumps.map((pump) => pump.number === updated.number ? updated : pump)
                                : [...pumps, updated];
                        });
                        return;
                    }
                    const status = normalizePumpStatus(d.status);
                    if (!status) {
                        console.warn('[WS] Unrecognized pump status; refreshing controller data');
                        void queryClient.invalidateQueries({ queryKey: queryKeys.pumps.status() });
                        return;
                    }
                    queryClient.setQueryData<Pump[]>(queryKeys.pumps.status(), (prev) => {
                        if (!prev) return prev;
                        const pumpNum = Number(d.pump ?? d.pumpNumber);
                        if (!pumpNum) return prev;
                        return prev.map((p) =>
                            p.number === pumpNum
                                ? { ...p, status, lastUpdated: new Date().toISOString() }
                                : p
                        );
                    });
                }
            });

            // ─── Tank events → React Query cache ─────────────────

            client.on<Tank[]>('tank:status', (tanks) => {
                if (Array.isArray(tanks) && tanks.length > 0) {
                    queryClient.setQueryData(queryKeys.tanks.list(), tanks);
                }
            });

            client.on<Tank>('tank:update', (tank) => {
                if (!tank || !tank.id) return;
                queryClient.setQueryData<Tank[]>(queryKeys.tanks.list(), (prev) => {
                    if (!prev) return prev;
                    return prev.map((t) => (t.id === tank.id ? { ...t, ...tank } : t));
                });
            });

            // Backend sends camelCase "tankStatus" — the payload carries the full
            // PTS2 ProbeMeasurements (ProductVolume, Temperature, etc.) for one tank
            // (or an array of them on initial snapshot). Normalize through the same
            // mapper used by GET /pts/tanks so readings populate in realtime.
            client.on('tankStatus', (data) => {
                if (!data) return;

                const entries = Array.isArray(data) ? data : [data];
                const normalized = entries
                    .map((e) => normalizePtsTank(e))
                    .filter((t): t is Tank => t !== null);
                if (normalized.length === 0) return;

                queryClient.setQueryData<Tank[]>(queryKeys.tanks.list(), (prev) => {
                    // No prior cache — seed it with whatever WS delivered
                    if (!prev) return normalized;

                    const byNumber = new Map(normalized.map((t) => [t.number, t]));
                    const merged = prev.map((t) => {
                        const next = byNumber.get(t.number);
                        if (!next) return t;
                        byNumber.delete(t.number);
                        return { ...t, ...next };
                    });
                    // Append any tanks not already in cache
                    return [...merged, ...byNumber.values()];
                });
            });

            // ─── Tank alerts → React Query cache ─────────────────

            client.on<TankAlert>('tank:alert', (alert) => {
                if (!alert) return;
                queryClient.setQueryData<TankAlert[]>(queryKeys.tanks.alerts(), (prev) => {
                    const existing = prev ?? [];
                    // Replace if same ID, otherwise prepend
                    const idx = existing.findIndex((a) => a.id === alert.id);
                    if (idx >= 0) {
                        const updated = [...existing];
                        updated[idx] = alert;
                        return updated;
                    }
                    return [alert, ...existing];
                });
            });

            // ─── Shift & transaction events → invalidate queries ─

            client.on('shift:update', () => {
                void queryClient.invalidateQueries({ queryKey: queryKeys.shifts.all });
                void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
            });

            client.on('transaction:new', () => {
                void queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
                void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
            });

            // ─── Debug logging in dev mode ───────────────────────

            if (env.isDev) {
                client.onAny((_payload, msg) => {
                    if (msg.type !== 'pong' && msg.payload !== undefined) {
                        console.log(`[WS Event] ${msg.type}`, msg.payload);
                    }
                });
            }

            clientRef.current = client;
        }

        return clientRef.current;
    }, [queryClient]);

    // Connect when authenticated, disconnect when not
    useEffect(() => {
        const client = getClient();

        // No server URL configured yet — nothing to connect to
        if (!client) return;

        if (isAuthenticated) {
            try {
                client.connect();
            } catch (err) {
                console.error('[WS] connect() threw unexpectedly:', err);
                setWsStatus('error');
            }
        } else {
            try {
                client.disconnect();
            } catch (err) {
                console.warn('[WS] disconnect() threw:', err);
            }
        }

        return () => {
            client.disconnect();
        };
    }, [isAuthenticated, getClient]);

    const reconnect = useCallback(() => {
        const client = clientRef.current;
        if (client && isAuthenticated) {
            try {
                client.disconnect();
                setTimeout(() => {
                    try { client.connect(); } catch (err) {
                        console.error('[WS] reconnect connect() threw:', err);
                    }
                }, 100);
            } catch (err) {
                console.warn('[WS] reconnect disconnect() threw:', err);
            }
        }
    }, [isAuthenticated]);

    return (
        <WebSocketContext.Provider
            value={{
                wsStatus,
                reconnect,
                client: clientRef.current,
            }}
        >
            {children}
        </WebSocketContext.Provider>
    );
}

// ─── Hook ────────────────────────────────────────────────────

export function useWebSocket() {
    const context = useContext(WebSocketContext);
    if (!context) {
        throw new Error('useWebSocket must be used within WebSocketProvider');
    }
    return context;
}
