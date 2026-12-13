import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Shell } from '@/components/shell';
import { MarketPulse } from '@/screens/MarketPulse';
import { Screener } from '@/screens/Screener';
import { Autopsy } from '@/screens/Autopsy';
import { Survival } from '@/screens/Survival';
import { Research } from '@/screens/Research';
import { Feed } from '@/screens/Feed';
import { Saved } from '@/screens/Saved';
import { Wallet } from '@/screens/Wallet';
import './styles/globals.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30000, refetchOnWindowFocus: false } } });

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { index: true, element: <Navigate to="/pulse" replace /> },
      { path: 'pulse', element: <MarketPulse /> },
      { path: 'screener', element: <Screener /> },
      { path: 'autopsy/:mint?', element: <Autopsy /> },
      { path: 'survival', element: <Survival /> },
      { path: 'feed', element: <Feed /> },
      { path: 'research/:id?', element: <Research /> },
      { path: 'saved', element: <Saved /> },
      { path: 'wallet', element: <Wallet /> },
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
