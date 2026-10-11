"use client";

import type { AudienceOption } from "@/lib/types";

const LABELS: Record<AudienceOption, string> = {
  EVERYONE: "Everyone",
  FOLLOWERS: "Followers",
  FOLLOWING: "People you follow",
  OFF: "Off",
};

export function AudienceSelect({
  value,
  onChange,
  options = ["EVERYONE", "FOLLOWING", "OFF"],
  disabled,
}: {
  value: AudienceOption;
  onChange: (v: AudienceOption) => void;
  options?: AudienceOption[];
  disabled?: boolean;
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as AudienceOption)}
      className="h-9 rounded-lg border border-[var(--ig-border)] bg-[#fafafa] px-2 text-sm outline-none focus:border-[var(--ig-blue)]"
    >
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {LABELS[opt]}
        </option>
      ))}
    </select>
  );
}
