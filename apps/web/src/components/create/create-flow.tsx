"use client";

import { useEffect, useState } from "react";
import {
  LazyNewPostModal as NewPostModal,
  LazyNewStoryModal as NewStoryModal,
} from "@/components/lazy-modals";
import { CreateChooser, type CreateTarget } from "@/components/create/create-chooser";
import {
  openCreate,
  registerCreateOpener,
  type CreateKind,
} from "@/lib/create-bus";
import { cacheInvalidate } from "@/lib/query-cache";

/**
 * Shared Create entry: chooser → post / story / reel modals.
 * Also listens on `openCreate()` so composers can trigger the same flow.
 */
export function CreateFlow({
  open,
  onClose,
  seed,
}: {
  open: boolean;
  onClose: () => void;
  /** Force a destination without showing the chooser. */
  seed?: CreateKind;
}) {
  const [chooserOpen, setChooserOpen] = useState(false);
  const [postOpen, setPostOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [asReel, setAsReel] = useState(false);

  useEffect(() => {
    return registerCreateOpener((kind = "chooser") => {
      if (kind === "post") {
        setAsReel(false);
        setPostOpen(true);
        return;
      }
      if (kind === "reel") {
        setAsReel(true);
        setPostOpen(true);
        return;
      }
      if (kind === "story") {
        setStoryOpen(true);
        return;
      }
      setChooserOpen(true);
    });
  }, []);

  useEffect(() => {
    if (!open) {
      setChooserOpen(false);
      return;
    }
    if (seed === "post") {
      setAsReel(false);
      setPostOpen(true);
      return;
    }
    if (seed === "reel") {
      setAsReel(true);
      setPostOpen(true);
      return;
    }
    if (seed === "story") {
      setStoryOpen(true);
      return;
    }
    setChooserOpen(true);
  }, [open, seed]);

  function closeAll() {
    setChooserOpen(false);
    setPostOpen(false);
    setStoryOpen(false);
    setAsReel(false);
    onClose();
  }

  function onPick(target: CreateTarget) {
    setChooserOpen(false);
    if (target === "story") {
      setStoryOpen(true);
      return;
    }
    setAsReel(target === "reel");
    setPostOpen(true);
  }

  return (
    <>
      <CreateChooser
        open={chooserOpen}
        onClose={closeAll}
        onPick={onPick}
      />
      <NewPostModal
        open={postOpen}
        defaultAsReel={asReel}
        onClose={closeAll}
        onQueued={closeAll}
      />
      <NewStoryModal
        open={storyOpen}
        onClose={closeAll}
        onCreated={() => {
          cacheInvalidate("stories:tray");
          closeAll();
        }}
      />
    </>
  );
}

/** Convenience for places that only need to open the shared flow. */
export { openCreate };
