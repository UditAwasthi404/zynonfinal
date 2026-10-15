"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "./avatar";
import { Button } from "@/components/ui/button";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif";
const MAX_BYTES = 5 * 1024 * 1024;

export function AvatarUploader({
  name,
  avatarUrl,
  size = "lg",
  onChanged,
  compact = false,
}: {
  name: string;
  avatarUrl: string | null | undefined;
  size?: "md" | "lg" | "xl";
  onChanged?: (next: string | null) => void;
  compact?: boolean;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { refreshUser } = useAuth();
  const [preview, setPreview] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(avatarUrl ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);

  useEffect(() => {
    setCurrent(avatarUrl ?? null);
  }, [avatarUrl]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function onFile(file: File | null) {
    if (!file) return;
    setError(null);

    if (!ACCEPT.split(",").includes(file.type)) {
      setError("Use a JPEG, PNG, WebP, or GIF image");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Image must be 5MB or smaller");
      return;
    }

    const local = URL.createObjectURL(file);
    setPreview(local);
    setBusy("upload");
    try {
      const updated = await api.uploadAvatar(file);
      setCurrent(updated.avatarUrl);
      onChanged?.(updated.avatarUrl);
      await refreshUser();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not upload photo");
    } finally {
      setBusy(null);
      setPreview(null);
      URL.revokeObjectURL(local);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function onRemove() {
    setError(null);
    setBusy("remove");
    try {
      await api.removeAvatar();
      setCurrent(null);
      onChanged?.(null);
      await refreshUser();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove photo");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy !== null}
          className="group relative shrink-0 focus-visible:outline-none"
          aria-label="Change profile photo"
        >
          <Avatar
            src={preview || current}
            name={name}
            size={size}
            className="transition-opacity group-hover:opacity-90"
          />
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            {busy === "upload" ? "Uploading…" : "Change"}
          </span>
        </button>

        <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
          />
          <Button
            type="button"
            size="sm"
            disabled={busy !== null}
            onClick={() => inputRef.current?.click()}
          >
            {busy === "upload"
              ? "Uploading…"
              : current
                ? "Update photo"
                : "Upload photo"}
          </Button>
          {current ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy !== null}
              onClick={() => void onRemove()}
            >
              {busy === "remove" ? "Removing…" : "Remove"}
            </Button>
          ) : null}
        </div>
      </div>
      <p className="text-center text-xs text-[var(--z-muted)] sm:text-left">
        JPEG, PNG, WebP, or GIF · up to 5MB
      </p>
      {error ? (
        <p className="text-center text-sm text-[var(--z-danger)] sm:text-left">
          {error}
        </p>
      ) : null}
    </div>
  );
}
