'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Check } from 'lucide-react';
import { sessionKey } from '@/features/auth/session';
import { ApiError } from '@/lib/api';

const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 20_000,
            retry: (count, error) =>
              count < 1 &&
              (!(error instanceof ApiError) || error.status >= 500),
          },
        },
      }),
  );
  const [toast, setToast] = useState('');
  useEffect(() => {
    function expired() {
      client.removeQueries({ queryKey: ['data'] });
      client.setQueryData(sessionKey, null);
    }
    window.addEventListener('qms-session-ended', expired);
    return () => window.removeEventListener('qms-session-ended', expired);
  }, [client]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <QueryClientProvider client={client}>
      <ToastContext.Provider value={setToast}>
        {children}
        <div className="toast-area" aria-live="polite">
          {toast && (
            <div className="toast">
              <Check />
              {toast}
            </div>
          )}
        </div>
      </ToastContext.Provider>
    </QueryClientProvider>
  );
}
