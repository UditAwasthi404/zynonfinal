import { useState, type ReactNode } from "react";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { gcTimes } from "@zynon/shared";
import { asyncPersister, makeQueryClient } from "@/lib/query-client";

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => makeQueryClient());

  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister: asyncPersister,
        maxAge: gcTimes.static,
        buster: "v1",
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
