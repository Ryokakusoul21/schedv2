import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './lib/auth'
import { ViewProvider } from './lib/view'
import App from './App'
import './styles/index.css'
import './styles/dept-head.css'
import './styles/shared-dashboard.css'
import './styles/book.css'
import './styles/buildings.css'
import './styles/analytics.css'
import './styles/notifications.css'
import './styles/academic.css'
import './styles/theme.css'
import './styles/palettes.css'
import './styles/print.css'
import './styles/account.css'

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <ViewProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ViewProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
