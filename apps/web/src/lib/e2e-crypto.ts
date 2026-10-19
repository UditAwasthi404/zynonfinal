/**
 * Device-local E2E for chat text.
 * - Identity P-256 keypair in IndexedDB
 * - DM: ECDH with peer public key → AES-GCM
 * - Group: random AES room key, wrapped for each member via ECDH
 *
 * Ciphertext envelope: ENC1.<iv>.<ct> (base64url)
 * Tradeoff: media/URLs stay plaintext; peers without a published
 * public key receive plaintext until they upgrade.
 */

const IDB_NAME = "zynon-e2e";
const IDB_STORE = "keys";
const IDENTITY_ID = "identity";
const ENC_PREFIX = "ENC1.";

function b64url(buf: ArrayBuffer | Uint8Array) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string) {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown) {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export type PublicKeyJwk = JsonWebKey;

export async function ensureIdentityKeyPair(): Promise<{
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  publicJwk: PublicKeyJwk;
}> {
  const existing = await idbGet<{
    publicJwk: PublicKeyJwk;
    privateJwk: JsonWebKey;
  }>(IDENTITY_ID);
  if (existing) {
    const publicKey = await crypto.subtle.importKey(
      "jwk",
      existing.publicJwk,
      { name: "ECDH", namedCurve: "P-256" },
      true,
      [],
    );
    const privateKey = await crypto.subtle.importKey(
      "jwk",
      existing.privateJwk,
      { name: "ECDH", namedCurve: "P-256" },
      false,
      ["deriveBits"],
    );
    return { publicKey, privateKey, publicJwk: existing.publicJwk };
  }

  const pair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  await idbSet(IDENTITY_ID, { publicJwk, privateJwk });
  return {
    publicKey: pair.publicKey,
    privateKey: pair.privateKey,
    publicJwk,
  };
}

async function importPeerPublic(jwk: PublicKeyJwk) {
  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDH", namedCurve: "P-256" },
    true,
    [],
  );
}

async function deriveAesKey(privateKey: CryptoKey, publicKey: CryptoKey) {
  const bits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: publicKey },
    privateKey,
    256,
  );
  return crypto.subtle.importKey("raw", bits, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

export function isEncryptedPayload(text: string | null | undefined) {
  return Boolean(text && text.startsWith(ENC_PREFIX));
}

export async function encryptText(
  plain: string,
  aesKey: CryptoKey,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    new TextEncoder().encode(plain),
  );
  return `${ENC_PREFIX}${b64url(iv)}.${b64url(ct)}`;
}

export async function decryptText(
  envelope: string,
  aesKey: CryptoKey,
): Promise<string> {
  if (!isEncryptedPayload(envelope)) return envelope;
  const parts = envelope.slice(ENC_PREFIX.length).split(".");
  if (parts.length !== 2) throw new Error("Bad envelope");
  const iv = fromB64url(parts[0]);
  const ct = fromB64url(parts[1]);
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    aesKey,
    ct,
  );
  return new TextDecoder().decode(pt);
}

async function roomKeyStorageId(conversationId: string) {
  return `room:${conversationId}`;
}

export async function getOrCreateRoomKey(
  conversationId: string,
): Promise<CryptoKey> {
  const id = await roomKeyStorageId(conversationId);
  const existing = await idbGet<JsonWebKey>(id);
  if (existing) {
    return crypto.subtle.importKey(
      "jwk",
      existing,
      { name: "AES-GCM" },
      false,
      ["encrypt", "decrypt"],
    );
  }
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
  const jwk = await crypto.subtle.exportKey("jwk", key);
  await idbSet(id, jwk);
  return key;
}

export async function setRoomKey(conversationId: string, key: CryptoKey) {
  const jwk = await crypto.subtle.exportKey("jwk", key);
  await idbSet(await roomKeyStorageId(conversationId), jwk);
}

/**
 * DM: ECDH with peer only — never invent a local-only key (that made the
 * other device show "Encrypted message" forever).
 * Group: AES room key (distributed via e2eKeyWraps).
 */
export async function resolveConversationKey(opts: {
  conversationId: string;
  isGroup: boolean;
  peerPublicJwk?: PublicKeyJwk | null;
}): Promise<CryptoKey | null> {
  if (!opts.isGroup) {
    if (!opts.peerPublicJwk) return null;
    try {
      const { privateKey } = await ensureIdentityKeyPair();
      const peer = await importPeerPublic(opts.peerPublicJwk);
      return deriveAesKey(privateKey, peer);
    } catch {
      return null;
    }
  }
  return getOrCreateRoomKey(opts.conversationId);
}

