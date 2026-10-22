"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError, api } from "@/lib/api";
import { measureFileAspect, measureUrlAspect } from "@/lib/media-aspect";
import { inferMediaKind } from "@/lib/media-kind";
import { mediaUrl } from "@/lib/media-url";
import { prependCachedPost } from "@/lib/optimistic-cache";
import { cacheInvalidate } from "@/lib/query-cache";
import { toast } from "@/components/ui/toaster";
import type { MediaKind, PostItem } from "@/lib/types";

export type UploadJob = {
  id: string;
  status: "queued" | "uploading" | "publishing" | "done" | "error";
  /** Approximate 0–100 for determinate UI (stage-based until XHR progress lands). */
  progress: number;
  previewUrl: string;
  caption: string;
  altText?: string;
  location?: string;
  isReel?: boolean;
  alsoOnFeed?: boolean;
  audioTitle?: string;
  audioUrl?: string;
  /** Reel this one remixes / reuses audio from. */
  remixOfId?: string;
  /** Crop chosen in the composer (width / height); overrides measuring. */
  aspectRatio?: number;
  /** Feed poll attached to the post. */
  poll?: { question: string; options: string[]; durationHours: number };
  followersOnly?: boolean;
  collabUsernames?: string[];
  taggedUsernames?: string[];
  /** ISO time to publish at (scheduled post). */
  scheduledAt?: string;
  mode: "file" | "url";
  file?: File;
  /** Carousel uploads (Z1). When set, all files are uploaded then published together. */
  files?: File[];
  imageUrl?: string;
  mediaType?: MediaKind;
  error?: string;
  post?: PostItem;
  createdAt: number;
};

type UploadQueueContextValue = {
  jobs: UploadJob[];
  activeCount: number;
  enqueuePost: (input: {
    file?: File;
    files?: File[];
    imageUrl?: string;
    caption?: string;
    altText?: string;
    location?: string;
    isReel?: boolean;
    alsoOnFeed?: boolean;
    audioTitle?: string;
    audioUrl?: string;
    remixOfId?: string;
    aspectRatio?: number;
    poll?: { question: string; options: string[]; durationHours: number };
  followersOnly?: boolean;
  collabUsernames?: string[];
    taggedUsernames?: string[];
    scheduledAt?: string;
    previewUrl: string;
  }) => string;
  dismissJob: (id: string) => void;
  retryJob: (id: string) => void;
};

const UploadQueueContext = createContext<UploadQueueContextValue | null>(null);

const listeners = new Set<(post: PostItem) => void>();

