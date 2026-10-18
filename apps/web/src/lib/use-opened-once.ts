"use client";

import { useState } from "react";

/**
 * True from the first time `open` is true onwards. Lets a lazily loaded
 * modal skip downloading/mounting until it's needed, while keeping it
 * mounted afterwards so its close animation and state survive.
 */
export function useOpenedOnce(open: boolean) {
  const [ever, setEver] = useState(open);
  // Derived-state update during render (React-sanctioned pattern).
  if (open && !ever) setEver(true);
  return ever || open;
}
