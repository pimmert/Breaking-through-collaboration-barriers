export type IngEnvironment = "sandbox" | "production";

export interface IngConfig {
  /** 'sandbox' gebruikt api.sandbox.ing.com, 'production' gebruikt api.ing.com */
  environment: IngEnvironment;
  /** Client ID die je van ING krijgt bij registratie van de app op developer.ing.com */
  clientId: string;
  /** Client secret, alleen nodig voor de client_credentials (application token) flow */
  clientSecret?: string;
  /** Pad naar het QWAC/mTLS client-certificaat (PEM) */
  tlsCertPath: string;
  /** Pad naar de private key van het mTLS client-certificaat (PEM) */
  tlsKeyPath: string;
  /** Pad naar de private key waarmee requests worden gesigneerd (QSEAL/signing cert, vaak dezelfde als tlsKey) */
  signingKeyPath: string;
  /** keyId zoals door ING uitgegeven voor het signing certificaat, bv. "SN=5E4299BE" */
  signingKeyId: string;
  /** Redirect URI die geregistreerd is bij ING voor de OAuth2 authorization code flow */
  redirectUri: string;
  /** OAuth2 scope voor het opvragen van saldi, bv. "payment-accounts:balances:view" */
  scope: string;
  /** ISO landcode van de bank-vestiging, bv. "NL" */
  countryCode: string;
}

export interface IngTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  scope?: string;
  refresh_token?: string;
}

export interface IngAccount {
  resourceId: string;
  iban: string;
  currency: string;
  name?: string;
  product?: string;
}

export interface IngAccountsResponse {
  accounts: IngAccount[];
}

export interface IngBalanceAmount {
  amount: string;
  currency: string;
}

export interface IngBalance {
  balanceType: string;
  balanceAmount: IngBalanceAmount;
  referenceDate?: string;
}

export interface IngBalancesResponse {
  account: { iban: string };
  balances: IngBalance[];
}

/** Vereenvoudigde weergave van het saldo van één rekening, klaar voor gebruik in de eigen applicatie. */
export interface SaldoInfo {
  iban: string;
  currency: string;
  balances: { type: string; amount: number; currency: string; referenceDate?: string }[];
}
