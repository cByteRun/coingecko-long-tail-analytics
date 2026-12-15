import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Shell } from '@/components/shell';
import { LoadingPanel } from '@/components/loading';
import './styles/globals.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30000, refetchOnWindowFocus: false } } });

const marketPulse = () => import('@/screens/MarketPulse');
// Market Pulse is the landing screen: fetch its module alongside the shell instead of after the first render.
if (location.pathname === '/' || location.pathname === '/pulse') void marketPulse().catch(() => undefined);

const router = createBrowserRouter([
  {
    element: <Shell />,
    hydrateFallbackElement: <LoadingPanel title="Loading Token Pulse…" />,
    children: [
      { index: true, element: <Navigate to="/pulse" replace /> },
      { path: 'pulse', lazy: async () => ({ Component: (await marketPulse()).MarketPulse }) },
      { path: 'screener', lazy: async () => ({ Component: (await import('@/screens/Screener')).Screener }) },
      { path: 'autopsy/:mint?', lazy: async () => ({ Component: (await import('@/screens/Autopsy')).Autopsy }) },
      { path: 'survival', lazy: async () => ({ Component: (await import('@/screens/Survival')).Survival }) },
      { path: 'feed', lazy: async () => ({ Component: (await import('@/screens/Feed')).Feed }) },
      { path: 'research/:id?', lazy: async () => ({ Component: (await import('@/screens/Research')).Research }) },
      { path: 'proof', lazy: async () => ({ Component: (await import('@/screens/Proof')).Proof }) },
      { path: 'guide', lazy: async () => ({ Component: (await import('@/screens/Guide')).Guide }) },
      { path: 'saved', lazy: async () => ({ Component: (await import('@/screens/Saved')).Saved }) },
      { path: 'watchlist', lazy: async () => ({ Component: (await import('@/screens/Watchlist')).Watchlist }) },
      { path: 'wallet', lazy: async () => ({ Component: (await import('@/screens/Wallet')).Wallet }) },
      { path: '*', element: <Navigate to="/pulse" replace /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider><RouterProvider router={router} /></TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);
