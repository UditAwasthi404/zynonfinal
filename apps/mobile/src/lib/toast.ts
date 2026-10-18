/**
 * Tiny global toast store (no dependency). Non-blocking replacement for
 * success/neutral `Alert.alert` calls; keep Alert for destructive confirms.
 */
export type ToastKind = "success" | "error" | "info";
export type ToastItem = { id: number; kind: ToastKind; message: string };

let current: ToastItem | null = null;
let seq = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<(t: ToastItem | null) => void>();

function emit() {
  for (const fn of listeners) fn(current);
}

function show(kind: ToastKind, message: string, ms = 2200) {
  current = { id: ++seq, kind, message };
  emit();
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    current = null;
    emit();
  }, ms);
}

export const toast = {
  success: (message: string) => show("success", message),
  error: (message: string) => show("error", message, 3200),
  info: (message: string) => show("info", message),
  dismiss() {
    if (timer) clearTimeout(timer);
    current = null;
    emit();
  },
};

export function subscribeToast(fn: (t: ToastItem | null) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
