"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Explore lives inside Search now — keep /explore as a friendly redirect. */
export default function ExplorePage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/search");
  }, [router]);
  return null;
}
