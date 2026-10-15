"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import {
  decryptText,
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
          const peerJwk = parseJwk(thread.otherUser?.encryptionPublicKey);
          key = await resolveConversationKey({
            conversationId: thread.id,
            isGroup: false,
            peerPublicJwk: peerJwk,
          });
        } else {
          // Prefer unwrapping my server-stored wrap from any member with a pubkey
          if (thread.e2eKeyWrap) {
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
            // Bootstrap wraps for members that already published keys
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
  }, [thread?.id, thread?.kind, thread?.e2eKeyWrap, thread?.otherUser?.encryptionPublicKey]);

  const encryptOutgoing = useCallback(async (plain: string) => {
    const key = keyRef.current;
    if (!key || !plain.trim()) return plain;
    try {
      return await encryptText(plain, key);
    } catch {
      return plain;
    }
  }, []);

  const decryptMessage = useCallback(async (m: LocalMessage): Promise<LocalMessage> => {
    if (!m.text || !isEncryptedPayload(m.text) || !keyRef.current) return m;
    try {
      const decryptedText = await decryptText(m.text, keyRef.current);
      return { ...m, decryptedText };
    } catch {
      return { ...m, decryptedText: undefined };
    }
  }, []);

  const decryptMany = useCallback(
    async (list: LocalMessage[]) => {
      if (!keyRef.current) return list;
      return Promise.all(list.map((m) => decryptMessage(m)));
    },
    [decryptMessage],
  );

  return { ready, enabled, encryptOutgoing, decryptMessage, decryptMany };
}

/** Helper for typing peers list */
export type EncryptionMember = ChatUser;
