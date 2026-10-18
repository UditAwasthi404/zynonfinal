import { notFound } from "next/navigation";
import { featureFlags } from "@/lib/feature-flags";
import RoadmapClient from "./roadmap-client";

/** Internal product roadmap — not shipped to end users unless the flag is on. */
export default function RoadmapPage() {
  if (!featureFlags.roadmap) notFound();
  return <RoadmapClient />;
}
