"use client";

import { get, set, del } from "idb-keyval";
import { createIdempotencyKey } from "@zynon/shared";

const QUEUE_KEY = "zynon.mutation-queue.v1";

export type QueuedMutation = {
  id: string;
  idempotencyKey: string;
  createdAt: number;
  attempts: number;
  /** Stable label for debugging */
  label: string;
  /** Serialized request the API layer can replay */
  request: {
    path: string;
    method: string;
    body?: unknown;
  };
};

async function readQueue(): Promise<QueuedMutation[]> {
  return (await get<QueuedMutation[]>(QUEUE_KEY)) ?? [];
}

async function writeQueue(items: QueuedMutation[]) {
  await set(QUEUE_KEY, items);
}

export async function enqueueMutation(
  input: Omit<QueuedMutation, "id" | "createdAt" | "attempts" | "idempotencyKey"> & {
    idempotencyKey?: string;
  },
): Promise<QueuedMutation> {
  const item: QueuedMutation = {
    id: createIdempotencyKey("q"),
    idempotencyKey: input.idempotencyKey ?? createIdempotencyKey("m"),
    createdAt: Date.now(),
    attempts: 0,
    label: input.label,
    request: input.request,
  };
  const q = await readQueue();
  q.push(item);
  await writeQueue(q);
  return item;
}

export async function listQueuedMutations() {
  return readQueue();
}

export async function removeQueuedMutation(id: string) {
  const q = await readQueue();
  await writeQueue(q.filter((m) => m.id !== id));
}

export async function bumpAttempt(id: string) {
  const q = await readQueue();
  await writeQueue(
    q.map((m) => (m.id === id ? { ...m, attempts: m.attempts + 1 } : m)),
  );
}

export async function clearMutationQueue() {
  await del(QUEUE_KEY);
}

/** Exponential backoff: 1s, 2s, 4s… capped at 60s */
export function backoffMs(attempts: number) {
  return Math.min(60_000, 1000 * 2 ** Math.max(0, attempts));
}
