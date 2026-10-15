import { api } from "./api";
import { cacheInvalidate } from "./query-cache";
import type { PostItem } from "./types";

type Job = {
  id: string;
  uri: string;
  name: string;
  type: string;
  caption?: string;
  status: "queued" | "uploading" | "done" | "error";
  error?: string;
};

const jobs: Job[] = [];
const listeners = new Set<() => void>();
const uploadedListeners = new Set<(post: PostItem) => void>();
let processing = false;

function emit() {
  for (const fn of listeners) fn();
}

export function subscribeUploadQueue(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function onMobilePostUploaded(fn: (post: PostItem) => void) {
  uploadedListeners.add(fn);
  return () => {
    uploadedListeners.delete(fn);
  };
}

export function getUploadJobs() {
  return [...jobs];
}

export function enqueueMobilePost(input: {
  uri: string;
  name: string;
  type: string;
  caption?: string;
}) {
  const id = `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  jobs.push({
    id,
    ...input,
    status: "queued",
  });
  emit();
  void pump();
  return id;
}

async function pump() {
  if (processing) return;
  processing = true;
  try {
    while (true) {
      const job = jobs.find((j) => j.status === "queued");
      if (!job) break;
      job.status = "uploading";
      emit();
      try {
        const post = await api.createPost({
          uri: job.uri,
          name: job.name,
          type: job.type,
          caption: job.caption,
        });
        job.status = "done";
        cacheInvalidate("feed:");
        for (const fn of uploadedListeners) fn(post);
        const idx = jobs.findIndex((j) => j.id === job.id);
        if (idx >= 0) jobs.splice(idx, 1);
        emit();
      } catch (err) {
        job.status = "error";
        job.error = err instanceof Error ? err.message : "Upload failed";
        emit();
      }
    }
  } finally {
    processing = false;
  }
}

export function retryMobileJob(id: string) {
  const job = jobs.find((j) => j.id === id);
  if (!job) return;
  job.status = "queued";
  job.error = undefined;
  emit();
  void pump();
}

export function dismissMobileJob(id: string) {
  const idx = jobs.findIndex((j) => j.id === id);
  if (idx >= 0) jobs.splice(idx, 1);
  emit();
}
