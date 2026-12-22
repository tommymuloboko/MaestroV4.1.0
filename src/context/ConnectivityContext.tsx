import { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import type { ConnectionStatus } from '@/types/common';
import { pollingIntervals } from '@/config/ui';
import { env } from '@/config/env';
import { useWebSocket } from './WebSocketContext';
import type { WsConnectionStatus } from '@/lib/ws/types';

interface ConnectivityContextValue {
  apiStatus: ConnectionStatus;
  wsStatus: WsConnectionStatus;
  checkConnectivity: () => Promise<void>;
}

const ConnectivityContext = createContext<ConnectivityContextValue | null>(null);

export function ConnectivityProvider({ children }: { children: ReactNode }) {
  const [apiStatus, setApiStatus] = useState<ConnectionStatus>('connecting');
  const { wsStatus: rawWsStatus } = useWebSocket();
  // Hold the last settled live-data status while an automatic reconnect is in
  // progress, so the header does not flicker; a failed reconnect still shows.
  const [settledWs, setSettledWs] = useState<WsConnectionStatus>(rawWsStatus);
  if (rawWsStatus !== 'connecting' && rawWsStatus !== settledWs) setSettledWs(rawWsStatus);
  const wsStatus = rawWsStatus === 'connecting' && settledWs === 'connected' ? 'connected' : rawWsStatus;

  const failures = useRef(0);

  // Checks run quietly in the background: the last known status stays on
  // screen while a check is in flight, and a single failed check does not
  // flip a healthy connection (two in a row are needed).
  const checkApiConnection = useCallback(async () => {
    let next: ConnectionStatus;
    try {
      const response = await fetch(`${env.apiUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });
      next = response.ok ? 'connected' : 'error';
    } catch {
      next = 'disconnected';
    }
    failures.current = next === 'connected' ? 0 : failures.current + 1;
    setApiStatus((prev) => (prev === 'connected' && next !== 'connected' && failures.current < 2 ? prev : next));
  }, []);

  const checkConnectivity = useCallback(async () => {
    await checkApiConnection();
  }, [checkApiConnection]);

  useEffect(() => {
    const runCheck = () => {
      void checkConnectivity();
    };

    const initial = setTimeout(runCheck, 0);
    const interval = setInterval(runCheck, pollingIntervals.connectivity);

    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [checkConnectivity]);

  return (
    <ConnectivityContext.Provider value={{ apiStatus, wsStatus, checkConnectivity }}>
      {children}
    </ConnectivityContext.Provider>
  );
}

export function useConnectivityContext() {
  const context = useContext(ConnectivityContext);
  if (!context) {
    throw new Error('useConnectivityContext must be used within ConnectivityProvider');
  }
  return context;
}
