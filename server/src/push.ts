// Real phone notifications (Selena, 2026-12-29): Web Push, so a
// text or a call in Marina Coast can buzz a player's actual phone.
// Players add the game to their home screen and tap "Turn on real
// phone notifications" (iPhone needs the home-screen app for this).
//
// Implemented directly on Node crypto — VAPID (RFC 8292) signing and
// aes128gcm payload encryption (RFC 8291) — so no new dependency.
// The server's VAPID key pair is generated once and kept in the
// shared save (server_keys table): never in code, git, or chat, and
// it survives Render restarts because the shared save is in Neon.
// The phone chooses the notification sound itself; a web app cannot
// pick a custom ringtone for real notifications (Selena asked).

import {
  createCipheriv,
  createECDH,
  createPrivateKey,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  sign as cryptoSign,
} from "node:crypto";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import type { Ctx } from "./sdk-shim";

const b64url = (buf: Buffer) => buf.toString("base64url");
const fromB64url = (text: string) => Buffer.from(text, "base64url");

interface VapidKeys {
  publicKey: string; // base64url, 65-byte uncompressed P-256 point
  privateKey: string; // base64url, 32-byte scalar
}

let cachedKeys: VapidKeys | null = null;

async function vapidKeys(ctx: Ctx): Promise<VapidKeys> {
  if (cachedKeys) return cachedKeys;
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.serverKeys);
  const stored = new Map(rows.map((r) => [r.key, r.value]));
  const pub = stored.get("vapid_public");
  const priv = stored.get("vapid_private");
  if (pub && priv) {
    cachedKeys = { publicKey: pub, privateKey: priv };
    return cachedKeys;
  }
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwkPub = publicKey.export({ format: "jwk" }) as { x: string; y: string };
  const jwkPriv = privateKey.export({ format: "jwk" }) as { d: string };
  const point = Buffer.concat([
    Buffer.from([0x04]),
    fromB64url(jwkPub.x),
    fromB64url(jwkPub.y),
  ]);
  cachedKeys = { publicKey: b64url(point), privateKey: jwkPriv.d };
  await db
    .insert(schema.serverKeys)
    .values([
      { key: "vapid_public", value: cachedKeys.publicKey },
      { key: "vapid_private", value: cachedKeys.privateKey },
    ])
    .onConflictDoNothing();
  return cachedKeys;
}

export async function vapidPublicKey(ctx: Ctx): Promise<string> {
  return (await vapidKeys(ctx)).publicKey;
}

function vapidJwt(keys: VapidKeys, endpoint: string): string {
  const audience = new URL(endpoint).origin;
  const header = b64url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = b64url(
    Buffer.from(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: "mailto:Selena.s0104@icloud.com",
      }),
    ),
  );
  const unsigned = `${header}.${payload}`;
  const point = fromB64url(keys.publicKey);
  const keyObject = createPrivateKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x: b64url(point.subarray(1, 33)),
      y: b64url(point.subarray(33, 65)),
      d: keys.privateKey,
    },
    format: "jwk",
  });
  const signature = cryptoSign("sha256", Buffer.from(unsigned), {
    key: keyObject,
    dsaEncoding: "ieee-p1363",
  });
  return `${unsigned}.${b64url(signature)}`;
}

/** RFC 8291 aes128gcm encryption of one push payload. */
function encryptPayload(
  subscription: { p256dh: string; auth: string },
  plaintext: Buffer,
): Buffer {
  const uaPublic = fromB64url(subscription.p256dh); // 65-byte point
  const authSecret = fromB64url(subscription.auth); // 16 bytes
  const ecdh = createECDH("prime256v1");
  const asPublic = ecdh.generateKeys(); // 65-byte point
  const sharedSecret = ecdh.computeSecret(uaPublic);

  // PRK_key = HKDF-Extract(auth_secret, ecdh_secret), then expand with
  // "WebPush: info" || ua_public || as_public.
  const prkKey = Buffer.from(
    hkdfSync("sha256", sharedSecret, authSecret, Buffer.concat([
      Buffer.from("WebPush: info\0"),
      uaPublic,
      asPublic,
    ]), 32),
  );
  const salt = randomBytes(16);
  const cek = Buffer.from(
    hkdfSync("sha256", prkKey, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16),
  );
  const nonce = Buffer.from(
    hkdfSync("sha256", prkKey, salt, Buffer.from("Content-Encoding: nonce\0"), 12),
  );
  // Single record: plaintext + 0x02 last-record delimiter.
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const ciphertext = Buffer.concat([
    cipher.update(Buffer.concat([plaintext, Buffer.from([0x02])])),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const header = Buffer.alloc(16 + 4 + 1 + asPublic.length);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16); // record size
  header.writeUInt8(asPublic.length, 20);
  asPublic.copy(header, 21);
  return Buffer.concat([header, ciphertext]);
}

export interface PushPayload {
  title: string;
  body: string;
  tag?: string;
}

/** Send a real phone notification to every device a player turned
 *  notifications on for. Dead subscriptions are cleaned up. Never
 *  throws: a failed buzz must not break texting or calling. */
export async function sendPushTo(
  ctx: Ctx,
  publicId: string,
  payload: PushPayload,
): Promise<void> {
  try {
    const db = ctx.db<typeof schema>();
    const subs = await db
      .select()
      .from(schema.pushSubscriptions)
      .where(eq(schema.pushSubscriptions.publicId, publicId));
    if (subs.length === 0) return;
    const keys = await vapidKeys(ctx);
    const body = Buffer.from(JSON.stringify(payload));
    await Promise.allSettled(
      subs.map(async (sub) => {
        const encrypted = encryptPayload(sub, body);
        const res = await fetch(sub.endpoint, {
          method: "POST",
          headers: {
            authorization: `vapid t=${vapidJwt(keys, sub.endpoint)}, k=${keys.publicKey}`,
            "content-encoding": "aes128gcm",
            "content-type": "application/octet-stream",
            ttl: "3600",
            urgency: "high",
          },
          body: new Uint8Array(encrypted),
          signal: AbortSignal.timeout(5000),
        });
        if (res.status === 404 || res.status === 410) {
          await db
            .delete(schema.pushSubscriptions)
            .where(eq(schema.pushSubscriptions.endpoint, sub.endpoint));
        }
      }),
    );
  } catch {
    // Notifications are a bonus; the in-game chime still happens.
  }
}

