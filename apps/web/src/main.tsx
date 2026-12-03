import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { FlashProvider } from './app/flash';
import { OverlayProvider } from './app/overlays';
import { router } from './app/router';
import { LocaleProvider } from './i18n';
import { HttpError } from './lib/api';
import './styles/app.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      // Do not hammer the API on 4xx
      retry: (n, e) => !(e instanceof HttpError && e.status < 500) && n < 2,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <FlashProvider>
          <OverlayProvider>
            <RouterProvider router={router} />
          </OverlayProvider>
        </FlashProvider>
      </LocaleProvider>
    </QueryClientProvider>
  </StrictMode>,
);
