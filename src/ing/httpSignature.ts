import { createHash, createSign, randomUUID } from "node:crypto";

export interface SignRequestOptions {
  method: string;
  path: string;
  /** Body van de request, voor GET requests leeg laten (dan wordt geen Digest header gezet). */
  body?: string;
  /** PEM-gecodeerde private key waarmee de Signature header wordt gezet (QSEAL/signing key). */
  signingKey: string;
  /** keyId zoals uitgegeven door ING voor het signing certificaat, bv. "SN=5E4299BE". */
  keyId: string;
}

export interface SignedHeaders {
  Date: string;
  "X-ING-ReqID": string;
  Digest?: string;
  Signature: string;
}

function toHttpDate(date: Date): string {
  return date.toUTCString();
}

function buildDigest(body: string): string {
  const hash = createHash("sha256").update(body, "utf8").digest("base64");
  return `SHA-256=${hash}`;
}

/**
 * Signeert een request volgens het door ING gebruikte HTTP Signature schema
 * (RFC draft-cavage): een RSA-SHA256 handtekening over (request-target), date,
 * x-ing-reqid en, als er een body is, digest.
 */
export function signRequest(options: SignRequestOptions): SignedHeaders {
  const { method, path, body, signingKey, keyId } = options;

  const date = toHttpDate(new Date());
  const reqId = randomUUID();
  const digest = body ? buildDigest(body) : undefined;

  const signedHeaderNames = ["(request-target)", "date", "x-ing-reqid"];
  const signingLines = [
    `(request-target): ${method.toLowerCase()} ${path}`,
    `date: ${date}`,
    `x-ing-reqid: ${reqId}`,
  ];

  if (digest) {
    signedHeaderNames.splice(2, 0, "digest");
    signingLines.splice(2, 0, `digest: ${digest}`);
  }

  const signingString = signingLines.join("\n");
  const signature = createSign("RSA-SHA256").update(signingString).sign(signingKey, "base64");

  const signatureHeader =
    `keyId="${keyId}",algorithm="rsa-sha256",` +
    `headers="${signedHeaderNames.join(" ")}",signature="${signature}"`;

  const headers: SignedHeaders = {
    Date: date,
    "X-ING-ReqID": reqId,
    Signature: signatureHeader,
  };
  if (digest) {
    headers.Digest = digest;
  }
  return headers;
}
