import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { DirectionProvider, MantineProvider } from '@mantine/core'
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
import { ErrorBoundary } from './components/common/ErrorBoundary'
import './lib/i18n'
import './lib/validationLanguage'
import './theme/languages.css'

// Prevent default drag/drop behavior (prevents "dragEvent is not defined" error in Electron)
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => e.preventDefault());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <DirectionProvider><MantineProvider theme={mantineTheme}>
        <ModalsProvider>
        <Notifications position="bottom-right" limit={2} containerWidth={448} notificationMaxHeight={580} />
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
        </ModalsProvider>
      </MantineProvider></DirectionProvider>
    </ErrorBoundary>
  </StrictMode>,
)
