"use client";

import { useEffect, useState, type ReactNode } from "react";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { gcTimes } from "@zynon/shared";
import { getBrowserQueryClient } from "@/lib/query-client";
import { idbPersister } from "@/lib/query-persister";
import { perfMark } from "@/lib/perf";
import {
  backoffMs,
  bumpAttempt,
  listQueuedMutations,
  removeQueuedMutation,
} from "@/lib/offline-mutation-queue";
import { api } from "@/lib/api";

perfMark("app-start");

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => getBrowserQueryClient());

  useEffect(() => {
    let cancelled = false;

    async function flushQueue() {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const queue = await listQueuedMutations();
      for (const item of queue) {
        if (cancelled) return;
        if (item.attempts > 0) {
          await new Promise((r) => setTimeout(r, backoffMs(item.attempts)));
        }
        try {
          await api.replayQueuedRequest(item.request, item.idempotencyKey);
          await removeQueuedMutation(item.id);
        } catch {
          await bumpAttempt(item.id);
        }
      }
    }

    void flushQueue();
    const onOnline = () => void flushQueue();
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
    };
  }, []);

  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister: idbPersister,
        maxAge: gcTimes.static,
        buster: "v1",
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
