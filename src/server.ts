import { randomUUID } from "node:crypto";
import express, { NextFunction, Request, Response } from "express";
import { loadIngConfig } from "./config";
import { IngClient } from "./ing/ingClient";
import type { IngTokenResponse } from "./types";

const config = loadIngConfig();
const ingClient = new IngClient(config);

/**
 * In-memory opslag van customer access tokens per OAuth `state`. Dit is een
 * eenvoudige demo-implementatie; vervang dit door een echte sessie- of
 * datastore voordat dit in productie gebruikt wordt.
 */
const tokensByState = new Map<string, IngTokenResponse>();

const app = express();

function asyncHandler(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

function requireToken(state: unknown): IngTokenResponse {
  if (typeof state !== "string" || !tokensByState.has(state)) {
    const error = new Error(
      "Onbekende of ontbrekende 'state'. Start eerst de /login flow om een ING-sessie te krijgen.",
    );
    (error as Error & { status?: number }).status = 401;
    throw error;
  }
  return tokensByState.get(state)!;
}

/** Start de consent-flow: stuurt de gebruiker naar ING om toestemming te geven. */
app.get(
  "/login",
  asyncHandler(async (_req, res) => {
    const state = randomUUID();
    const applicationToken = await ingClient.getApplicationAccessToken();
    const authorizationUrl = await ingClient.getAuthorizationUrl(
      state,
      applicationToken.access_token,
    );
    res.redirect(authorizationUrl);
  }),
);

/** Callback waar ING de gebruiker na consent naar terugstuurt. */
app.get(
  "/oauth2/callback",
  asyncHandler(async (req, res) => {
    const { code, state } = req.query;
    if (typeof code !== "string" || typeof state !== "string") {
      res.status(400).json({ error: "Ontbrekende 'code' of 'state' query parameter." });
      return;
    }
    const token = await ingClient.exchangeAuthorizationCode(code);
    tokensByState.set(state, token);
    res.json({ message: "Toestemming verleend.", state });
  }),
);

/** Lijst van rekeningen waarvoor toestemming is gegeven. */
app.get(
  "/accounts",
  asyncHandler(async (req, res) => {
    const token = requireToken(req.query.state);
    const accounts = await ingClient.getAccounts(token.access_token);
    res.json(accounts);
  }),
);

/** Saldo van één rekening. */
app.get(
  "/accounts/:accountId/saldo",
  asyncHandler(async (req, res) => {
    const token = requireToken(req.query.state);
    const saldo = await ingClient.getSaldo(token.access_token, req.params.accountId);
    res.json(saldo);
  }),
);

app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  res.status(err.status ?? 500).json({ error: err.message });
});

const port = Number(process.env.PORT ?? 3000);
if (require.main === module) {
  app.listen(port, () => {
    console.log(`ING saldo-koppeling draait op http://localhost:${port}`);
  });
}

export { app };
