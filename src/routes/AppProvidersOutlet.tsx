import { AccessGate } from '@/features/access/AccessGate';
import { Outlet } from 'react-router-dom';
import { StationConfigProvider } from '@/context/StationConfigContext';
import { ConnectivityProvider } from '@/context/ConnectivityContext';
import { DataSourceProvider } from '@/context/DataSourceContext';
import { WebSocketProvider } from '@/context/WebSocketContext';

export function AppProvidersOutlet() {
  return (
    <AccessGate><StationConfigProvider>
      <WebSocketProvider>
        <ConnectivityProvider>
          <DataSourceProvider>
            <Outlet />
          </DataSourceProvider>
        </ConnectivityProvider>
      </WebSocketProvider>
    </StationConfigProvider></AccessGate>
  );
}
