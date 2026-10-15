"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { ProfileListUser } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Avatar } from "./avatar";
import { Modal } from "./modal";

export function FollowListModal({
  open,
  username,
  mode,
  onClose,
}: {
  open: boolean;
  username: string;
  mode: "followers" | "following";
  onClose: () => void;
}) {
  const [users, setUsers] = useState<ProfileListUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const data =
          mode === "followers"
            ? await api.listFollowers(username)
            : await api.listFollowing(username);
        if (!cancelled) setUsers(data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : "Failed to load");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, username, mode]);

  async function toggleFollow(u: ProfileListUser) {
    if (u.isOwnProfile) return;
    setBusyId(u.id);
    try {
      if (u.isFollowing) {
        await api.unfollow(u.username);
        setUsers((prev) =>
          prev.map((row) =>
            row.id === u.id ? { ...row, isFollowing: false } : row,
          ),
        );
      } else {
        await api.follow(u.username);
        setUsers((prev) =>
          prev.map((row) =>
            row.id === u.id ? { ...row, isFollowing: true } : row,
          ),
        );
      }
    } catch {
      // keep previous state
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Modal
      open={open}
      title={mode === "followers" ? "Followers" : "Following"}
      onClose={onClose}
    >
      <div className="min-h-40 px-2 py-2">
        {loading ? (
          <p className="px-3 py-8 text-center text-sm text-[var(--z-muted)]">
            Loading…
          </p>
        ) : null}
        {error ? (
          <p className="px-3 py-8 text-center text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}
        {!loading && !error && users.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-[var(--z-muted)]">
            No users yet
          </p>
        ) : null}
        <ul className="divide-y divide-[var(--z-border)]">
          {users.map((u) => (
            <li
              key={u.id}
              className="flex items-center gap-3 px-3 py-3"
            >
              <Link
                href={`/${u.username}`}
                onClick={onClose}
                className="flex min-w-0 flex-1 items-center gap-3"
              >
                <Avatar src={u.avatarUrl} name={u.username} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{u.username}</p>
                  {u.fullName ? (
                    <p className="truncate text-sm text-[var(--z-muted)]">
                      {u.fullName}
                    </p>
                  ) : null}
                </div>
              </Link>
              {!u.isOwnProfile ? (
                <Button
                  variant={u.isFollowing ? "secondary" : "primary"}
                  className="h-8 shrink-0 px-3 text-xs"
                  disabled={busyId === u.id}
                  onClick={() => void toggleFollow(u)}
                >
                  {u.isFollowing ? "Following" : "Follow"}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
