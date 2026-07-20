# ING saldo-koppeling

API-koppeling in TypeScript/Node.js om saldo-informatie van een bankrekening op
te vragen bij ING, via de **Account Information Service (AIS)** die ING
publiceert op de [API Marketplace](https://developer.ing.com/api-marketplace/marketplace)
(PSD2). Deze API laat een externe applicatie (met expliciete toestemming van
de rekeninghouder) rekeningen en saldi opvragen.

## Hoe de ING PSD2-koppeling werkt

ING's AIS-API vereist, net als bij vrijwel elke PSD2/open-banking-API:

1. **Registratie** op [developer.ing.com](https://developer.ing.com/api-marketplace/marketplace):
   je maakt een app aan, abonneert je op het product "Account Information
   Service" en krijgt een `client_id` (en evt. `client_secret`).
2. **Certificaten**: voor productie heb je een eIDAS QWAC-certificaat (voor
   mTLS) en een QSEAL-certificaat/key (voor het signeren van requests) nodig,
   uitgegeven door een erkende Trust Service Provider. Voor de sandbox
   genereert het Developer Portal testcertificaten voor je.
3. **OAuth2 authorization-code flow**: de eindgebruiker (rekeninghouder) moet
   bij ING zelf inloggen en expliciet toestemming (consent) geven voordat
   saldi opgevraagd kunnen worden — dit kan niet machine-to-machine zonder
   gebruikersinteractie.
4. **mTLS + HTTP-signing**: elke request naar de API wordt gedaan over een
   mTLS-verbinding en voorzien van een `Signature`-header (RSA-SHA256 over
   `(request-target)`, `date`, eventueel `digest`, en `x-ing-reqid`).

Deze repo implementeert dat volledige stramien in `src/`.

## Projectstructuur

```
src/
  config.ts          Laadt configuratie uit environment variables
  types.ts           Types voor config, tokens, accounts, balances, saldo
  ing/
    httpSignature.ts RSA-SHA256 HTTP-signing zoals ING dat vereist
    ingClient.ts      IngClient: OAuth2 flow + accounts/balances opvragen
  server.ts          Kleine Express-server die de flow demonstreert
  index.ts           Public exports voor gebruik als library
test/
  httpSignature.test.ts  Unit tests voor het signeren van requests
  ingClient.test.ts      Tests voor IngClient met een gemockte HTTP-client
```

## Installatie

```bash
npm install
cp .env.example .env
```

Vul in `.env` je `ING_CLIENT_ID` en certificaatpaden in (zie
[Certificaten](#certificaten) hieronder). Voor de sandbox van ING kun je
starten zonder een self-signed testcertificaat en -key in `certs/` te
plaatsen (zie `certs/README.md`).

## Gebruiken

### Als server (demo van de volledige consent-flow)

```bash
npm run dev
```

- `GET /login` — start de consent-flow, stuurt de gebruiker door naar ING.
- `GET /oauth2/callback` — ontvangt de `code` van ING na consent, wisselt
  deze om voor een customer access token en geeft een `state` terug.
- `GET /accounts?state=<state>` — lijst van rekeningen waarvoor toestemming
  is gegeven.
- `GET /accounts/:accountId/saldo?state=<state>` — saldo van één rekening.

De `state` wordt op dit moment in-memory bewaard
(`tokensByState` in `src/server.ts`) — vervang dit door een echte sessie- of
tokenopslag voordat je dit in productie gebruikt.

### Als library

```typescript
import { IngClient, loadIngConfig } from "./src";

const client = new IngClient(loadIngConfig());

const appToken = await client.getApplicationAccessToken();
const authUrl = await client.getAuthorizationUrl("een-random-state", appToken.access_token);
// -> redirect de gebruiker naar authUrl om toestemming te geven

// na de redirect terug naar jouw ING_REDIRECT_URI met ?code=...:
const customerToken = await client.exchangeAuthorizationCode(code);

const accounts = await client.getAccounts(customerToken.access_token);
const saldo = await client.getSaldo(customerToken.access_token, accounts.accounts[0].resourceId);
console.log(saldo);
```

## Certificaten

Plaats de volgende bestanden (PEM-formaat) in `certs/` — dit pad staat in
`.gitignore`, committen dus niet:

- `tls-cert.pem` / `tls-key.pem` — het mTLS client-certificaat (QWAC) + key.
- `signing-key.pem` — de key waarmee requests gesigneerd worden (QSEAL). Kan
  dezelfde zijn als `tls-key.pem`.

Voor sandbox-testen genereert ING deze voor je via het Developer Portal na
registratie van je app. Voor productie heb je een certificaat van een erkende
Trust Service Provider nodig.

## Build & tests

```bash
npm run typecheck   # tsc --noEmit
npm test            # unit tests (node:test), geen echte ING-credentials nodig
npm run build        # compileert naar dist/
```

De tests draaien volledig offline: ze genereren een testsleutelpaar en
injecteren een gemockte HTTP-client in `IngClient`, zodat er geen echte
ING-sandbox of certificaten nodig zijn om de signing-logica en
response-mapping te valideren.

## Let op

De exacte endpoint-paden, headernamen en query-parameters kunnen per
API-versie en per product-abonnement op de Marketplace verschillen. Controleer
altijd de OpenAPI-specificatie van het specifieke contract waarop je je
abonneert in het Developer Portal en pas `src/ing/ingClient.ts` daarop aan
voordat je tegen een echte (sandbox- of productie-)omgeving test.
