/** Lightweight bus so composers / quick actions can open the shared Create flow. */

export type CreateKind = "chooser" | "post" | "story" | "reel";

type Opener = (kind?: CreateKind) => void;

let opener: Opener | null = null;

export function registerCreateOpener(fn: Opener) {
  opener = fn;
  return () => {
    if (opener === fn) opener = null;
  };
}

export function openCreate(kind: CreateKind = "chooser") {
  opener?.(kind);
}
