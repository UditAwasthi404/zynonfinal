"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { UserSettings } from "@/lib/types";

export function useSettings() {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSettings(await api.getSettings());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const update = useCallback(async (patch: Partial<UserSettings>) => {
    setSaving(true);
    setError(null);
    const prev = settings;
    if (prev) setSettings({ ...prev, ...patch });
    try {
      const next = await api.updateSettings(patch);
      setSettings(next);
      return next;
    } catch (err) {
      if (prev) setSettings(prev);
      setError(err instanceof ApiError ? err.message : "Could not save");
      throw err;
    } finally {
      setSaving(false);
    }
  }, [settings]);

  return { settings, loading, error, saving, refresh, update };
}
