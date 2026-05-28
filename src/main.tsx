import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { MantineProvider } from '@mantine/core'
import { ModalsProvider } from '@mantine/modals'
import { Notifications } from '@mantine/notifications'
import { QueryClientProvider } from '@tanstack/react-query'
import '@mantine/core/styles.css'
import '@mantine/dates/styles.css'
import '@mantine/notifications/styles.css'
import './index.css'
import './theme/styles.css'
import { router } from './routes'
import { mantineTheme } from './theme/mantineTheme'
import { queryClient } from './lib/query/queryClient'
import { AuthProvider } from './context/AuthContext'
import { StationConfigProvider } from './context/StationConfigContext'
import { ConnectivityProvider } from './context/ConnectivityContext'
import { WebSocketProvider } from './context/WebSocketContext'
import { DataSourceProvider } from './context/DataSourceContext'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import './lib/i18n'

// Prevent default drag/drop behavior (prevents "dragEvent is not defined" error in Electron)
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => e.preventDefault());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <MantineProvider theme={mantineTheme}>
        <ModalsProvider>
        <Notifications position="top-right" />
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <StationConfigProvider>
              <WebSocketProvider>
                <ConnectivityProvider>
                  <DataSourceProvider>
                    <RouterProvider router={router} />
                  </DataSourceProvider>
                </ConnectivityProvider>
              </WebSocketProvider>
            </StationConfigProvider>
          </AuthProvider>
        </QueryClientProvider>
        </ModalsProvider>
      </MantineProvider>
    </ErrorBoundary>
  </StrictMode>,
)

