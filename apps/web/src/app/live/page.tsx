import { notFound } from "next/navigation";
import { featureFlags } from "@/lib/feature-flags";
import LiveClient from "./live-client";

/** Live is not shippable yet (no TURN / viewer); the route 404s until the flag flips. */
export default function LivePage() {
  if (!featureFlags.live) notFound();
  return <LiveClient />;
}
