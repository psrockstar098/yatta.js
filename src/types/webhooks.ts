/**
 * Signed webhooks both ways: sign what you send, verify what you
 * receive. HMAC-SHA256 over `timestamp.body`, header
 * `Yatta-Signature: t=<unix>,v1=<hex>` — replay-bounded by a timestamp
 * tolerance and compared in constant time.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { retry, withTimeout } from "./resilience";

export function signWebhook(
  body: string,
  secret: string,
  timestampSeconds = Math.floor(Date.now() / 1000),
): string {
  const signature = createHmac("sha256", secret)
    .update(`${timestampSeconds}.${body}`)
    .digest("hex");
  return `t=${timestampSeconds},v1=${signature}`;
}

export interface VerifyWebhookOptions {
  /** Max clock skew / replay window. Default 300s. */
  toleranceSeconds?: number;
  nowSeconds?: number;
}

/** True only for a fresh, correctly signed payload. Never throws on bad input. */
export function verifyWebhook(
  body: string,
  signatureHeader: string | null | undefined,
  secret: string,
  options: VerifyWebhookOptions = {},
): boolean {
  if (!signatureHeader || !secret) return false;
  let timestamp: number | undefined;
  let signature: string | undefined;
  for (const part of signatureHeader.split(",")) {
    const [name, value] = part.split("=", 2).map((s) => s?.trim());
    if (name === "t") timestamp = Number(value);
    if (name === "v1") signature = value;
  }
  if (!timestamp || !signature || !Number.isFinite(timestamp)) return false;
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > (options.toleranceSeconds ?? 300)) return false;
  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export interface SendWebhookOptions {
  secret: string;
  /** Extra headers; signature and content-type are set for you. */
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Total attempts on network error or 5xx. Default 3. */
  attempts?: number;
  fetch?: typeof fetch;
  /** Stable id sent as `Yatta-Webhook-Id` so receivers can dedupe. */
  id?: string;
}

/**
 * POST a JSON payload, signed, retrying transient failures. A 4xx is
 * the receiver saying no — returned, not retried. Pair with the outbox
 * (`yatta.js/outbox`) when delivery must survive your own restart.
 */
export async function sendWebhook(
  url: string,
  payload: unknown,
  options: SendWebhookOptions,
): Promise<Response> {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  const doFetch = options.fetch ?? fetch;
  return retry(
    async () => {
      const response = await withTimeout(
        (signal) =>
          doFetch(url, {
            method: "POST",
            signal,
            headers: {
              "content-type": "application/json",
              "yatta-signature": signWebhook(body, options.secret),
              ...(options.id ? { "yatta-webhook-id": options.id } : {}),
              ...options.headers,
            },
            body,
          }),
        options.timeoutMs ?? 10_000,
      );
      if (response.status >= 500) {
        throw new Error(`Webhook receiver returned ${response.status}`);
      }
      return response;
    },
    { attempts: options.attempts ?? 3, baseDelayMs: 250 },
  );
}
