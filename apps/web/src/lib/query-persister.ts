"use client";

import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { del, get, set } from "idb-keyval";

/**
 * IndexedDB via idb-keyval (larger than localStorage, non-blocking).
 * Tradeoff vs our prior localStorage cache: async restore → one frame of
 * empty UI unless we gate on PersistQueryClientProvider `onSuccess`.
 */
export const idbPersister = createAsyncStoragePersister({
  storage: {
    getItem: async (key) => (await get<string>(key)) ?? null,
    setItem: async (key, value) => {
      await set(key, value);
    },
    removeItem: async (key) => {
      await del(key);
    },
  },
  key: "zynon.tq.v1",
  throttleTime: 1000,
});
