"use client";

import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";

export function PersonalDetailsForm() {
  const { user, refreshUser } = useAuth();
  const [username, setUsername] = useState(user?.username ?? "");
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!user) return null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      await api.updateProfile({
        username,
        fullName,
        bio,
        avatarUrl: avatarUrl.trim() || null,
      });
      await refreshUser();
      setMessage("Profile updated");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Update failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 px-5 py-5">
      <Field label="Username">
        <Input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          minLength={3}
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
      <Field label="Avatar URL" hint="Public image link for your profile photo">
        <Input
          value={avatarUrl}
          onChange={(e) => setAvatarUrl(e.target.value)}
          type="url"
          placeholder="https://"
          maxLength={500}
        />
      </Field>
      <Field label="Email" hint="Contact email for this account">
        <Input value={user.email} disabled />
      </Field>
      {error ? <p className="text-sm text-[#ed4956]">{error}</p> : null}
      {message ? (
        <p className="text-sm text-[var(--ig-blue)]">{message}</p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Submit"}
      </Button>
    </form>
  );
}
