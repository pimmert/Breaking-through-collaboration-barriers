import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPairSync } from "node:crypto";
import type { AxiosInstance } from "axios";
import { IngClient } from "../src/ing/ingClient";
import type { IngConfig } from "../src/types";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "pkcs1", format: "pem" },
});

const dir = mkdtempSync(join(tmpdir(), "ing-test-"));
const signingKeyPath = join(dir, "signing.pem");
writeFileSync(signingKeyPath, privateKey);

function baseConfig(): IngConfig {
  return {
    environment: "sandbox",
    clientId: "test-client-id",
    tlsCertPath: signingKeyPath,
    tlsKeyPath: signingKeyPath,
    signingKeyPath,
    signingKeyId: "SN=TEST123",
    redirectUri: "https://example.com/oauth2/callback",
    scope: "payment-accounts:balances:view",
    countryCode: "NL",
  };
}

interface Call {
  method: "get" | "post";
  url: string;
  data?: unknown;
  headers?: Record<string, string>;
}

function fakeHttpClient(responses: Record<string, unknown>) {
  const calls: Call[] = [];
  const client = {
    get: async (url: string, opts: { headers?: Record<string, string> }) => {
      calls.push({ method: "get", url, headers: opts?.headers });
      return { data: responses[url] };
    },
    post: async (url: string, data: unknown, opts: { headers?: Record<string, string> }) => {
      calls.push({ method: "post", url, data, headers: opts?.headers });
      return { data: responses[url] };
    },
  } as unknown as AxiosInstance;
  return { client, calls };
}

test("getAccounts stuurt Authorization header en geeft accounts terug", async () => {
  const { client, calls } = fakeHttpClient({
    "/v1/accounts": {
      accounts: [{ resourceId: "abc", iban: "NL91INGB0002445588", currency: "EUR" }],
    },
  });
  const ing = new IngClient(baseConfig(), { httpClient: client });

  const result = await ing.getAccounts("customer-token");

  assert.equal(result.accounts.length, 1);
  assert.equal(result.accounts[0].iban, "NL91INGB0002445588");
  assert.equal(calls[0].headers?.Authorization, "Bearer customer-token");
  assert.ok(calls[0].headers?.Signature.includes('keyId="SN=TEST123"'));
});

test("getSaldo zet balances-response om naar vereenvoudigd SaldoInfo", async () => {
  const { client } = fakeHttpClient({
    "/v1/accounts/abc/balances": {
      account: { iban: "NL91INGB0002445588" },
      balances: [
        {
          balanceType: "interimAvailable",
          balanceAmount: { amount: "1234.56", currency: "EUR" },
          referenceDate: "2026-07-20",
        },
      ],
    },
  });
  const ing = new IngClient(baseConfig(), { httpClient: client });

  const saldo = await ing.getSaldo("customer-token", "abc");

  assert.equal(saldo.iban, "NL91INGB0002445588");
  assert.equal(saldo.currency, "EUR");
  assert.equal(saldo.balances[0].amount, 1234.56);
  assert.equal(saldo.balances[0].type, "interimAvailable");
});

test("getApplicationAccessToken stuurt client_credentials grant met Digest header", async () => {
  const { client, calls } = fakeHttpClient({
    "/oauth2/token": { access_token: "app-token", token_type: "Bearer", expires_in: 900 },
  });
  const ing = new IngClient(baseConfig(), { httpClient: client });

  const token = await ing.getApplicationAccessToken();

  assert.equal(token.access_token, "app-token");
  const call = calls[0];
  assert.equal(call.method, "post");
  assert.ok(String(call.data).includes("grant_type=client_credentials"));
  assert.ok(call.headers?.Digest?.startsWith("SHA-256="));
});
