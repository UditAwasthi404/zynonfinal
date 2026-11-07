"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ApiError, api } from "@/lib/api";
import type { PublicProfile } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import {
  MusicSearchPicker,
  musicSourceUrl,
  type MusicTrack,
} from "@/components/create/music-search-picker";
import { MentionTextarea } from "@/components/compose/mention-textarea";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { AvatarUploader } from "./avatar-uploader";
import { Modal } from "./modal";

export function EditProfileModal({
  open,
  profile,
  onClose,
  onSaved,
}: {
  open: boolean;
  profile: PublicProfile;
  onClose: () => void;
  onSaved: (username: string) => void;
}) {
  const { refreshUser } = useAuth();
  const [username, setUsername] = useState(profile.username);
  const [fullName, setFullName] = useState(profile.fullName ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl ?? null);
  const [musicTrack, setMusicTrack] = useState<MusicTrack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUsername(profile.username);
    setFullName(profile.fullName ?? "");
    setBio(profile.bio ?? "");
    setAvatarUrl(profile.avatarUrl ?? null);
    setError(null);
    if (profile.profileMusicVideoId && profile.profileMusicTitle) {
      setMusicTrack({
        id: profile.profileMusicVideoId,
        videoId: profile.profileMusicVideoId,
        title: profile.profileMusicTitle,
        artist: profile.profileMusicArtist ?? "",
        thumbnailUrl: null,
        url: musicSourceUrl(profile.profileMusicVideoId) ?? "",
        previewUrl: profile.profileMusicUrl,
      });
    } else {
      setMusicTrack(null);
    }
  }, [open, profile]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const updated = await api.updateProfile({
        username: username.trim(),
        fullName: fullName.trim(),
        bio: bio.trim(),
        profileMusicTitle: musicTrack?.title ?? null,
        profileMusicArtist: musicTrack?.artist ?? null,
        profileMusicVideoId: musicTrack?.videoId ?? null,
        profileMusicUrl: musicTrack?.previewUrl ?? null,
      });
      await refreshUser();
      onSaved(updated.username);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save profile");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal open={open} title="Edit profile" onClose={onClose} size="lg">
      <form onSubmit={onSubmit} className="space-y-0">
        <div className="relative overflow-hidden border-b border-[var(--z-border)] bg-[radial-gradient(120%_80%_at_10%_0%,rgba(91,91,214,0.16),transparent_55%),linear-gradient(180deg,var(--z-surface-soft),var(--z-surface))] px-5 pb-6 pt-5">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="flex flex-col items-center gap-3"
          >
            <AvatarUploader
              name={fullName || username}
              avatarUrl={avatarUrl}
              size="lg"
              compact
              onChanged={(next) => {
                setAvatarUrl(next);
                onSaved(username);
              }}
            />
            <p className="text-center text-[13px] text-[var(--z-muted)]">
              Tap photo to update · bio supports @mentions
            </p>
          </motion.div>
        </div>

        <div className="space-y-5 px-5 py-5">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.04 }}
            className="grid gap-4 sm:grid-cols-2"
          >
            <Field label="Username">
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                minLength={3}
                maxLength={30}
                pattern="[a-zA-Z0-9._]+"
              />
            </Field>
            <Field label="Name">
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={80}
              />
            </Field>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
          >
            <Field label="Bio">
              <MentionTextarea
                value={bio}
                onChange={setBio}
                maxLength={150}
                placeholder="Tell people who you are — mention friends with @"
              />
            </Field>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="space-y-3 rounded-2xl border border-[var(--z-border)] bg-[var(--z-bg)] p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] font-semibold text-[var(--z-muted)]">
                Profile music
              </p>
              {musicTrack ? (
                <button
                  type="button"
                  className="text-[12px] font-semibold text-[var(--z-danger)]"
                  onClick={() => setMusicTrack(null)}
                >
                  Clear
                </button>
              ) : null}
            </div>
            <MusicSearchPicker value={musicTrack} onChange={setMusicTrack} />
          </motion.div>

          <AnimatePresence>
            {error ? (
              <motion.p
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="text-sm text-[var(--z-danger)]"
              >
                {error}
              </motion.p>
            ) : null}
          </AnimatePresence>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
