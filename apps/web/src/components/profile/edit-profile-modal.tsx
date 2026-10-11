"use client";

import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PublicProfile } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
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
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUsername(profile.username);
    setFullName(profile.fullName ?? "");
    setBio(profile.bio ?? "");
    setAvatarUrl(profile.avatarUrl ?? "");
    setError(null);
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
        avatarUrl: avatarUrl.trim() || null,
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
      <form onSubmit={onSubmit} className="space-y-4 px-5 py-5">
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
        <Field
          label="Avatar URL"
          hint="Paste an image URL (upload comes later)"
        >
          <Input
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            type="url"
            placeholder="https://"
            maxLength={500}
          />
        </Field>
        {error ? <p className="text-sm text-[#ed4956]">{error}</p> : null}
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
