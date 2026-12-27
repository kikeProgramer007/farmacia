import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { TiempoRealProvider } from '@/shared/tiempo-real/TiempoRealProvider';
import { queryClient } from './queryClient';
import { router } from './router';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TiempoRealProvider>
          <RouterProvider router={router} />
        </TiempoRealProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
