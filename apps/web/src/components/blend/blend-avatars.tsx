import { Avatar } from "@/components/profile/avatar";
import type { BlendUser } from "@/lib/api";

/** Two overlapping avatars for a Blend. */
export function BlendAvatars({
  a,
  b,
  size = "md",
}: {
  a: Pick<BlendUser, "username" | "avatarUrl">;
  b: Pick<BlendUser, "username" | "avatarUrl">;
  size?: "sm" | "md";
}) {
  return (
    <span className="relative inline-flex shrink-0 items-center">
      <Avatar src={a.avatarUrl} name={a.username} size={size} className="ring-2 ring-[var(--z-surface)]" />
      <Avatar
        src={b.avatarUrl}
        name={b.username}
        size={size}
        className={`${size === "sm" ? "-ml-3" : "-ml-4"} ring-2 ring-[var(--z-surface)]`}
      />
    </span>
  );
}
