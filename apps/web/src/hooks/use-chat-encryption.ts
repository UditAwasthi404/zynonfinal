"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import {
  decryptTextWithFallback,
  encryptText,
  ensureIdentityKeyPair,
  getOrCreateRoomKey,
  isEncryptedPayload,
  resolveConversationKey,
  setRoomKey,
  unwrapRoomKeyFromPeer,
  wrapRoomKeyForPeer,
  type PublicKeyJwk,
} from "@/lib/e2e-crypto";
import type { ChatUser, ConversationThread } from "@/lib/types";
import type { LocalMessage } from "@/components/messages/message-list";

function parseJwk(raw?: string | null): PublicKeyJwk | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PublicKeyJwk;
  } catch {
    return null;
  }
}

export function useChatEncryption(thread: ConversationThread | null) {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const keyRef = useRef<CryptoKey | null>(null);
  const conversationIdRef = useRef<string | null>(null);
  conversationIdRef.current = thread?.id ?? null;

  useEffect(() => {
    let cancelled = false;
    keyRef.current = null;
    setReady(false);
    setEnabled(false);
    if (!thread) return;

    void (async () => {
      try {
        const identity = await ensureIdentityKeyPair();
        // Publish pubkey once (idempotent)
        await api
          .setEncryptionPublicKey(JSON.stringify(identity.publicJwk))
          .catch(() => undefined);

        const isGroup = thread.kind === "GROUP";
        let key: CryptoKey | null = null;

        if (!isGroup) {
          // DMs: only encrypt when the peer has published a key. Never use a
          // device-local room key — the other side cannot unwrap it.
          const peerJwk = parseJwk(thread.otherUser?.encryptionPublicKey);
          if (peerJwk) {
            key = await resolveConversationKey({
              conversationId: thread.id,
              isGroup: false,
              peerPublicJwk: peerJwk,
            });
          }
        } else if (thread.e2eKeyWrap) {
          let unwrapped: CryptoKey | null = null;
          for (const m of thread.members ?? []) {
            const peerJwk = parseJwk(m.encryptionPublicKey);
            if (!peerJwk) continue;
            try {
              unwrapped = await unwrapRoomKeyFromPeer(
                thread.e2eKeyWrap,
                peerJwk,
              );
              break;
            } catch {
              /* try next member (publisher) */
            }
          }
          if (unwrapped) {
            key = unwrapped;
            await setRoomKey(thread.id, key);
          } else {
            key = await getOrCreateRoomKey(thread.id);
          }
        } else {
          key = await getOrCreateRoomKey(thread.id);
          const wraps: Record<string, string> = {};
          for (const m of thread.members ?? []) {
            const jwk = parseJwk(m.encryptionPublicKey);
            if (!jwk) continue;
            try {
              wraps[m.id] = await wrapRoomKeyForPeer(key, jwk);
            } catch {
              /* skip */
            }
          }
          if (Object.keys(wraps).length > 0) {
            await api.saveE2eKeyWraps(thread.id, wraps).catch(() => undefined);
          }
        }

        if (cancelled) return;
        keyRef.current = key;
        setEnabled(Boolean(key));
        setReady(true);
      } catch {
        if (!cancelled) {
          setEnabled(false);
          setReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    thread?.id,
    thread?.kind,
    thread?.e2eKeyWrap,
    thread?.otherUser?.encryptionPublicKey,
  ]);

  const encryptOutgoing = useCallback(async (plain: string) => {
    const key = keyRef.current;
    if (!key || !plain.trim()) return plain;
    try {
      return await encryptText(plain, key);
    } catch {
      // Prefer readable plaintext over ciphertext nobody can open
      return plain;
    }
  }, []);

  const decryptMessage = useCallback(
    async (m: LocalMessage): Promise<LocalMessage> => {
      if (!m.text || !isEncryptedPayload(m.text)) return m;
      // Already have plaintext from optimistic send / prior decrypt
      if (m.decryptedText) return m;
      const convId = conversationIdRef.current;
      if (!convId) return m;
      try {
        const decryptedText = await decryptTextWithFallback(
          m.text,
          keyRef.current,
          convId,
        );
        return { ...m, decryptedText };
      } catch {
        // Keep any prior plaintext; never clobber with undefined
        return m;
      }
    },
    [],
  );

  const decryptMany = useCallback(
    async (list: LocalMessage[]) => {
      return Promise.all(list.map((m) => decryptMessage(m)));
    },
    [decryptMessage],
  );

  return { ready, enabled, encryptOutgoing, decryptMessage, decryptMany };
}

/** Helper for typing peers list */
export type EncryptionMember = ChatUser;
