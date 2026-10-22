"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { ChannelBroadcast, ChannelDetail } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Avatar } from "@/components/profile/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { toast } from "@/components/ui/toaster";
import { formatPostTime } from "@/components/feed/comment-tree";
import { useConfirm } from "@/components/ui/use-confirm";
import { CloseIcon, MegaphoneIcon, SmileIcon } from "@/components/ui/icons";

/**
 * A broadcast channel: the creator posts, members read and react with an
 * emoji (one per broadcast). Owners also get a composer and delete.
 */
export default function ChannelPage() {
  const { confirm, dialog } = useConfirm();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [channel, setChannel] = useState<ChannelDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=/channels/${id}`);
      return;
    }
    let alive = true;
    api
      .channelDetail(id)
      .then((c) => {
        if (alive) setChannel(c);
      })
      .catch((err) => {
        if (alive) setError(err instanceof ApiError ? err.message : "Could not load channel");
      });
    return () => {
      alive = false;
    };
  }, [authLoading, user, router, id]);

  const count = channel?.messages.length ?? 0;
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [count]);

  if (authLoading || !user) return <LoadingScreen label="Opening channel…" />;

  function patchMessage(mid: string, patch: Partial<ChannelBroadcast>) {
    setChannel((prev) =>
      prev
        ? { ...prev, messages: prev.messages.map((m) => (m.id === mid ? { ...m, ...patch } : m)) }
        : prev,
    );
  }

  async function react(m: ChannelBroadcast, emoji: string) {
    setPickerFor(null);
    const next = m.myReaction === emoji ? null : emoji;
    // Optimistic tally
    const tally = { ...m.reactions };
    if (m.myReaction) tally[m.myReaction] = Math.max(0, (tally[m.myReaction] ?? 1) - 1);
    if (next) tally[next] = (tally[next] ?? 0) + 1;
    for (const k of Object.keys(tally)) if (!tally[k]) delete tally[k];
    patchMessage(m.id, { myReaction: next, reactions: tally });
    try {
      const res = await api.reactChannelMessage(m.id, next);
      patchMessage(m.id, { myReaction: res.myReaction, reactions: res.reactions });
    } catch (err) {
      patchMessage(m.id, { myReaction: m.myReaction, reactions: m.reactions });
      toast.error(err instanceof ApiError ? err.message : "Could not react");
    }
  }

  async function send() {
    if (!channel || !text.trim() || sending) return;
    setSending(true);
    try {
      const m = await api.broadcastChannel(channel.id, text.trim());
      setChannel((prev) =>
        prev
          ? {
              ...prev,
              messages: [
                ...prev.messages,
                { id: m.id, text: m.text, createdAt: m.createdAt, reactions: {}, myReaction: null },
              ],
            }
          : prev,
      );
      setText("");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not send");
    } finally {
      setSending(false);
    }
  }

  async function membership(action: "join" | "leave" | "mute" | "unmute" | "delete") {
    if (!channel || busy) return;
    if (action === "delete" && !(await confirm({ title: `Delete “${channel.name}”?`, description: "All of its broadcasts will be deleted. This can't be undone.", confirmLabel: "Delete channel", tone: "danger" }))) return;
    setBusy(true);
    try {
      if (action === "join") {
        await api.joinChannel(channel.id);
        setChannel(await api.channelDetail(channel.id));
      } else if (action === "leave") {
        await api.leaveChannel(channel.id);
        setChannel({ ...channel, joined: false, messages: [], membersCount: channel.membersCount - 1 });
      } else if (action === "delete") {
        await api.deleteChannel(channel.id);
        router.replace("/channels");
        return;
      } else {
        const muted = action === "mute";
        await api.muteChannel(channel.id, muted);
        setChannel({ ...channel, muted });
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      {dialog}
      <main className="z-main z-enter flex min-h-[calc(100dvh-4rem)] flex-col">
        <header className="z-page-header !items-center">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/channels" aria-label="Back to channels" className="z-icon-btn !h-9 !w-9">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            {channel ? (
              <Link href={`/${channel.owner.username}`} className="shrink-0">
                <Avatar src={channel.owner.avatarUrl} name={channel.owner.username} size="sm" className="!h-10 !w-10" />
              </Link>
            ) : null}
            <div className="min-w-0">
              <h1 className="z-page-title truncate text-lg">{channel?.name ?? (error ? "Channel" : "…")}</h1>
              {channel ? (
                <p className="z-page-sub flex items-center gap-1 truncate">
                  <MegaphoneIcon size={14} className="shrink-0" aria-hidden />
                  <span className="truncate">
                    by @{channel.owner.username} · {channel.membersCount}{" "}
                    {channel.membersCount === 1 ? "member" : "members"}
                  </span>
                </p>
              ) : null}
            </div>
          </div>
          {channel ? (
            <div className="flex shrink-0 gap-2">
              {channel.isOwner ? (
                <button type="button" onClick={() => void membership("delete")} disabled={busy}
                  className="rounded-lg border border-[var(--z-border)] px-3 py-1.5 text-[12px] font-semibold text-[var(--z-danger)] hover:bg-[var(--z-hover)]">
                  Delete
                </button>
              ) : channel.joined ? (
                <>
                  <button type="button" onClick={() => void membership(channel.muted ? "unmute" : "mute")} disabled={busy}
                    className="rounded-lg border border-[var(--z-border)] px-3 py-1.5 text-[12px] font-semibold hover:bg-[var(--z-hover)]">
                    {channel.muted ? "Unmute" : "Mute"}
                  </button>
                  <button type="button" onClick={() => void membership("leave")} disabled={busy}
                    className="rounded-lg border border-[var(--z-border)] px-3 py-1.5 text-[12px] font-semibold hover:bg-[var(--z-hover)]">
                    Leave
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
        </header>

        {channel?.description ? (
          <p className="mb-4 rounded-xl bg-[var(--z-surface-soft)] px-4 py-2.5 text-[13px] text-[var(--z-text)]">
            {channel.description}
          </p>
        ) : null}

        {error ? (
          <EmptyState icon={<EmptyIcon name="bell" />} title="Channel unavailable" description={error} />
        ) : !channel ? null : !channel.joined ? (
          <EmptyState
            icon={<EmptyIcon name="bell" />}
            title={`Join ${channel.name}`}
            description={
              channel.canJoin
                ? `Get @${channel.owner.username}'s broadcasts and react to them.`
                : `Follow @${channel.owner.username} to join their channel.`
            }
            action={
              channel.canJoin ? (
                <button type="button" onClick={() => void membership("join")} disabled={busy}
                  className="rounded-xl bg-[var(--z-accent)] px-5 py-2 text-[13px] font-bold text-[var(--z-ink-fg)]">
                  Join channel
                </button>
              ) : (
                <Link href={`/${channel.owner.username}`}
                  className="rounded-xl border border-[var(--z-border)] px-5 py-2 text-[13px] font-semibold">
                  View profile
                </Link>
              )
            }
          />
        ) : (
          <>
            <ol className="flex-1 space-y-4 pb-4" aria-label="Broadcasts">
              {channel.messages.length === 0 ? (
                <li className="py-10 text-center text-[13px] text-[var(--z-muted)]">
                  {channel.isOwner ? "Send your first broadcast below." : "No broadcasts yet."}
                </li>
              ) : null}
              {channel.messages.map((m) => {
                const tallies = Object.entries(m.reactions).sort((a, b) => b[1] - a[1]);
                return (
                  <li key={m.id} className="z-broadcast group flex gap-2.5">
                    <Avatar src={channel.owner.avatarUrl} name={channel.owner.username} size="sm" className="!h-8 !w-8 shrink-0" />
                    <div className="min-w-0 max-w-[560px] flex-1">
                      <div className="relative rounded-2xl rounded-tl-md border border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-2.5">
                        <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed">{m.text}</p>
                        <p className="mt-1 text-[11px] text-[var(--z-muted)]">{formatPostTime(m.createdAt)}</p>
                        {channel.isOwner ? (
                          <button
                            type="button"
                            aria-label="Delete broadcast"
                            onClick={async () => {
                              if (!(await confirm({ title: "Delete this broadcast?", description: "Members will no longer see it.", confirmLabel: "Delete", tone: "danger" }))) return;
                              void api.deleteChannelMessage(m.id).then(() =>
                                setChannel((prev) => prev ? { ...prev, messages: prev.messages.filter((x) => x.id !== m.id) } : prev),
                              ).catch(() => toast.error("Could not delete"));
                            }}
                            className="absolute right-2 top-2 hidden rounded-md px-1.5 text-[12px] text-[var(--z-muted)] hover:bg-[var(--z-hover)] group-hover:block"
                          >
                            <CloseIcon size={14} aria-hidden />
                          </button>
                        ) : null}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {tallies.map(([emoji, n]) => (
                          <button
                            key={emoji}
                            type="button"
                            disabled={channel.isOwner}
                            onClick={() => void react(m, emoji)}
                            aria-pressed={m.myReaction === emoji}
                            aria-label={`${emoji} ${n}`}
                            className={[
                              "rounded-full border px-2 py-0.5 text-[12px] tabular-nums",
                              m.myReaction === emoji
                                ? "border-[var(--z-text)] bg-[var(--z-surface-soft)] font-semibold"
                                : "border-[var(--z-border)]",
                            ].join(" ")}
                          >
                            {emoji} {n}
                          </button>
                        ))}
                        {!channel.isOwner ? (
                          <span className="relative">
                            <button
                              type="button"
                              onClick={() => setPickerFor(pickerFor === m.id ? null : m.id)}
                              aria-label="Add reaction"
                              aria-expanded={pickerFor === m.id}
                              className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-[var(--z-border-strong)] px-2 py-0.5 text-[12px] text-[var(--z-muted)] hover:bg-[var(--z-hover)]"
                            >
                              <SmileIcon size={12} />
                              <span aria-hidden>+</span>
                            </button>
                            {pickerFor === m.id ? (
                              <span className="absolute left-0 top-full z-10 mt-1 flex gap-1 rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-2 py-1 shadow-[var(--z-shadow-soft)]">
                                {channel.reactions.map((e) => (
                                  <button key={e} type="button" onClick={() => void react(m, e)}
                                    className="rounded-full px-1 text-[18px] transition-transform hover:scale-125" aria-label={`React ${e}`}>
                                    {e}
                                  </button>
                                ))}
                              </span>
                            ) : null}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
              <div ref={endRef} />
            </ol>

            {channel.isOwner ? (
              <form
                className="sticky bottom-0 flex gap-2 border-t border-[var(--z-border)] bg-[var(--z-bg)] py-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
              >
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value.slice(0, 2000))}
                  placeholder="Broadcast to your channel…"
                  aria-label="Broadcast message"
                  className="h-11 flex-1 rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-4 text-sm"
                />
                <button type="submit" disabled={!text.trim() || sending}
                  className="rounded-full bg-[var(--z-accent)] px-5 text-[13px] font-bold text-[var(--z-ink-fg)] disabled:opacity-50">
                  Send
                </button>
              </form>
            ) : (
              <p className="border-t border-[var(--z-border)] py-3 text-center text-[12px] text-[var(--z-muted)]">
                Only @{channel.owner.username} can post here · react to broadcasts
              </p>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}
