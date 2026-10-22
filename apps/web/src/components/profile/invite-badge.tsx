"use client";

/** "Connector" badge for people whose invite link brought friends in. */
export function InviteBadge({ count }: { count?: number }) {
  if (!count || count < 1) return null;
  const tier = count >= 25 ? "Super connector" : count >= 5 ? "Connector+" : "Connector";
  return (
    <span
      className="z-press mt-2 inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,#f5b301_18%,transparent)] px-3 py-1 text-[12px] font-semibold text-[color-mix(in_srgb,#a26b00_85%,var(--z-text))]"
      title={`${count} ${count === 1 ? "friend" : "friends"} joined Zynon with their invite`}
    >
      <span aria-hidden>🏅</span>
      {tier} · {count} joined
    </span>
  );
}
