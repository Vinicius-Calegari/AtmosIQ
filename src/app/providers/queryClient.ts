import { QueryClient } from '@tanstack/react-query';
import { CACHE_CONFIG } from '@core/constants/api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: CACHE_CONFIG.STALE_TIME,
      gcTime: CACHE_CONFIG.CACHE_TIME,
      retry: CACHE_CONFIG.RETRY_ATTEMPTS,
      refetchOnWindowFocus: false,
      // The default mode pauses requests while offline, which looks like endless loading.
      // Letting them fail shows the error and the retry button instead.
      networkMode: 'always',
    },
    // The day guide runs on local rules, so it also works offline.
    mutations: { networkMode: 'always' },
  },
});
