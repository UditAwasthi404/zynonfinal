import { z } from "zod";

/** Header name clients send; Nest should read + dedupe. */
export const IDEMPOTENCY_HEADER = "x-idempotency-key";

export const idempotencyKeySchema = z
  .string()
  .min(8)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);

/** Prefer crypto.randomUUID when available. */
export function createIdempotencyKey(prefix = "c"): string {
  const c =
    typeof globalThis !== "undefined"
      ? (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
      : undefined;
  const uuid =
    c?.randomUUID != null
      ? c.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${uuid}`.slice(0, 64);
}
