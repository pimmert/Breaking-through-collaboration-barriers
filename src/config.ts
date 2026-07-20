import "dotenv/config";
import type { IngConfig, IngEnvironment } from "./types";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Ontbrekende environment variable: ${name}. Zie .env.example.`);
  }
  return value;
}

function parseEnvironment(value: string | undefined): IngEnvironment {
  if (value === "production") return "production";
  return "sandbox";
}

export function loadIngConfig(): IngConfig {
  return {
    environment: parseEnvironment(process.env.ING_ENVIRONMENT),
    clientId: required("ING_CLIENT_ID"),
    clientSecret: process.env.ING_CLIENT_SECRET,
    tlsCertPath: required("ING_TLS_CERT_PATH"),
    tlsKeyPath: required("ING_TLS_KEY_PATH"),
    signingKeyPath: process.env.ING_SIGNING_KEY_PATH ?? required("ING_TLS_KEY_PATH"),
    signingKeyId: required("ING_SIGNING_KEY_ID"),
    redirectUri: required("ING_REDIRECT_URI"),
    scope: process.env.ING_SCOPE ?? "payment-accounts:balances:view",
    countryCode: process.env.ING_COUNTRY_CODE ?? "NL",
  };
}

export const ING_API_BASE_URL: Record<IngEnvironment, string> = {
  sandbox: "https://api.sandbox.ing.com",
  production: "https://api.ing.com",
};

export const ING_AUTHORIZATION_BASE_URL: Record<IngEnvironment, string> = {
  sandbox: "https://myaccount.sandbox.ing.com",
  production: "https://myaccount.ing.com",
};
