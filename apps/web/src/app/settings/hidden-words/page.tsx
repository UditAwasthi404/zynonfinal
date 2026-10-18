"use client";

import { useT } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { SettingsPage, SettingsCard } from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

export default function HiddenWordsPage() {
  const t = useT();
  const [words, setWords] = useState<{ id: string; word: string }[]>([]);
  const [word, setWord] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setWords(await api.listHiddenWords());
  }, []);

  useEffect(() => {
    void load().catch((err) =>
      setError(err instanceof ApiError ? err.message : "Failed to load"),
    );
  }, [load]);

  async function onAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!word.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api.addHiddenWord(word.trim());
      setWord("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsPage
      title="Hidden Words"
      description="Filter comments and messages that contain these words."
    >
      <form onSubmit={onAdd} className="mb-4 flex gap-2">
        <Input
          value={word}
          onChange={(e) => setWord(e.target.value)}
          placeholder="Add a word"
          className="flex-1"
        />
        <Button type="submit" disabled={busy || !word.trim()}>
          {t("Add")}
        </Button>
      </form>
      {error ? <p className="mb-2 text-sm text-[var(--z-danger)]">{error}</p> : null}
      <SettingsCard>
        {words.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-[var(--z-muted)]">
            {t("No hidden words yet.")}
          </p>
        ) : (
          <ul>
            {words.map((w) => (
              <li
                key={w.id}
                className="flex items-center justify-between border-b border-[var(--z-border)] px-4 py-3 last:border-b-0"
              >
                <span className="text-sm font-medium">{w.word}</span>
                <Button
                  variant="secondary"
                  className="h-8 px-3 text-xs"
                  onClick={() =>
                    void api
                      .removeHiddenWord(w.word)
                      .then(load)
                      .catch(() => undefined)
                  }
                >
                  {t("Remove")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>
    </SettingsPage>
  );
}