export function onPostUploaded(fn: (post: PostItem) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function notifyUploaded(post: PostItem) {
  for (const fn of listeners) fn(post);
}

export function UploadQueueProvider({ children }: { children: ReactNode }) {
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const processing = useRef(false);
  const jobsRef = useRef(jobs);
  jobsRef.current = jobs;

  const updateJob = useCallback((id: string, patch: Partial<UploadJob>) => {
    setJobs((prev) =>
      prev.map((j) => (j.id === id ? { ...j, ...patch } : j)),
    );
  }, []);

  const processQueue = useCallback(async () => {
    if (processing.current) return;
    processing.current = true;
    try {
      while (true) {
        const next = jobsRef.current.find((j) => j.status === "queued");
        if (!next) break;

        updateJob(next.id, {
          status: "uploading",
          progress: 12,
          error: undefined,
        });
        try {
          let imageUrl = next.imageUrl?.trim() ?? "";
          let mediaType: MediaKind = next.mediaType ?? "IMAGE";
          let mediaUrls: string[] | undefined;

          if (next.mode === "file") {
            const batch =
              next.files?.length ? next.files : next.file ? [next.file] : [];
            if (!batch.length) throw new ApiError("Missing file", 400);
            const uploaded = [];
            for (let i = 0; i < batch.length; i++) {
              const file = batch[i]!;
              uploaded.push(await api.uploadPostImage(file));
              const pct = 12 + Math.round(((i + 1) / batch.length) * 58);
              updateJob(next.id, { progress: Math.min(70, pct) });
            }
            mediaUrls = uploaded.map((u) => u.imageUrl);
            imageUrl = mediaUrls[0]!;
            mediaType = uploaded[0]!.mediaType;
          } else {
            mediaType = inferMediaKind(imageUrl, next.mediaType);
            updateJob(next.id, { progress: 55 });
          }

          updateJob(next.id, {
            status: "publishing",
            progress: 82,
            imageUrl,
            mediaType,
          });
          // First media's ratio → fixed-ratio feed frame (IG technique).
          const firstFile = next.files?.[0] ?? next.file;
          const aspectRatio =
            next.aspectRatio ??
            (firstFile
              ? await measureFileAspect(firstFile)
              : await measureUrlAspect(
                  mediaUrl(imageUrl),
                  mediaType === "VIDEO",
                )) ?? undefined;
          const post = await api.createPost({
            aspectRatio,
            imageUrl,
            mediaUrls,
            mediaType,
            caption: next.caption.trim() || undefined,
            altText: next.altText?.trim() || undefined,
            location: next.location?.trim() || undefined,
            taggedUsernames: next.taggedUsernames?.length
              ? next.taggedUsernames
              : undefined,
            isReel: next.isReel,
            alsoOnFeed: next.alsoOnFeed,
            audioTitle: next.audioTitle,
            audioUrl: next.audioUrl,
            remixOfId: next.remixOfId,
            poll: next.poll,
            followersOnly: next.followersOnly || undefined,
            collabUsernames: next.collabUsernames?.length
              ? next.collabUsernames
              : undefined,
            scheduledAt: next.scheduledAt,
          });

          void api.clearDraft().catch(() => undefined);
          cacheInvalidate("feed:");
          cacheInvalidate("explore:");
          cacheInvalidate("profile-posts:");
          // A scheduled post isn't live yet: keep it out of the cached feed.
          if (!next.scheduledAt) prependCachedPost(post);
          notifyUploaded(post);
          updateJob(next.id, { status: "done", progress: 100, post });
          if (next.scheduledAt) {
            toast.message(
              `Scheduled for ${new Date(next.scheduledAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}`,
              3200,
            );
          }

          // Auto-dismiss success after a beat
          window.setTimeout(() => {
            setJobs((prev) => {
              const job = prev.find((j) => j.id === next.id);
              if (job?.previewUrl.startsWith("blob:")) {
                URL.revokeObjectURL(job.previewUrl);
              }
              return prev.filter((j) => j.id !== next.id);
            });
          }, 3500);
        } catch (err) {
          updateJob(next.id, {
            status: "error",
            progress: 0,
            error:
              err instanceof ApiError
                ? err.message
                : "Could not share post",
          });
        }
      }
    } finally {
      processing.current = false;
    }
  }, [updateJob]);

  useEffect(() => {
    if (jobs.some((j) => j.status === "queued")) {
      void processQueue();
    }
  }, [jobs, processQueue]);

  const enqueuePost = useCallback(
    (input: {
      file?: File;
      files?: File[];
      imageUrl?: string;
      caption?: string;
      altText?: string;
      location?: string;
      isReel?: boolean;
      alsoOnFeed?: boolean;
      audioTitle?: string;
      audioUrl?: string;
      remixOfId?: string;
      aspectRatio?: number;
      poll?: { question: string; options: string[]; durationHours: number };
  followersOnly?: boolean;
  collabUsernames?: string[];
      taggedUsernames?: string[];
      previewUrl: string;
    }) => {
      const id =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `up-${Date.now()}`;
      const files =
        input.files?.length
          ? input.files.slice(0, 10)
          : input.file
            ? [input.file]
            : undefined;
      const primary = files?.[0] ?? input.file;
      const job: UploadJob = {
        id,
        status: "queued",
        progress: 0,
        previewUrl: input.previewUrl,
        caption: input.caption?.trim() ?? "",
        altText: input.altText?.trim() || undefined,
        location: input.location?.trim() || undefined,
        isReel: input.isReel,
        alsoOnFeed: input.alsoOnFeed,
        audioTitle: input.audioTitle?.trim() || undefined,
        audioUrl: input.audioUrl?.trim() || undefined,
        remixOfId: input.remixOfId,
        aspectRatio: input.aspectRatio,
        poll: input.poll,
        followersOnly: input.followersOnly,
        collabUsernames: input.collabUsernames,
        taggedUsernames: input.taggedUsernames,
        mode: files?.length || input.file ? "file" : "url",
        file: primary,
        files,
        imageUrl: input.imageUrl,
        mediaType: inferMediaKind(
          input.imageUrl ?? input.previewUrl,
          undefined,
          primary?.type,
        ),
        createdAt: Date.now(),
      };
      setJobs((prev) => [...prev, job]);
      return id;
    },
    [],
  );

  const dismissJob = useCallback((id: string) => {
    setJobs((prev) => {
      const job = prev.find((j) => j.id === id);
      if (job?.previewUrl.startsWith("blob:") && job.status !== "uploading") {
        URL.revokeObjectURL(job.previewUrl);
      }
      return prev.filter((j) => j.id !== id);
    });
  }, []);

  const retryJob = useCallback((id: string) => {
    setJobs((prev) =>
      prev.map((j) =>
        j.id === id
          ? { ...j, status: "queued", progress: 0, error: undefined }
          : j,
      ),
    );
  }, []);

  const value = useMemo<UploadQueueContextValue>(
    () => ({
      jobs,
      activeCount: jobs.filter((j) =>
        ["queued", "uploading", "publishing"].includes(j.status),
      ).length,
      enqueuePost,
      dismissJob,
      retryJob,
    }),
    [jobs, enqueuePost, dismissJob, retryJob],
  );

  return (
    <UploadQueueContext.Provider value={value}>
      {children}
      <UploadStatusBar />
    </UploadQueueContext.Provider>
  );
}

export function useUploadQueue() {
  const ctx = useContext(UploadQueueContext);
  if (!ctx) {
    throw new Error("useUploadQueue must be used within UploadQueueProvider");
  }
  return ctx;
}

function UploadStatusBar() {
  const { jobs, dismissJob, retryJob } = useUploadQueue();
  const visible = jobs.filter((j) => j.status !== "done").slice(-3);
  if (visible.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-[70] flex flex-col items-end gap-2 px-3 md:bottom-4 md:right-4 md:left-auto md:w-[360px] md:px-0">
      {visible.map((job) => (
        <div
          key={job.id}
          className="pointer-events-auto flex w-full items-center gap-3 rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] p-3 shadow-[var(--z-shadow)]"
        >
          {job.mediaType === "VIDEO" ||
          job.file?.type.startsWith("video/") ? (
            <video
              src={job.previewUrl}
              muted
              playsInline
              preload="metadata"
              className="h-12 w-12 shrink-0 rounded-[var(--z-radius-sm)] object-cover bg-[var(--z-surface-soft)]"
              onLoadedData={(e) => {
                try {
                  e.currentTarget.currentTime = 0.05;
                } catch {
                  /* ignore */
                }
              }}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={job.previewUrl}
              alt=""
              className="h-12 w-12 shrink-0 rounded-[var(--z-radius-sm)] object-cover bg-[var(--z-surface-soft)]"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {job.status === "error"
                ? "Upload failed"
                : job.status === "publishing"
                  ? "Publishing…"
                  : "Uploading in background…"}
            </p>
            {job.status === "error" ? (
              <p className="truncate text-xs text-[var(--z-muted)]">
                {job.error ?? "Something went wrong"}
              </p>
            ) : (
              <>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--z-surface-soft)]">
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{
                      width: `${job.progress}%`,
                      background: "var(--z-create-grad)",
                    }}
                  />
                </div>
                <p className="mt-1 truncate text-[10px] font-semibold text-[var(--z-muted)]">
                  {job.progress}%
                  {job.caption ? ` · ${job.caption}` : " · Keep browsing"}
                </p>
              </>
            )}
          </div>
          {job.status === "error" ? (
            <div className="flex shrink-0 flex-col gap-1">
              <button
                type="button"
                className="text-xs font-semibold text-[var(--z-accent-text)]"
                onClick={() => retryJob(job.id)}
              >
                Retry
              </button>
              <button
                type="button"
                className="text-xs font-semibold text-[var(--z-muted)]"
                onClick={() => dismissJob(job.id)}
              >
                Dismiss
              </button>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
