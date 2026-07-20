import { readFileSync } from "node:fs";
import { Agent as HttpsAgent } from "node:https";
import axios, { AxiosInstance } from "axios";
import { ING_API_BASE_URL } from "../config";
import { signRequest } from "./httpSignature";
import type {
  IngAccountsResponse,
  IngBalancesResponse,
  IngConfig,
  IngTokenResponse,
  SaldoInfo,
} from "../types";

export interface IngClientDeps {
  /** Voor tests: injecteer een eigen axios instance in plaats van er één met mTLS op te bouwen. */
  httpClient?: AxiosInstance;
}

/**
 * Client voor de ING PSD2 Account Information Service (AIS), zoals gepubliceerd op
 * https://developer.ing.com/api-marketplace/marketplace. Implementeert de OAuth2
 * authorization-code flow met mTLS en HTTP-signing die ING voor deze API vereist,
 * en biedt een `getSaldo` helper om het saldo van een rekening op te vragen.
 */
export class IngClient {
  private readonly config: IngConfig;
  private readonly http: AxiosInstance;
  private readonly signingKey: string;

  constructor(config: IngConfig, deps: IngClientDeps = {}) {
    this.config = config;
    this.signingKey = readFileSync(config.signingKeyPath, "utf8");
    this.http =
      deps.httpClient ??
      axios.create({
        baseURL: ING_API_BASE_URL[config.environment],
        httpsAgent: new HttpsAgent({
          cert: readFileSync(config.tlsCertPath, "utf8"),
          key: readFileSync(config.tlsKeyPath, "utf8"),
        }),
      });
  }

  private signedHeaders(method: string, path: string, body?: string) {
    return signRequest({
      method,
      path,
      body,
      signingKey: this.signingKey,
      keyId: this.config.signingKeyId,
    });
  }

  /**
   * Haalt een application access token op via de client_credentials grant.
   * Dit token wordt gebruikt om de authorization-server-url op te vragen,
   * niet om saldi op te vragen (daarvoor is een customer access token nodig).
   */
  async getApplicationAccessToken(): Promise<IngTokenResponse> {
    const body = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: this.config.clientId,
      ...(this.config.clientSecret ? { client_secret: this.config.clientSecret } : {}),
    }).toString();

    const headers = this.signedHeaders("POST", "/oauth2/token", body);
    const response = await this.http.post<IngTokenResponse>("/oauth2/token", body, {
      headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" },
    });
    return response.data;
  }

  /**
   * Bouwt de URL waar de eindgebruiker naartoe geleid moet worden om toestemming
   * (consent) te geven voor het opvragen van saldi (SCA bij ING zelf).
   */
  async getAuthorizationUrl(state: string, applicationAccessToken: string): Promise<string> {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      scope: this.config.scope,
      country: this.config.countryCode,
      state,
    });
    const path = `/oauth2/authorization-server-url?${params.toString()}`;
    const headers = this.signedHeaders("GET", path);

    const response = await this.http.get<{ location: string }>(path, {
      headers: { ...headers, Authorization: `Bearer ${applicationAccessToken}` },
    });
    return response.data.location;
  }

  /**
   * Wisselt de authorization code (uit de redirect na consent) om voor een
   * customer access token waarmee accounts/balances opgevraagd kunnen worden.
   */
  async exchangeAuthorizationCode(code: string): Promise<IngTokenResponse> {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      ...(this.config.clientSecret ? { client_secret: this.config.clientSecret } : {}),
    }).toString();

    const headers = this.signedHeaders("POST", "/oauth2/token", body);
    const response = await this.http.post<IngTokenResponse>("/oauth2/token", body, {
      headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" },
    });
    return response.data;
  }

  /** Lijst van rekeningen waarvoor de klant toestemming heeft gegeven. */
  async getAccounts(customerAccessToken: string): Promise<IngAccountsResponse> {
    const path = "/v1/accounts";
    const headers = this.signedHeaders("GET", path);
    const response = await this.http.get<IngAccountsResponse>(path, {
      headers: { ...headers, Authorization: `Bearer ${customerAccessToken}` },
    });
    return response.data;
  }

  /** Ruwe balances-response van ING voor één rekening. */
  async getBalances(
    customerAccessToken: string,
    accountId: string,
    currency?: string,
  ): Promise<IngBalancesResponse> {
    const query = currency ? `?currency=${encodeURIComponent(currency)}` : "";
    const path = `/v1/accounts/${encodeURIComponent(accountId)}/balances${query}`;
    const headers = this.signedHeaders("GET", path);
    const response = await this.http.get<IngBalancesResponse>(path, {
      headers: { ...headers, Authorization: `Bearer ${customerAccessToken}` },
    });
    return response.data;
  }

  /** Vereenvoudigd saldo-overzicht van één rekening, klaar voor gebruik in de eigen applicatie. */
  async getSaldo(customerAccessToken: string, accountId: string): Promise<SaldoInfo> {
    const data = await this.getBalances(customerAccessToken, accountId);
    return {
      iban: data.account.iban,
      currency: data.balances[0]?.balanceAmount.currency ?? "EUR",
      balances: data.balances.map((balance) => ({
        type: balance.balanceType,
        amount: Number.parseFloat(balance.balanceAmount.amount),
        currency: balance.balanceAmount.currency,
        referenceDate: balance.referenceDate,
      })),
    };
  }
}