/** Read a previously stored room key without creating a new one. */
export async function getStoredRoomKey(
  conversationId: string,
): Promise<CryptoKey | null> {
  const id = await roomKeyStorageId(conversationId);
  const existing = await idbGet<JsonWebKey>(id);
  if (!existing) return null;
  try {
    return await crypto.subtle.importKey(
      "jwk",
      existing,
      { name: "AES-GCM" },
      false,
      ["encrypt", "decrypt"],
    );
  } catch {
    return null;
  }
}

/**
 * Decrypt with the active conversation key; if that fails, try a legacy
 * local room key (older builds encrypted DMs with a device-only key).
 */
export async function decryptTextWithFallback(
  envelope: string,
  aesKey: CryptoKey | null,
  conversationId: string,
): Promise<string> {
  if (!isEncryptedPayload(envelope)) return envelope;
  const errors: unknown[] = [];
  if (aesKey) {
    try {
      return await decryptText(envelope, aesKey);
    } catch (err) {
      errors.push(err);
    }
  }
  const room = await getStoredRoomKey(conversationId);
  if (room && room !== aesKey) {
    try {
      return await decryptText(envelope, room);
    } catch (err) {
      errors.push(err);
    }
  }
  throw errors[0] instanceof Error
    ? errors[0]
    : new Error("Unable to decrypt");
}

export async function wrapRoomKeyForPeer(
  roomKey: CryptoKey,
  peerPublicJwk: PublicKeyJwk,
): Promise<string> {
  const { privateKey } = await ensureIdentityKeyPair();
  const peer = await importPeerPublic(peerPublicJwk);
  const wrapKey = await deriveAesKey(privateKey, peer);
  const raw = await crypto.subtle.exportKey("raw", roomKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    wrapKey,
    raw,
  );
  return `${b64url(iv)}.${b64url(ct)}`;
}

export async function unwrapRoomKeyFromPeer(
  wrap: string,
  peerPublicJwk: PublicKeyJwk,
): Promise<CryptoKey> {
  const { privateKey } = await ensureIdentityKeyPair();
  const peer = await importPeerPublic(peerPublicJwk);
  const wrapKey = await deriveAesKey(privateKey, peer);
  const [ivB, ctB] = wrap.split(".");
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromB64url(ivB) },
    wrapKey,
    fromB64url(ctB),
  );
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, true, [
    "encrypt",
    "decrypt",
  ]);
}

async function idbEntries(): Promise<Record<string, unknown>> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const store = tx.objectStore(IDB_STORE);
    const req = store.openCursor();
    const out: Record<string, unknown> = {};
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) {
        resolve(out);
        return;
      }
      out[String(cursor.key)] = cursor.value;
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

async function deriveBackupKey(passphrase: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const saltBuf = new Uint8Array(salt);
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: saltBuf,
      iterations: 210_000,
      hash: "SHA-256",
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

const BACKUP_LOCAL_KEY = "zynon.e2e.backup.blob";

/** Encrypt all IndexedDB E2E keys with a passphrase; returns fingerprint + size. */
export async function createEncryptedBackup(passphrase: string): Promise<{
  fingerprint: string;
  sizeBytes: number;
}> {
  const entries = await idbEntries();
  if (!entries[IDENTITY_ID]) {
    await ensureIdentityKeyPair();
  }
  const payload = JSON.stringify({
    v: 1,
    createdAt: new Date().toISOString(),
    entries: await idbEntries(),
  });
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(passphrase, salt);
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(payload),
  );
  const blob = `ZYN1.${b64url(salt)}.${b64url(iv)}.${b64url(ct)}`;
  try {
    window.localStorage.setItem(BACKUP_LOCAL_KEY, blob);
  } catch {
    /* quota */
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(blob),
  );
  const fingerprint = `sha256:${b64url(digest).slice(0, 32)}`;
  return { fingerprint, sizeBytes: blob.length };
}

/** Restore E2E keys from a local passphrase-encrypted backup blob. */
export async function restoreEncryptedBackup(passphrase: string): Promise<number> {
  const blob = window.localStorage.getItem(BACKUP_LOCAL_KEY);
  if (!blob?.startsWith("ZYN1.")) {
    throw new Error("No local encrypted backup found on this browser");
  }
  const parts = blob.split(".");
  if (parts.length !== 4) throw new Error("Corrupt backup");
  const salt = fromB64url(parts[1]);
  const iv = fromB64url(parts[2]);
  const ct = fromB64url(parts[3]);
  const key = await deriveBackupKey(passphrase, salt);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ct,
  );
  const parsed = JSON.parse(new TextDecoder().decode(plain)) as {
    entries?: Record<string, unknown>;
  };
  if (!parsed.entries || typeof parsed.entries !== "object") {
    throw new Error("Invalid backup payload");
  }
  let count = 0;
  for (const [k, v] of Object.entries(parsed.entries)) {
    await idbSet(k, v);
    count += 1;
  }
  return count;
}
