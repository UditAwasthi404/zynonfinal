import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient } from "@tanstack/react-query";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { gcTimes, staleTimes } from "@zynon/shared";

/**
 * Tradeoff: AsyncStorage (already in Expo Go) vs MMKV (faster sync I/O,
 * needs a dev/production build). We use AsyncStorage for now; swap the
 * persister storage to MMKV when adopting a custom native build.
 */
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: staleTimes.feed,
        gcTime: gcTimes.default,
        retry: 1,
      },
    },
  });
}

export const asyncPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: "zynon.tq.v1",
  throttleTime: 1000,
});
