import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, createVerify } from "node:crypto";
import { signRequest } from "../src/ing/httpSignature";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "pkcs1", format: "pem" },
});

function parseSignatureHeader(header: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const match of header.matchAll(/(\w+)="([^"]*)"/g)) {
    result[match[1]] = match[2];
  }
  return result;
}

test("signRequest zonder body: geen Digest header, signature dekt (request-target) date x-ing-reqid", () => {
  const headers = signRequest({
    method: "GET",
    path: "/v1/accounts",
    signingKey: privateKey,
    keyId: "SN=TEST123",
  });

  assert.equal(headers.Digest, undefined);
  assert.ok(headers.Date);
  assert.ok(headers["X-ING-ReqID"]);

  const parsed = parseSignatureHeader(headers.Signature);
  assert.equal(parsed.keyId, "SN=TEST123");
  assert.equal(parsed.algorithm, "rsa-sha256");
  assert.equal(parsed.headers, "(request-target) date x-ing-reqid");

  const signingString = [
    `(request-target): get /v1/accounts`,
    `date: ${headers.Date}`,
    `x-ing-reqid: ${headers["X-ING-ReqID"]}`,
  ].join("\n");

  const verifier = createVerify("RSA-SHA256").update(signingString);
  assert.ok(verifier.verify(publicKey, parsed.signature, "base64"));
});

test("signRequest met body: Digest header aanwezig en meegenomen in signature", () => {
  const body = new URLSearchParams({ grant_type: "client_credentials" }).toString();
  const headers = signRequest({
    method: "POST",
    path: "/oauth2/token",
    body,
    signingKey: privateKey,
    keyId: "SN=TEST123",
  });

  assert.ok(headers.Digest?.startsWith("SHA-256="));

  const parsed = parseSignatureHeader(headers.Signature);
  assert.equal(parsed.headers, "(request-target) date digest x-ing-reqid");

  const signingString = [
    `(request-target): post /oauth2/token`,
    `date: ${headers.Date}`,
    `digest: ${headers.Digest}`,
    `x-ing-reqid: ${headers["X-ING-ReqID"]}`,
  ].join("\n");

  const verifier = createVerify("RSA-SHA256").update(signingString);
  assert.ok(verifier.verify(publicKey, parsed.signature, "base64"));
});
