"use client";

import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Modal } from "./modal";

export function NewPostModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (post: PostItem) => void;
}) {
  const [imageUrl, setImageUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setImageUrl("");
    setCaption("");
    setError(null);
  }, [open]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const post = await api.createPost({
        imageUrl: imageUrl.trim(),
        caption: caption.trim() || undefined,
      });
      onCreated(post);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create post");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal open={open} title="New post" onClose={onClose} wide>
      <form onSubmit={onSubmit} className="space-y-4 px-5 py-5">
        <Field label="Image URL" hint="Use a public image link for now">
          <Input
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            type="url"
            required
            placeholder="https://images.unsplash.com/..."
          />
        </Field>
        {imageUrl.trim() ? (
          <div className="overflow-hidden rounded-lg border border-[var(--ig-border)] bg-black/5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl.trim()}
              alt="Preview"
              className="mx-auto max-h-64 w-full object-contain"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          </div>
        ) : null}
        <Field label="Caption">
          <Textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={2200}
            placeholder="Write a caption…"
          />
        </Field>
        {error ? <p className="text-sm text-[#ed4956]">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || !imageUrl.trim()}>
            {pending ? "Sharing…" : "Share"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
