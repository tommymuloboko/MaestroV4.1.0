import { AccessGate } from '@/features/access/AccessGate';
import { NozzleProvider } from '@/features/security/NozzleProvider';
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
            <NozzleProvider><Outlet /></NozzleProvider>
          </DataSourceProvider>
        </ConnectivityProvider>
      </WebSocketProvider>
    </StationConfigProvider></AccessGate>
  );
}
