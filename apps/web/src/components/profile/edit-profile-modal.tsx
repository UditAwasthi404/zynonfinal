"use client";

import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PublicProfile } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import {
  MusicSearchPicker,
  type MusicTrack,
} from "@/components/create/music-search-picker";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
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
        artist: profile.profileMusicArtist ?? "Spotify",
        thumbnailUrl: null,
        url: `https://open.spotify.com/track/${profile.profileMusicVideoId}`,
        // profileMusicUrl stores the Spotify preview MP3 when available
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
    <Modal open={open} title="Edit profile" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-5 px-5 py-5">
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
        <Field label="Bio">
          <Textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={150}
          />
        </Field>

        <div className="space-y-3 rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] p-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--z-muted)]">
            Profile music
          </p>
          <MusicSearchPicker value={musicTrack} onChange={setMusicTrack} />
        </div>

        {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
